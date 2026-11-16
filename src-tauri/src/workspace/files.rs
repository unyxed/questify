//! Reading, writing and watching the files of an existing workspace (the learner's editable copy).
//! Every path is confined to the workspace folder (symlinks and junctions included), text is UTF-8
//! up to 1 MB, and writes are atomic so Zed or the editor never sees a half-written file.

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::Duration;

use notify::{recommended_watcher, EventKind, PollWatcher, RecursiveMode, Watcher};

use crate::courses::{safe_course, safe_rel, MAX_TEXT_BYTES};
use crate::fsutil::write_atomic;

/// The workspace folder of a lesson for the given target, which must already exist.
pub fn dir(root: &Path, course: &str, lesson: &str, target: &str) -> Result<PathBuf, String> {
    super::check_target(target)?;
    if !safe_course(course) {
        return Err(format!("bad course folder: {course}"));
    }
    if !safe_course(lesson) {
        return Err(format!("bad lesson folder: {lesson}"));
    }
    let dir = root.join(course).join(lesson);
    if dir.is_dir() {
        Ok(dir)
    } else {
        Err(format!(
            "the workspace for {course}/{lesson} has not been created yet"
        ))
    }
}

/// `rel` inside `dir`, refusing anything that would leave it (after resolving links).
fn confined(dir: &Path, rel: &str) -> Result<PathBuf, String> {
    if rel.is_empty() || !safe_rel(rel) {
        return Err(format!("bad path: {rel}"));
    }
    let full = rel.split('/').fold(dir.to_path_buf(), |p, s| p.join(s));
    let real_dir = dir.canonicalize().map_err(|e| e.to_string())?;
    // The nearest existing ancestor decides: a new file's parent must be inside the workspace.
    let mut probe = full.as_path();
    while !probe.exists() {
        probe = probe.parent().ok_or_else(|| format!("bad path: {rel}"))?;
    }
    let real = probe.canonicalize().map_err(|e| e.to_string())?;
    if real.starts_with(&real_dir) {
        Ok(full)
    } else {
        Err(format!("path leaves the workspace: {rel}"))
    }
}

/// UTF-8 text of a workspace file; `None` if it does not exist or is not a file.
pub fn read_file(dir: &Path, rel: &str) -> Result<Option<String>, String> {
    let path = confined(dir, rel)?;
    let meta = match fs::metadata(&path) {
        Ok(m) => m,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    if !meta.is_file() {
        return Ok(None);
    }
    if meta.len() > MAX_TEXT_BYTES {
        return Err(format!("file too large: {rel}"));
    }
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|_| format!("not valid UTF-8 text: {rel}"))
}

/// Replaces (or creates) a workspace file atomically.
pub fn write_file(dir: &Path, rel: &str, text: &str) -> Result<(), String> {
    if text.len() as u64 > MAX_TEXT_BYTES {
        return Err(format!("file too large: {rel}"));
    }
    let path = confined(dir, rel)?;
    if path.is_dir() {
        return Err(format!("{rel} is a folder"));
    }
    write_atomic(&path, text)
}

/// A change to a workspace file, as a relative `/` path.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Change {
    pub path: String,
}

fn relative(dir: &Path, path: &Path) -> Option<String> {
    let rel = path.strip_prefix(dir).ok()?;
    let parts: Vec<String> = rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect();
    let last = parts.last()?;
    // Our own atomic writes leave `<name>.tmp` for a moment; editors leave swap files. Not changes.
    if last.ends_with(".tmp") || last.ends_with('~') || last.starts_with(".#") {
        return None;
    }
    Some(parts.join("/"))
}

/// Watches the workspace folder and reports every changed file (not folders, not our temp files).
///
/// `poll` is for the `linux` target: a `\\wsl.localhost` share gives no change notifications, so
/// the folder is polled (250 ms, ADR 0013 point 5). The host target uses the OS watcher. Either
/// way the returned value stops watching when dropped.
pub fn watch(
    dir: &Path,
    poll: bool,
    on_change: impl Fn(Change) + Send + 'static,
) -> Result<Box<dyn Watcher + Send + Sync>, String> {
    let root = dir.canonicalize().map_err(|e| e.to_string())?;
    let base = root.clone();
    let handler = move |res: notify::Result<notify::Event>| {
        let Ok(event) = res else { return };
        if !matches!(
            event.kind,
            EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)
        ) {
            return;
        }
        for path in &event.paths {
            if path.is_dir() {
                continue;
            }
            if let Some(rel) = relative(&base, path) {
                on_change(Change { path: rel });
            }
        }
    };
    let mut watcher: Box<dyn Watcher + Send + Sync> = if poll {
        let config = notify::Config::default().with_poll_interval(Duration::from_millis(250));
        Box::new(
            PollWatcher::new(handler, config).map_err(|e| e.to_string())?,
        )
    } else {
        Box::new(
            recommended_watcher(handler).map_err(|e| e.to_string())?,
        )
    };
    watcher
        .watch(&root, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;
    Ok(watcher)
}
