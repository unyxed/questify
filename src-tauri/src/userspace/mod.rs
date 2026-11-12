//! User space: the owner's editable files (settings, themes, layouts) in the OS config dir
//! `questify-app/` (docs/spec/customization.md). This module is the host adapter for the core
//! `UserSpace` port: it owns paths, atomic writes and file watching. No business rules here.

use std::fs;
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};

use notify::{EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Settings,
    Theme,
    Layout,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Change {
    pub kind: Kind,
    pub name: String,
}

#[derive(Debug, Deserialize)]
pub struct DefaultFile {
    pub kind: Kind,
    pub name: String,
    pub content: String,
}

/// Windows treats these names as devices (`themes/con.json` is the console), whatever the case.
const RESERVED_NAMES: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// A theme or layout name is a file name, never a path: `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`,
/// and not a Windows device name.
fn valid_name(name: &str) -> bool {
    let mut chars = name.chars();
    matches!(chars.next(), Some(c) if c.is_ascii_alphanumeric())
        && name.len() <= 64
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        && !RESERVED_NAMES.contains(&name.to_ascii_uppercase().as_str())
}

/// Writes a file by writing a temp file next to it and renaming, so nobody sees a half-written file.
fn write_atomic(path: &Path, content: &str) -> Result<(), String> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, content).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

/// Where a user-space file lives under `base`. Rejects names that could escape the folder.
pub fn file_path(base: &Path, kind: Kind, name: &str) -> Result<PathBuf, String> {
    if !valid_name(name) {
        return Err(format!("invalid file name \"{name}\""));
    }
    Ok(match kind {
        Kind::Settings => base.join("settings.json"),
        Kind::Theme => base.join("themes").join(format!("{name}.json")),
        Kind::Layout => base.join("layouts").join(format!("{name}.json")),
    })
}

/// Maps a path inside `base` back to the file it represents; `None` for anything else
/// (temp files, other folders, other extensions).
pub fn change_from_path(base: &Path, path: &Path) -> Option<Change> {
    let rel = path.strip_prefix(base).ok()?;
    let parts: Vec<&str> = rel
        .components()
        .map(|c| match c {
            Component::Normal(s) => s.to_str(),
            _ => None,
        })
        .collect::<Option<_>>()?;
    let stem = |file: &str| file.strip_suffix(".json").map(str::to_owned);
    match parts.as_slice() {
        ["settings.json"] => Some(Change {
            kind: Kind::Settings,
            name: "settings".into(),
        }),
        ["themes", file] => stem(file).filter(|n| valid_name(n)).map(|name| Change {
            kind: Kind::Theme,
            name,
        }),
        ["layouts", file] => stem(file).filter(|n| valid_name(n)).map(|name| Change {
            kind: Kind::Layout,
            name,
        }),
        _ => None,
    }
}

/// Writes each default that does not exist yet. Never overwrites an existing file.
pub fn ensure_defaults(base: &Path, files: &[DefaultFile]) -> Result<(), String> {
    for f in files {
        let path = file_path(base, f.kind, &f.name)?;
        if !path.exists() {
            write_atomic(&path, &f.content)?;
        }
    }
    Ok(())
}

/// File text, or `None` when the file does not exist.
pub fn read(base: &Path, kind: Kind, name: &str) -> Result<Option<String>, String> {
    match fs::read_to_string(file_path(base, kind, name)?) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Replaces a file atomically (write a temp file, then rename), so a watcher or editor never
/// sees a half-written file.
pub fn write(base: &Path, kind: Kind, name: &str, content: &str) -> Result<(), String> {
    write_atomic(&file_path(base, kind, name)?, content)
}

/// Watches the whole folder and reports every change to a user-space file.
pub fn watch(
    base: &Path,
    on_change: impl Fn(Change) + Send + 'static,
) -> Result<RecommendedWatcher, String> {
    fs::create_dir_all(base).map_err(|e| e.to_string())?;
    let root = base.to_path_buf();
    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        let Ok(event) = res else { return };
        if !matches!(
            event.kind,
            EventKind::Create(_) | EventKind::Modify(_) | EventKind::Remove(_)
        ) {
            return;
        }
        for path in &event.paths {
            if let Some(change) = change_from_path(&root, path) {
                on_change(change);
            }
        }
    })
    .map_err(|e| e.to_string())?;
    watcher
        .watch(base, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;
    Ok(watcher)
}

#[cfg(test)]
mod tests;
