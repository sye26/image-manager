#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod colors;
mod native;
mod storage;
mod updates;
mod vision_api;
use base64::{engine::general_purpose::STANDARD, Engine};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::{HashMap, HashSet},
    fs::{self, File},
    io::{self, BufReader, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::UNIX_EPOCH,
};
use tauri::{AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent};

#[tauri::command]
fn system_language() -> &'static str {
    // Windows LANGID stores the primary language in the low ten bits.
    let id = unsafe { windows::Win32::Globalization::GetUserDefaultUILanguage() };
    if id & 0x03ff == 0x04 {
        "zh-CN"
    } else {
        "en"
    }
}

#[derive(Default)]
struct Library {
    dropped: Mutex<Vec<PathBuf>>,
    scanning: Mutex<()>,
    roots: Mutex<Vec<PathBuf>>,
    files: Mutex<Arc<HashMap<PathBuf, Photo>>>,
    out: Mutex<Option<PathBuf>>,
}
#[derive(Clone, Serialize, Deserialize, PartialEq)]
struct Photo {
    path: String,
    name: String,
    root: String,
    size: u64,
    modified: u64,
    width: u32,
    height: u32,
    hash: String,
    date: String,
    camera: String,
    lens: String,
    exposure: String,
    thumb: String,
    #[serde(default)]
    dominant: Option<colors::Dominant>,
}
fn path(app: &AppHandle) -> PathBuf {
    app.path().app_local_data_dir().unwrap()
}
fn string(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}
fn add_directories(roots: &mut Vec<PathBuf>, candidates: Vec<PathBuf>) -> usize {
    let before = roots.len();
    for dir in candidates {
        if !dir.is_dir() || dir.is_symlink() {
            continue;
        }
        if !roots.iter().any(|p| {
            p == &dir
                || string(p).eq_ignore_ascii_case(&string(&dir))
                || fs::canonicalize(p).is_ok_and(|a| fs::canonicalize(&dir).is_ok_and(|b| a == b))
        }) {
            roots.push(dir)
        }
    }
    roots.len() - before
}
#[tauri::command]
async fn folders(
    app: AppHandle,
    state: State<'_, Library>,
    add: bool,
    remove: Option<PathBuf>,
    dropped: Option<bool>,
    language: Option<String>,
) -> Result<Vec<PathBuf>, String> {
    let new = if add {
        rfd::AsyncFileDialog::new()
            .set_title(if language.as_deref() == Some("en") {
                "Add photo folders"
            } else {
                "添加图片文件夹"
            })
            .pick_folders()
            .await
    } else {
        None
    };
    let mut roots = state.roots.lock().unwrap();
    let mut list = roots.clone();
    if dropped.unwrap_or(false) {
        let paths = std::mem::take(&mut *state.dropped.lock().unwrap());
        if !paths.iter().any(|p| p.is_dir() && !p.is_symlink()) {
            return Err("请拖入本地文件夹".into());
        }
        if add_directories(&mut list, paths) == 0 {
            return Err("这些文件夹已在图库中".into());
        }
    } else if let Some(items) = new {
        add_directories(
            &mut list,
            items.into_iter().map(|i| i.path().to_owned()).collect(),
        );
    }
    if let Some(p) = remove {
        list.retain(|v| v != &p);
    }
    if list != *roots {
        storage::save_roots(&app, &list)?;
        *roots = list;
    }
    Ok(roots.clone())
}
fn inspect(p: &Path, root: &Path, cache: &Path, old: Option<&Photo>) -> Option<Photo> {
    let meta = p.metadata().ok()?;
    let modified = meta
        .modified()
        .ok()?
        .duration_since(UNIX_EPOCH)
        .ok()?
        .as_millis() as u64;
    let size = meta.len();
    if let Some(prev) =
        old.filter(|v| v.modified == modified && v.size == size && Path::new(&v.thumb).exists())
    {
        let mut photo = prev.clone();
        photo.root = string(root);
        if photo.dominant.is_none() {
            photo.dominant = colors::backfill(p, Path::new(&photo.thumb));
        }
        return Some(photo);
    }
    let mut file = File::open(p).ok()?;
    let mut digest = Sha256::new();
    io::copy(&mut file, &mut digest).ok()?;
    let hash = format!("{:x}", digest.finalize());
    let thumb = cache.join(format!("{hash}.jpg"));
    let reader = image::ImageReader::open(p)
        .ok()?
        .with_guessed_format()
        .ok()?;
    let mut decoder = reader.into_decoder().ok()?;
    use image::ImageDecoder;
    let orientation = decoder
        .orientation()
        .unwrap_or(image::metadata::Orientation::NoTransforms);
    let (mut width, mut height) = decoder.dimensions();
    if orientation.to_exif() >= 5 {
        std::mem::swap(&mut width, &mut height)
    }
    let dominant = if !thumb.is_file() {
        let mut im = image::DynamicImage::from_decoder(decoder).ok()?;
        im.apply_orientation(orientation);
        let mut bytes = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut bytes, 84)
            .encode_image(&im.thumbnail(480, 480).to_rgb8())
            .ok()?;
        fs::write(&thumb, bytes).ok()?;
        Some(colors::sample(&im))
    } else {
        colors::backfill(p, &thumb)
    };
    let info = exif::Reader::new()
        .read_from_container(&mut BufReader::new(File::open(p).ok()?))
        .ok();
    use exif::Tag;
    let get = |tag| {
        info.as_ref()
            .and_then(|i| i.get_field(tag, exif::In::PRIMARY))
            .map(|f| f.display_value().to_string().trim_matches('"').to_owned())
            .unwrap_or_default()
    };
    let date = get(Tag::DateTimeOriginal);
    let date = if date.as_bytes().get(4) == Some(&b':') {
        date.replacen(':', "-", 2)
    } else {
        date
    };
    Some(Photo {
        path: string(p),
        root: string(root),
        name: p.file_name()?.to_string_lossy().into_owned(),
        size,
        modified,
        width,
        height,
        hash,
        date,
        camera: get(Tag::Model),
        lens: get(Tag::LensModel),
        exposure: [
            get(Tag::FNumber),
            get(Tag::ExposureTime),
            get(Tag::PhotographicSensitivity),
        ]
        .join("  ")
        .trim()
        .into(),
        thumb: string(&thumb),
        dominant,
    })
}
type ScanResult = (Vec<Photo>, usize, Vec<(String, String)>);
#[tauri::command]
async fn scan(app: AppHandle, silent: bool) -> Result<ScanResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lib = app.state::<Library>();
        let scope = app.asset_protocol_scope();
        scan_library(
            &lib,
            &app.state::<storage::Store>(),
            &path(&app),
            |end, total, batch| {
                for photo in batch {
                    let _ = scope.allow_file(&photo.path);
                }
                if !silent {
                    let _ = app.emit("scan-progress", (end, total, batch));
                }
            },
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

fn scan_library(
    lib: &Library,
    store: &storage::Store,
    app_dir: &Path,
    mut progress: impl FnMut(usize, usize, &[Photo]),
) -> Result<ScanResult, String> {
    let _guard = lib.scanning.lock().unwrap();
    let roots = lib.roots.lock().unwrap().clone();
    let before = lib.files.lock().unwrap().clone();
    let mut seen = HashSet::new();
    let mut paths = vec![];
    let mut skipped = 0;
    let cache = app_dir.join("thumbs");
    for root in &roots {
        for entry in walkdir::WalkDir::new(root)
            .follow_root_links(false)
            .into_iter()
            .filter_entry(|e| !e.path().starts_with(app_dir))
        {
            let Ok(entry) = entry else {
                skipped += 1;
                continue;
            };
            if !entry.file_type().is_file() || !native::is_picture(entry.path()) {
                continue;
            }
            let p = entry.into_path();
            if seen.insert(p.clone()) {
                paths.push((p, root));
            }
        }
    }
    drop(seen);
    let pool = rayon::ThreadPoolBuilder::new()
        .num_threads(3)
        .build()
        .unwrap();
    let mut photos = Vec::with_capacity(paths.len());
    let mut offset = 0;
    while offset < paths.len() {
        let end = (offset + if offset == 0 { 12 } else { 128 }).min(paths.len());
        let batch: Vec<_> = pool.install(|| {
            paths[offset..end]
                .par_iter()
                .filter_map(|(p, r)| inspect(p, r, &cache, before.get(p)))
                .collect()
        });
        progress(end, paths.len(), &batch);
        photos.extend(batch);
        offset = end;
    }
    skipped += paths.len() - photos.len();
    drop(paths);
    // Compare with the last committed scan. Never publish a partially saved index.
    let current: HashSet<_> = photos.iter().map(|p| p.path.as_str()).collect();
    let removed: Vec<_> = before
        .values()
        .filter(|p| !current.contains(p.path.as_str()))
        .map(|p| p.path.clone())
        .collect();
    let changed: Vec<_> = photos
        .iter()
        .filter(|p| before.get(Path::new(&p.path)) != Some(*p))
        .collect();
    let moves = if removed.is_empty() || changed.is_empty() {
        Vec::new()
    } else {
        storage::relocations(&before, &photos)
    };
    if !removed.is_empty() || !changed.is_empty() {
        storage::index(&mut store.0.lock().unwrap(), &changed, &removed, &moves)?;
        drop(before);
        let mut files = lib.files.lock().unwrap();
        let index = Arc::make_mut(&mut files);
        for path in removed {
            index.remove(Path::new(&path));
        }
        for photo in changed {
            index.insert(PathBuf::from(&photo.path), photo.clone());
        }
    }
    Ok((photos, skipped, moves))
}
#[tauri::command]
async fn destination(state: State<'_, Library>, language: Option<String>) -> Result<bool, String> {
    let out = rfd::AsyncFileDialog::new()
        .set_title(if language.as_deref() == Some("en") {
            "Choose export folder"
        } else {
            "选择导出目录"
        })
        .pick_folder()
        .await
        .map(|f| f.path().to_owned());
    let ok = out.is_some();
    *state.out.lock().unwrap() = out;
    Ok(ok)
}
fn write_new(dir: &Path, name: &str, data: &[u8]) -> io::Result<()> {
    let p = Path::new(name);
    if p.file_name() != Some(p.as_os_str())
        || name.contains([':', '/', '\\'])
        || !matches!(
            p.extension()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_lowercase()
                .as_str(),
            "jpg" | "jpeg" | "png" | "webp" | "bmp" | "gif" | "csv"
        )
    {
        return Err(io::Error::other("无效的输出文件名"));
    }
    let dest = dir.join(name);
    let mut f = File::create_new(&dest)?;
    if let Err(e) = f.write_all(data) {
        drop(f);
        let _ = fs::remove_file(dest);
        return Err(e);
    }
    Ok(())
}
#[tauri::command]
async fn save(
    state: State<'_, Library>,
    name: String,
    source: Option<PathBuf>,
    data: Option<String>,
) -> Result<(), String> {
    let dir = state.out.lock().unwrap().clone().ok_or("请选择目录")?;
    if let Some(p) = &source {
        if !state.files.lock().unwrap().contains_key(p) {
            return Err("图片未入库".into());
        }
    }
    tauri::async_runtime::spawn_blocking(move || {
        let bytes = match source {
            Some(p) => fs::read(p).map_err(|e| e.to_string())?,
            None => STANDARD
                .decode(data.unwrap_or_default())
                .map_err(|e| e.to_string())?,
        };
        write_new(&dir, &name, &bytes).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
fn unchanged(p: &Path, expected: &str) -> bool {
    if !p.symlink_metadata().is_ok_and(|m| m.is_file()) {
        return false;
    }
    let Ok(mut file) = File::open(p) else {
        return false;
    };
    let mut digest = Sha256::new();
    io::copy(&mut file, &mut digest).is_ok() && format!("{:x}", digest.finalize()) == expected
}

// Use a dedicated STA for Explorer operations. Leave system warnings enabled.
fn recycle_files(paths: &[PathBuf]) -> windows::core::Result<()> {
    use windows::{
        core::HSTRING,
        Win32::{System::Com::*, UI::Shell::*},
    };
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let result = (|| {
            let op: IFileOperation = CoCreateInstance(&FileOperation, None, CLSCTX_INPROC_SERVER)?;
            op.SetOperationFlags(
                FOFX_RECYCLEONDELETE | FOF_ALLOWUNDO | FOFX_ADDUNDORECORD | FOF_WANTNUKEWARNING,
            )?;
            for p in paths {
                let item: IShellItem =
                    SHCreateItemFromParsingName(&HSTRING::from(p.as_os_str()), None)?;
                op.DeleteItem(&item, None)?;
            }
            op.PerformOperations()?;
            if op.GetAnyOperationsAborted()?.as_bool() {
                return Err(windows::core::Error::from(
                    windows::Win32::Foundation::E_ABORT,
                ));
            }
            Ok(())
        })();
        CoUninitialize();
        result
    }
}

#[tauri::command]
async fn recycle(state: State<'_, Library>, items: HashMap<PathBuf, String>) -> Result<(), String> {
    {
        let files = state.files.lock().unwrap();
        if items.is_empty()
            || items
                .iter()
                .any(|(p, h)| files.get(p).is_none_or(|v| v.hash != *h))
        {
            return Err("图片索引已变化，请重新扫描".into());
        }
    }
    tauri::async_runtime::spawn_blocking(move || {
        if items.iter().any(|(p, h)| !unchanged(p, h)) {
            return Err("文件已更改或不可用，已取消删除".to_string());
        }
        let paths: Vec<_> = items.into_keys().collect();
        std::thread::spawn(move || recycle_files(&paths))
            .join()
            .map_err(|_| "删除操作中断")?
            .map_err(|e| format!("删除已取消或未全部完成，已刷新图库。{e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[derive(Serialize, Deserialize)]
struct FaceSample {
    vector: Vec<f32>,
    #[serde(rename = "box")]
    bounds: [f32; 4],
}
#[derive(Serialize, Deserialize)]
struct Analysis {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    custom: Option<vision_api::CustomAnalysis>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    faces: Option<Vec<FaceSample>>,
    labels: Vec<String>,
    qr: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

fn valid_hash(hash: &str) -> bool {
    hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_hexdigit())
}

#[cfg(test)]
fn persist_analysis(dir: &Path, hash: &str, result: &Analysis) -> io::Result<()> {
    if !valid_hash(hash) {
        return Err(io::Error::other("无效的图片标识"));
    }
    fs::create_dir_all(dir)?;
    let temp = dir.join(format!("{hash}.{}.tmp", std::process::id()));
    fs::write(&temp, serde_json::to_vec(result)?)?;
    fs::rename(temp, dir.join(format!("{hash}.json")))
}

fn read_analysis(dir: &Path) -> io::Result<HashMap<String, Analysis>> {
    let mut results = HashMap::new();
    if !dir.try_exists()? {
        return Ok(results);
    }
    for entry in fs::read_dir(dir)? {
        let p = entry?.path();
        let Some(hash) = p.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        if p.extension().is_some_and(|s| s == "json") && valid_hash(hash) {
            if let Ok(value) = serde_json::from_slice::<Analysis>(&fs::read(&p)?) {
                results.insert(hash.into(), value);
            }
        }
    }
    Ok(results)
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(event) = event {
                let stage = match event {
                    DragDropEvent::Enter { .. } => "enter",
                    DragDropEvent::Leave => "leave",
                    DragDropEvent::Drop { paths, .. } => {
                        window
                            .state::<Library>()
                            .dropped
                            .lock()
                            .unwrap()
                            .extend(paths.iter().cloned());
                        "drop"
                    }
                    _ => return,
                };
                let _ = window.emit("folder-drag", stage);
            }
        })
        .setup(|app| {
            let dir = path(app.handle());
            let cache = dir.join("thumbs");
            fs::create_dir_all(&cache)?;
            app.asset_protocol_scope().allow_directory(&cache, false)?;
            let db = storage::open(&dir)?;
            let roots = storage::roots(&db)?;
            let photos = storage::photos(&db)?;
            app.manage(storage::Store(Mutex::new(db)));
            app.manage(storage::Pending::default());
            app.manage(native::Watches::default());
            app.manage(Library {
                roots: Mutex::new(roots),
                files: Mutex::new(Arc::new(
                    photos
                        .into_iter()
                        .map(|p| (PathBuf::from(&p.path), p))
                        .collect(),
                )),
                ..Default::default()
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            system_language,
            vision_api::custom_vision,
            vision_api::test_custom_vision,
            updates::check_update,
            updates::install_update,
            updates::open_releases,
            folders,
            storage::load_analysis,
            storage::save_analysis,
            storage::load_marks,
            storage::save_marks,
            storage::library_cache,
            storage::export_backup,
            storage::preview_backup,
            storage::restore_backup,
            native::watch_folders,
            native::picture_action,
            scan,
            destination,
            save,
            recycle
        ])
        .run(tauri::generate_context!())
        .expect("无法启动");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn analysis_survives_reload_and_replacement() {
        let dir = Path::new("target").join(format!("test-analysis-{}", std::process::id()));
        let hash = "a".repeat(64);
        let mut result = Analysis {
            custom: None,
            faces: None,
            labels: vec!["二维码".into()],
            qr: Some("内容".into()),
            error: None,
        };
        assert!(persist_analysis(&dir, "../file", &result).is_err());
        persist_analysis(&dir, &hash, &result).unwrap();
        assert_eq!(
            read_analysis(&dir).unwrap()[&hash].qr.as_deref(),
            Some("内容")
        );
        result.error = Some("图片读取失败".into());
        persist_analysis(&dir, &hash, &result).unwrap();
        let loaded = read_analysis(&dir).unwrap();
        assert_eq!(loaded[&hash].error.as_deref(), Some("图片读取失败"));
        assert_eq!(loaded[&hash].qr.as_deref(), Some("内容"));
        result.error = None;
        result.qr = None;
        result.labels.clear();
        persist_analysis(&dir, &hash, &result).unwrap();
        assert!(read_analysis(&dir).unwrap()[&hash].qr.is_none());
        assert!(read_analysis(&dir).unwrap()[&hash].error.is_none());
        fs::remove_file(dir.join(format!("{hash}.json"))).unwrap();
        fs::remove_dir(dir).unwrap();
    }
    #[test]
    fn drop_accepts_only_unique_directories() {
        let p = PathBuf::from("../tests/photos");
        let mut roots = vec![];
        assert_eq!(
            add_directories(
                &mut roots,
                vec![
                    p.clone(),
                    p.join("sample.png"),
                    p.clone(),
                    p.join("missing")
                ]
            ),
            1
        );
        assert_eq!(add_directories(&mut roots, vec![p.clone()]), 0);
        assert_eq!(roots, vec![p]);
    }
    #[test]
    fn duplicate_and_cached_thumbnail() {
        let root = Path::new("../tests/photos");
        let cache = Path::new("target/test-thumbs");
        fs::create_dir_all(cache).unwrap();
        let file = root.join("sample.png");
        let a = inspect(&file, root, cache, None).unwrap();
        let b = inspect(&root.join("copy.png"), root, cache, None).unwrap();
        assert_eq!(a.hash, b.hash);
        let mut legacy = serde_json::to_value(&a).unwrap();
        legacy.as_object_mut().unwrap().remove("dominant");
        let old: Photo = serde_json::from_value(legacy).unwrap();
        assert!(old.dominant.is_none());
        assert!(a.dominant.is_some());
        assert_eq!(
            inspect(&file, root, cache, Some(&old)).unwrap().dominant,
            a.dominant
        );
        assert!(unchanged(&file, &a.hash));
        assert!(!unchanged(&file, "changed"));
        assert!(!unchanged(root, &a.hash));
        assert_eq!((a.width, a.height), (128, 128));
        assert!(image::open(&a.thumb).is_ok());
        assert_eq!(
            inspect(&file, root, cache, Some(&a)).unwrap().thumb,
            a.thumb
        );
    }
    #[test]
    fn safe_export() {
        let root = Path::new("target").join(format!("test-export-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        write_new(&root, "照片.png", b"original").unwrap();
        assert!(write_new(&root, "照片.png", b"duplicate").is_err());
        assert!(write_new(&root, "../outside.png", b"invalid").is_err());
        assert!(write_new(&root, "file.exe", b"invalid").is_err());
        assert_eq!(fs::read(root.join("照片.png")).unwrap(), b"original");
        fs::remove_file(root.join("照片.png")).unwrap();
        fs::remove_dir(root).unwrap();
    }
}
