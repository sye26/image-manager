use super::*;
use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
#[derive(Default)]
pub struct Watches(Mutex<Option<RecommendedWatcher>>);
fn relevant(event: &notify::Event, data: &Path) -> bool {
    if matches!(event.kind, EventKind::Access(_)) {
        return false;
    }
    event.need_rescan()
        || event.paths.iter().any(|p| {
            !p.starts_with(data)
                && (matches!(
                    event.kind,
                    EventKind::Remove(_) | EventKind::Modify(notify::event::ModifyKind::Name(_))
                ) || p.is_dir()
                    || is_picture(p))
        })
}
pub fn is_picture(p: &Path) -> bool {
    matches!(
        p.extension()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "jpg" | "jpeg" | "png" | "webp" | "bmp" | "gif"
    )
}
#[tauri::command]
pub fn watch_folders(app: AppHandle, enabled: bool) -> Result<Vec<String>, String> {
    let state = app.state::<Watches>();
    let mut slot = state.0.lock().unwrap();
    *slot = None;
    let mut failed = vec![];
    if enabled {
        let dir = path(&app);
        let roots = app.state::<Library>().roots.lock().unwrap().clone();
        let handle = app.clone();
        let mut watcher =
            notify::recommended_watcher(move |res: notify::Result<notify::Event>| match res {
                Ok(event) if relevant(&event, &dir) => {
                    let _ = handle.emit("library-change", ());
                }
                Err(e) => {
                    let _ = handle.emit("watch-error", e.to_string());
                }
                _ => {}
            })
            .map_err(|e| e.to_string())?;
        for root in roots {
            if watcher.watch(&root, RecursiveMode::Recursive).is_err() {
                failed.push(string(&root))
            }
        }
        *slot = Some(watcher);
    }
    Ok(failed)
}

#[tauri::command]
pub async fn picture_action(
    app: AppHandle,
    source: PathBuf,
    hash: String,
    stem: Option<String>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lib = app.state::<Library>();
        let _lock = lib.scanning.lock().unwrap();
        if lib
            .files
            .lock()
            .unwrap()
            .get(&source)
            .is_none_or(|p| p.hash != hash)
        {
            return Err("图片索引已变化，请重新扫描".into());
        }
        if let Some(name) = stem {
            if !unchanged(&source, &hash) {
                return Err("图片索引已变化，请重新扫描".into());
            }
            let dest = renamed(&source, &name)?;
            // MoveFileW does not replace a file if another process creates it first.
            use windows::{core::HSTRING, Win32::Storage::FileSystem::MoveFileW};
            unsafe {
                MoveFileW(
                    &HSTRING::from(source.as_os_str()),
                    &HSTRING::from(dest.as_os_str()),
                )
            }
            .map_err(|e| e.to_string())?;
        } else {
            use std::os::windows::process::CommandExt;
            std::process::Command::new("explorer.exe")
                .arg("/select,")
                .arg(source)
                .creation_flags(0x08000000)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}
fn renamed(source: &Path, name: &str) -> Result<PathBuf, String> {
    if name.is_empty()
        || name.trim() != name
        || name.ends_with('.')
        || name.contains(['\\', '/', ':', '"', '?', '*', '<', '>', '|'])
        || name.chars().any(char::is_control)
    {
        return Err("无效的输出文件名".into());
    }
    let ext = source
        .extension()
        .and_then(|s| s.to_str())
        .ok_or("无效的输出文件名")?;
    let dest = source.with_file_name(format!("{name}.{ext}"));
    if dest.exists() {
        return Err("File already exists".into());
    }
    Ok(dest)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn validates_stems_and_rejects_overwrites() {
        let original = Path::new("../tests/photos/sample.png");
        for s in ["../away", "..", "bad:name", "copy", "name."] {
            assert!(renamed(original, s).is_err())
        }
        assert_eq!(
            renamed(original, "new").unwrap(),
            original.with_file_name("new.png")
        );
    }
    #[test]
    fn observes_new_images_and_ignores_own_cache() {
        let dir = std::env::temp_dir().join(format!("image-manager-notify-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let cache = dir.join("internal");
        fs::create_dir(&cache).unwrap();
        let ignored = cache.join("ignore.jpg");
        let img = dir.join("fixture.png");
        let (send, recv) = std::sync::mpsc::channel();
        let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
            if let Ok(event) = res {
                if relevant(&event, &cache) {
                    let _ = send.send(event.paths);
                }
            }
        })
        .unwrap();
        watcher.watch(&dir, RecursiveMode::Recursive).unwrap();
        fs::write(&ignored, b"ignored").unwrap();
        fs::write(&img, b"sample").unwrap();
        let result = recv.recv_timeout(std::time::Duration::from_secs(5));
        drop(watcher);
        fs::remove_dir_all(&dir).unwrap();
        assert!(result.unwrap().iter().any(|p| p.ends_with("fixture.png")));
    }
}
