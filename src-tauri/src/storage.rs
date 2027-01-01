use super::*;
use rusqlite::{params, Connection, OptionalExtension};
use serde::de::DeserializeOwned;

type Result<T> = std::result::Result<T, String>;
fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct Mark {
    favorite: bool,
    hidden: bool,
    tags: Vec<String>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    ai: Vec<String>,
}
type Marks = HashMap<String, Mark>;

pub struct Store(pub Mutex<Connection>);
fn put<T: Serialize>(db: &Connection, kind: &str, key: &str, value: &T) -> Result<()> {
    let raw = serde_json::to_string(value).map_err(err)?;
    db.prepare_cached("INSERT INTO records(kind,id,data) VALUES(?1,?2,?3) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data WHERE data<>excluded.data").map_err(err)?.execute(params![kind,key,raw]).map_err(err)?;
    Ok(())
}
fn entries<T: DeserializeOwned>(db: &Connection, kind: &str) -> Result<HashMap<String, T>> {
    let mut stmt = db
        .prepare("SELECT id,data FROM records WHERE kind=?1")
        .map_err(err)?;
    let mut rows = stmt.query([kind]).map_err(err)?;
    let mut items = HashMap::new();
    while let Some(row) = rows.next().map_err(err)? {
        items.insert(
            row.get(0).map_err(err)?,
            serde_json::from_str(&row.get::<_, String>(1).map_err(err)?).map_err(err)?,
        );
    }
    Ok(items)
}
fn setting<T: DeserializeOwned + Default>(db: &Connection, key: &str) -> Result<T> {
    let data: Option<String> = db
        .query_row(
            "SELECT data FROM records WHERE kind='settings' AND id=?1",
            [key],
            |r| r.get(0),
        )
        .optional()
        .map_err(err)?;
    Ok(data
        .map(|s| serde_json::from_str(&s))
        .transpose()
        .map_err(err)?
        .unwrap_or_default())
}
fn legacy<T: DeserializeOwned + Default>(file: PathBuf) -> Result<T> {
    if !file.try_exists().map_err(err)? {
        return Ok(T::default());
    }
    serde_json::from_slice(&fs::read(file).map_err(err)?).map_err(err)
}

pub fn open(dir: &Path) -> Result<Connection> {
    let mut db = Connection::open(dir.join("library.sqlite3")).map_err(err)?;
    db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS records(kind TEXT NOT NULL,id TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(kind,id)) WITHOUT ROWID;").map_err(err)?;
    let version: i64 = db
        .query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(err)?;
    if version > 1 {
        return Err("Library requires a newer ImageManager".into());
    }
    if version == 0 {
        let tx = db.transaction().map_err(err)?;
        let roots: Vec<PathBuf> = legacy(dir.join("roots.json"))?;
        put(&tx, "settings", "roots", &roots)?;
        // The index can be rebuilt from the originals if a previous scan was interrupted.
        for p in legacy::<Vec<Photo>>(dir.join("index.json")).unwrap_or_default() {
            put(&tx, "photos", &p.path, &p)?;
        }
        for (hash, a) in read_analysis(&dir.join("analysis")).map_err(err)? {
            put(&tx, "analysis", &hash, &a)?;
        }
        tx.execute_batch("PRAGMA user_version=1").map_err(err)?;
        tx.commit().map_err(err)?;
    }
    Ok(db)
}
pub fn roots(db: &Connection) -> Result<Vec<PathBuf>> {
    setting(db, "roots")
}
pub fn save_roots(app: &AppHandle, roots: &[PathBuf]) -> Result<()> {
    put(
        &app.state::<Store>().0.lock().unwrap(),
        "settings",
        "roots",
        &roots,
    )
}
pub fn photos(db: &Connection) -> Result<Vec<Photo>> {
    Ok(entries(db, "photos")?.into_values().collect())
}
pub fn index(
    db: &mut Connection,
    items: &[&Photo],
    removed: &[String],
    moves: &[(String, String)],
) -> Result<()> {
    let tx = db.transaction().map_err(err)?;
    for (from, to) in moves {
        tx.execute(
            "UPDATE OR IGNORE records SET id=? WHERE kind='marks' AND id=?",
            params![to, from],
        )
        .map_err(err)?;
    }
    if !removed.is_empty() {
        let mut delete = tx
            .prepare_cached("DELETE FROM records WHERE kind='photos' AND id=?")
            .map_err(err)?;
        for id in removed {
            delete.execute([id]).map_err(err)?;
        }
    }
    for p in items {
        put(&tx, "photos", &p.path, p)?;
    }
    tx.commit().map_err(err)
}
fn migrate_marks(db: &mut Connection, legacy: Marks) -> Result<Marks> {
    if !setting::<bool>(db, "marks_migrated")? {
        let tx = db.transaction().map_err(err)?;
        for (id, m) in legacy {
            put(&tx, "marks", &id, &m)?
        }
        put(&tx, "settings", "marks_migrated", &true)?;
        tx.commit().map_err(err)?;
    }
    entries(db, "marks")
}
#[tauri::command]
pub fn load_marks(state: State<'_, Store>, legacy: Marks) -> Result<Marks> {
    migrate_marks(&mut state.0.lock().unwrap(), legacy)
}
#[tauri::command]
pub fn save_marks(state: State<'_, Store>, changes: HashMap<String, Option<Mark>>) -> Result<()> {
    let mut db = state.0.lock().unwrap();
    let tx = db.transaction().map_err(err)?;
    for (id, mark) in changes {
        if let Some(m) = mark {
            put(&tx, "marks", &id, &m)?;
        } else {
            tx.execute("DELETE FROM records WHERE kind='marks' AND id=?1", [id])
                .map_err(err)?;
        }
    }
    tx.commit().map_err(err)
}
#[tauri::command]
pub fn save_analysis(state: State<'_, Store>, hash: String, result: Analysis) -> Result<()> {
    if !valid_hash(&hash) {
        return Err("无效的图片标识".into());
    }
    put(&state.0.lock().unwrap(), "analysis", &hash, &result)
}
#[tauri::command]
pub async fn load_analysis(app: AppHandle) -> Result<HashMap<String, Analysis>> {
    tauri::async_runtime::spawn_blocking(move || {
        entries(&app.state::<Store>().0.lock().unwrap(), "analysis")
    })
    .await
    .map_err(err)?
}

#[derive(Serialize, Deserialize)]
struct Backup {
    format: String,
    roots: Vec<PathBuf>,
    marks: Marks,
    analysis: HashMap<String, Analysis>,
}
#[derive(Serialize)]
pub struct Preview {
    roots: Vec<PathBuf>,
    marks: usize,
    analysis: usize,
    conflicts: usize,
}
#[derive(Default)]
pub struct Pending(Mutex<Option<Backup>>);
fn snapshot(db: &Connection) -> Result<Backup> {
    // Keep local face descriptors out of portable backups.
    let mut analysis: HashMap<String, Analysis> = entries(db, "analysis")?;
    for item in analysis.values_mut() {
        item.faces = None;
    }
    Ok(Backup {
        format: "ImageManager-1".into(),
        roots: roots(db)?,
        marks: entries(db, "marks")?,
        analysis,
    })
}
impl Backup {
    fn validate(&self) -> Result<()> {
        if self.format != "ImageManager-1"
            || self.roots.iter().any(|r| !r.is_absolute())
            || self.marks.keys().any(|k| {
                !k.rsplit_once('|')
                    .is_some_and(|(p, h)| !p.is_empty() && valid_hash(h))
            })
            || self
                .analysis
                .iter()
                .any(|(h, a)| !valid_hash(h) || a.faces.is_some())
        {
            return Err("Invalid ImageManager backup".into());
        }
        Ok(())
    }
    fn preview(&self, db: &Connection) -> Result<Preview> {
        let mut conflicts = 0;
        for (kind, keys) in [
            ("marks", self.marks.keys().collect::<Vec<_>>()),
            ("analysis", self.analysis.keys().collect()),
        ] {
            for k in keys {
                if db
                    .prepare_cached("SELECT 1 FROM records WHERE kind=? AND id=?")
                    .map_err(err)?
                    .exists(params![kind, k])
                    .map_err(err)?
                {
                    conflicts += 1
                }
            }
        }
        Ok(Preview {
            roots: self.roots.clone(),
            marks: self.marks.len(),
            analysis: self.analysis.len(),
            conflicts,
        })
    }
    fn merge(self, db: &mut Connection) -> Result<Vec<PathBuf>> {
        self.validate()?;
        let tx = db.transaction().map_err(err)?;
        let mut all = roots(&tx)?;
        for root in self.roots {
            if !all
                .iter()
                .any(|r| string(r).eq_ignore_ascii_case(&string(&root)))
            {
                all.push(root)
            }
        }
        put(&tx, "settings", "roots", &all)?;
        {
            let mut stmt = tx
                .prepare_cached("INSERT OR IGNORE INTO records(kind,id,data) VALUES(?,?,?)")
                .map_err(err)?;
            for (k, m) in self.marks {
                stmt.execute(params!["marks", k, serde_json::to_string(&m).map_err(err)?])
                    .map_err(err)?;
            }
            for (k, a) in self.analysis {
                stmt.execute(params![
                    "analysis",
                    k,
                    serde_json::to_string(&a).map_err(err)?
                ])
                .map_err(err)?;
            }
        }
        tx.commit().map_err(err)?;
        Ok(all)
    }
}
#[tauri::command]
pub async fn export_backup(app: AppHandle) -> Result<bool> {
    let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("ImageManager", &["json"])
        .set_file_name("ImageManager-backup.json")
        .save_file()
        .await
    else {
        return Ok(false);
    };
    tauri::async_runtime::spawn_blocking(move || {
        let data = snapshot(&app.state::<Store>().0.lock().unwrap())?;
        let bytes = serde_json::to_vec(&data).map_err(err)?;
        let dest = file.path();
        if !dest
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("json"))
        {
            return Err("Choose a .json file".into());
        }
        let mut out = File::create_new(dest).map_err(err)?;
        if let Err(e) = out.write_all(&bytes).and_then(|_| out.sync_all()) {
            drop(out);
            let _ = fs::remove_file(dest);
            return Err(err(e));
        }
        Ok(true)
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub async fn preview_backup(app: AppHandle) -> Result<Option<Preview>> {
    *app.state::<Pending>().0.lock().unwrap() = None;
    let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("ImageManager", &["json"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    tauri::async_runtime::spawn_blocking(move || {
        let data: Backup =
            serde_json::from_slice(&fs::read(file.path()).map_err(err)?).map_err(err)?;
        data.validate()?;
        let view = data.preview(&app.state::<Store>().0.lock().unwrap())?;
        *app.state::<Pending>().0.lock().unwrap() = Some(data);
        Ok(Some(view))
    })
    .await
    .map_err(err)?
}
#[tauri::command]
pub fn restore_backup(app: AppHandle) -> Result<()> {
    let backup = app
        .state::<Pending>()
        .0
        .lock()
        .unwrap()
        .take()
        .ok_or("No pending backup")?;
    let lib = app.state::<Library>();
    let _lock = lib.scanning.lock().unwrap();
    let mut list = lib.roots.lock().unwrap();
    *list = backup.merge(&mut app.state::<Store>().0.lock().unwrap())?;
    Ok(())
}

#[derive(Serialize, Default)]
pub struct Stats {
    thumbnails: u64,
    analysis: u64,
    index: u64,
    orphaned: u64,
    legacy: u64,
}
fn cache(dir: &Path, db: &mut Connection, live: &HashSet<String>, action: &str) -> Result<Stats> {
    if !["stats", "thumbnails", "analysis", "index", "orphaned"].contains(&action) {
        return Err("Unknown cache operation".into());
    }
    let mut stats = Stats::default();
    for (folder, ext) in [("thumbs", "jpg"), ("analysis", "json")] {
        let root = dir.join(folder);
        if !root.try_exists().map_err(err)? {
            continue;
        }
        if root.is_symlink() {
            return Err("Unexpected linked cache directory".into());
        }
        for entry in fs::read_dir(root).map_err(err)? {
            let entry = entry.map_err(err)?;
            let file = entry.path();
            let Some(hash) = file
                .file_stem()
                .and_then(|s| s.to_str())
                .filter(|s| valid_hash(s))
            else {
                continue;
            };
            if !entry.file_type().map_err(err)?.is_file()
                || file.extension().is_none_or(|s| s != ext)
            {
                continue;
            }
            let size = entry.metadata().map_err(err)?.len();
            let unused = !live.contains(hash);
            if folder == "thumbs" {
                stats.thumbnails += size
            } else {
                stats.legacy += size
            }
            if unused {
                stats.orphaned += size
            }
            if (action == "thumbnails" && folder == "thumbs")
                || (action == "analysis" && folder == "analysis")
                || (action == "orphaned" && unused)
            {
                fs::remove_file(file).map_err(err)?;
            }
        }
    }
    let tx = db.transaction().map_err(err)?;
    let mut stale = Vec::new();
    {
        let mut stmt = tx
            .prepare("SELECT id,length(CAST(data AS BLOB)) FROM records WHERE kind='analysis'")
            .map_err(err)?;
        let mut rows = stmt.query([]).map_err(err)?;
        while let Some(row) = rows.next().map_err(err)? {
            let hash: String = row.get(0).map_err(err)?;
            let size = u64::try_from(row.get::<_, i64>(1).map_err(err)?).map_err(err)?;
            stats.analysis += size;
            if !live.contains(&hash) {
                stats.orphaned += size;
                if action == "orphaned" {
                    stale.push(hash);
                }
            }
        }
    }
    for hash in stale {
        tx.execute("DELETE FROM records WHERE kind='analysis' AND id=?", [hash])
            .map_err(err)?;
    }
    stats.index = u64::try_from(
        tx.query_row(
            "SELECT coalesce(sum(length(CAST(data AS BLOB))),0) FROM records WHERE kind='photos'",
            [],
            |r| r.get::<_, i64>(0),
        )
        .map_err(err)?,
    )
    .map_err(err)?;
    if action == "analysis" {
        tx.execute("DELETE FROM records WHERE kind='analysis'", [])
            .map_err(err)?;
        let marks: Marks = entries(&tx, "marks")?;
        for (k, mut m) in marks {
            if !m.ai.is_empty() {
                m.ai.clear();
                put(&tx, "marks", &k, &m)?
            }
        }
    }
    if action == "index" {
        tx.execute("DELETE FROM records WHERE kind='photos'", [])
            .map_err(err)?;
    }
    tx.commit().map_err(err)?;
    if action != "stats" {
        db.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .map_err(err)?;
    }
    Ok(stats)
}
#[tauri::command]
pub async fn library_cache(app: AppHandle, action: String) -> Result<Stats> {
    tauri::async_runtime::spawn_blocking(move || {
        let lib = app.state::<Library>();
        let _guard = lib.scanning.lock().unwrap();
        let live = lib
            .files
            .lock()
            .unwrap()
            .values()
            .map(|p| p.hash.clone())
            .collect();
        if action == "orphaned" && lib.roots.lock().unwrap().iter().any(|r| !r.is_dir()) {
            return Err("Offline folder".into());
        }
        let result = cache(
            &path(&app),
            &mut app.state::<Store>().0.lock().unwrap(),
            &live,
            &action,
        )?;
        if action == "index" {
            *lib.files.lock().unwrap() = Arc::default()
        }
        Ok(result)
    })
    .await
    .map_err(err)?
}

// A stable copy with the same hash is not a move. Pair only unique departures
// and arrivals, leaving ambiguous marks untouched.
pub fn relocations(old: &HashMap<PathBuf, Photo>, photos: &[Photo]) -> Vec<(String, String)> {
    let mut missing: HashMap<&str, Vec<&Photo>> = HashMap::new();
    let mut arrivals: HashMap<&str, Vec<&Photo>> = HashMap::new();
    let now: HashSet<_> = photos.iter().map(|p| p.path.as_str()).collect();
    for p in old.values().filter(|p| !now.contains(p.path.as_str())) {
        missing.entry(&p.hash).or_default().push(p);
    }
    for p in photos {
        if old.get(Path::new(&p.path)).is_none_or(|o| o.hash != p.hash) {
            arrivals.entry(&p.hash).or_default().push(p);
        }
    }
    let mut moves = Vec::new();
    for (hash, departed) in missing {
        if let ([a], Some([b])) = (departed.as_slice(), arrivals.get(hash).map(Vec::as_slice)) {
            let from = Path::new(&a.path);
            if (matches!(from.try_exists(), Ok(false)) || a.path.eq_ignore_ascii_case(&b.path))
                && Path::new(&a.root).is_dir()
            {
                moves.push((
                    format!("{}|{}", a.path, hash),
                    format!("{}|{}", b.path, hash),
                ));
            }
        }
    }
    moves
}

#[cfg(test)]
mod tests {
    use super::*;
    struct Fixture(PathBuf);
    impl Fixture {
        fn new(test: &str) -> Self {
            let dir = std::env::temp_dir().join(format!(
                "im-{}-{}-{}",
                test,
                std::process::id(),
                std::time::SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .unwrap()
                    .as_nanos()
            ));
            fs::create_dir(&dir).unwrap();
            fs::create_dir(dir.join("thumbs")).unwrap();
            Self(dir)
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            fs::remove_dir_all(&self.0).unwrap();
        }
    }
    fn analysis() -> Analysis {
        Analysis {
            custom: None,
            faces: None,
            labels: vec!["二维码".into()],
            qr: Some("test content".into()),
            error: None,
        }
    }
    fn sample(dir: &Path, name: &str) -> Photo {
        let p = dir.join(name);
        fs::copy("../tests/photos/sample.png", &p).unwrap();
        inspect(&p, dir, &dir.join("thumbs"), None).unwrap()
    }
    #[test]
    fn incremental_scan_commits_only_changes_and_retries_failed_writes() {
        let f = Fixture::new("incremental");
        let root = f.0.join("library");
        let data = f.0.join("data");
        fs::create_dir(&root).unwrap();
        fs::create_dir_all(data.join("thumbs")).unwrap();
        let a = root.join("a.png");
        let b = root.join("b.png");
        fs::copy("../tests/photos/sample.png", &a).unwrap();
        let lib = Library {
            roots: Mutex::new(vec![root]),
            ..Default::default()
        };
        let store = Store(Mutex::new(open(&data).unwrap()));
        let scan = || scan_library(&lib, &store, &data, |_, _, _| {});
        let writes = || store.0.lock().unwrap().total_changes();
        let original = scan().unwrap().0.pop().unwrap();
        let baseline = writes();
        scan().unwrap();
        assert_eq!(writes(), baseline);
        image::RgbImage::new(30, 40).save(&a).unwrap();
        scan().unwrap();
        assert_eq!(writes(), baseline + 1);
        assert_ne!(lib.files.lock().unwrap()[&a].hash, original.hash);
        fs::rename(&a, &b).unwrap();
        store.0.lock().unwrap().execute_batch("CREATE TEMP TRIGGER reject_photo BEFORE INSERT ON records WHEN NEW.kind='photos' BEGIN SELECT RAISE(ABORT,'write failed'); END;").unwrap();
        assert!(scan().is_err());
        assert!(lib.files.lock().unwrap().contains_key(&a));
        assert_eq!(
            photos(&store.0.lock().unwrap()).unwrap()[0].path,
            string(&a)
        );
        store
            .0
            .lock()
            .unwrap()
            .execute_batch("DROP TRIGGER reject_photo;")
            .unwrap();
        assert_eq!(scan().unwrap().2.len(), 1);
        assert!(lib.files.lock().unwrap().contains_key(&b));
        fs::remove_file(b).unwrap();
        scan().unwrap();
        assert!(photos(&store.0.lock().unwrap()).unwrap().is_empty());
        assert!(lib.files.lock().unwrap().is_empty());
    }

    #[test]
    #[ignore = "local library performance benchmark"]
    fn scan_benchmark() {
        use std::time::Instant;
        let f = Fixture::new("bench");
        let root = f.0.join("photos");
        let data = f.0.join("data");
        fs::create_dir(&root).unwrap();
        fs::create_dir_all(data.join("thumbs")).unwrap();
        let count = 1500;
        for i in 0..count {
            let rgb = image::Rgb([i as u8, (i >> 8) as u8, 80u8]);
            image::RgbImage::from_pixel(128, 128, rgb)
                .save(root.join(format!("{i}.png")))
                .unwrap();
        }
        let lib = Library {
            roots: Mutex::new(vec![root.clone()]),
            ..Default::default()
        };
        let db = Store(Mutex::new(open(&data).unwrap()));
        let measure = |label: &str| {
            let previous = db.0.lock().unwrap().total_changes();
            let start = Instant::now();
            let (result, skipped, _) = scan_library(&lib, &db, &data, |_, _, _| {}).unwrap();
            let elapsed = start.elapsed();
            let writes = db.0.lock().unwrap().total_changes() - previous;
            assert_eq!(result.len(), count);
            assert_eq!(skipped, 0);
            println!("scan {label}: {elapsed:?}, SQLite row changes: {writes}");
        };
        measure("cold");
        for _ in 0..5 {
            measure("cached");
        }
        fs::rename(root.join("12.png"), root.join("renamed.png")).unwrap();
        measure("rename");
    }
    #[test]
    fn wal_reader_keeps_snapshot_until_commit() {
        let f = Fixture::new("wal");
        let writer = open(&f.0).unwrap();
        let mut reader = open(&f.0).unwrap();
        let view = reader.transaction().unwrap();
        assert!(roots(&view).unwrap().is_empty());
        let updated = vec![f.0.join("图库")];
        put(&writer, "settings", "roots", &updated).unwrap();
        assert!(roots(&view).unwrap().is_empty());
        view.commit().unwrap();
        assert_eq!(roots(&reader).unwrap(), updated);
        drop(reader);
        writer
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .unwrap();
        drop(writer);
        assert_eq!(roots(&open(&f.0).unwrap()).unwrap(), updated);
    }

    #[test]
    fn migrates_once_and_preserves_marks_through_moves() {
        let f = Fixture::new("migration");
        let dir = &f.0;
        let p = sample(dir, "first.png");
        fs::write(dir.join("roots.json"), serde_json::to_vec(&[dir]).unwrap()).unwrap();
        fs::write(dir.join("index.json"), serde_json::to_vec(&[&p]).unwrap()).unwrap();
        persist_analysis(&dir.join("analysis"), &p.hash, &analysis()).unwrap();
        let mut db = open(dir).unwrap();
        let key = format!("{}|{}", p.path, p.hash);
        let legacy = HashMap::from([(
            key.clone(),
            Mark {
                favorite: true,
                hidden: true,
                tags: vec!["山".into()],
                ..Default::default()
            },
        )]);
        migrate_marks(&mut db, legacy.clone()).unwrap();
        assert_eq!(roots(&db).unwrap(), vec![dir.clone()]);
        assert_eq!(photos(&db).unwrap().len(), 1);
        assert_eq!(snapshot(&db).unwrap().analysis[&p.hash].qr, analysis().qr);
        let before = HashMap::from([(PathBuf::from(&p.path), p.clone())]);
        let new = dir.join("second.png");
        fs::rename(&p.path, &new).unwrap();
        let moved = inspect(&new, dir, &dir.join("thumbs"), None).unwrap();
        let copy = sample(dir, "third.png");
        assert!(relocations(&before, &[moved.clone(), copy.clone()]).is_empty());
        let moved_key = format!("{}|{}", moved.path, moved.hash);
        let after = [moved];
        let pairs = relocations(&before, &after);
        assert_eq!(pairs, vec![(key.clone(), moved_key.clone())]);
        index(&mut db, &[&after[0]], std::slice::from_ref(&p.path), &pairs).unwrap();
        drop(db);
        let mut db = open(dir).unwrap();
        let marks = migrate_marks(&mut db, legacy).unwrap();
        assert!(!marks.contains_key(&key));
        let m = &marks[&moved_key];
        assert!(m.hidden && m.favorite);
        assert_eq!(m.tags, ["山"]);
        assert_eq!(photos(&db).unwrap()[0].path, string(&new));
        assert!(dir.join("roots.json").is_file());
    }
    #[test]
    fn backup_round_trip_preserves_conflicts_and_rejects_bad_hashes() {
        let a = Fixture::new("source");
        let b = Fixture::new("dest");
        let db = open(&a.0).unwrap();
        let hash = "b".repeat(64);
        let mut record = analysis();
        record.faces = Some(vec![FaceSample {
            vector: vec![0.1; 128],
            bounds: [0.2; 4],
        }]);
        put(&db, "analysis", &hash, &record).unwrap();
        let restored: HashMap<String, Analysis> = entries(&db, "analysis").unwrap();
        assert_eq!(restored[&hash].faces.as_ref().unwrap()[0].vector.len(), 128);
        assert!(snapshot(&db).unwrap().analysis[&hash].faces.is_none());
        put(&db, "settings", "roots", &vec![&a.0]).unwrap();
        let key = format!("{}|{}", a.0.join("a.jpg").display(), hash);
        put(
            &db,
            "marks",
            &key,
            &Mark {
                hidden: true,
                ..Default::default()
            },
        )
        .unwrap();
        let json = serde_json::to_string(&snapshot(&db).unwrap()).unwrap();
        let mut dest = open(&b.0).unwrap();
        put(
            &dest,
            "marks",
            &key,
            &Mark {
                favorite: true,
                ..Default::default()
            },
        )
        .unwrap();
        let backup: Backup = serde_json::from_str(&json).unwrap();
        assert_eq!(backup.preview(&dest).unwrap().conflicts, 1);
        backup.merge(&mut dest).unwrap();
        let mut data = snapshot(&dest).unwrap();
        assert!(data.marks[&key].favorite);
        assert_eq!(data.analysis[&hash].qr, analysis().qr);
        data.analysis.insert("../bad".into(), analysis());
        data.roots.push(b.0.clone());
        assert!(data.merge(&mut dest).is_err());
        assert_eq!(roots(&dest).unwrap(), vec![a.0.clone()]);
    }
    #[test]
    fn cleanup_preserves_originals_live_hashes_and_unknown_files() {
        let f = Fixture::new("cache");
        let dir = &f.0;
        let mut db = open(dir).unwrap();
        let p = sample(dir, "keep.png");
        index(&mut db, &[&p], &[], &[]).unwrap();
        let stale = "d".repeat(64);
        let stale_file = dir.join("thumbs").join(format!("{stale}.jpg"));
        let private_file = dir.join("thumbs").join("private.jpg");
        for path in [&stale_file, &private_file] {
            fs::write(path, b"keep safe").unwrap();
        }
        for key in [&p.hash, &stale] {
            put(&db, "analysis", key, &analysis()).unwrap();
        }
        let live = HashSet::from([p.hash.clone()]);
        let stats = cache(dir, &mut db, &live, "stats").unwrap();
        assert!(
            stats.thumbnails > 0 && stats.analysis > 0 && stats.index > 0 && stats.orphaned > 0
        );
        cache(dir, &mut db, &live, "orphaned").unwrap();
        assert!(!stale_file.exists() && Path::new(&p.thumb).exists());
        assert_eq!(snapshot(&db).unwrap().analysis.len(), 1);
        for action in ["thumbnails", "analysis", "index"] {
            cache(dir, &mut db, &live, action).unwrap();
        }
        assert!(photos(&db).unwrap().is_empty() && snapshot(&db).unwrap().analysis.is_empty());
        assert!(unchanged(Path::new(&p.path), &p.hash) && private_file.is_file());
    }
}
