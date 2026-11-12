//! Small filesystem helpers shared by the host modules.

use std::fs;
use std::path::Path;

/// Replaces a file by writing `<name>.tmp` next to it and renaming, so nobody (a watcher, an
/// editor, a crash) ever sees a half-written file. Creates the parent folder if needed.
pub fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let mut tmp_name = path
        .file_name()
        .ok_or_else(|| "path has no file name".to_string())?
        .to_os_string();
    tmp_name.push(".tmp");
    let tmp = path.with_file_name(tmp_name);
    fs::write(&tmp, content).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}
