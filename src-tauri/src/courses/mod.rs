//! Course library access: read-only, confined to the configured library roots. This is the host
//! adapter for the core `CourseRepo` port. It only moves text; parsing and validation live in
//! `core`. The rules mirror `packages/cli/src/node-course-repo.ts` and the shared contract
//! (`packages/cli/src/course-repo.contract.ts`); `tests.rs` repeats the same cases.

use std::collections::BTreeSet;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

pub const MAX_TEXT_BYTES: u64 = 1_000_000;
pub const MAX_LISTED_FILES: usize = 2_000;
const MAX_DEPTH: usize = 12;

/// Windows treats these as devices in any folder, with or without an extension (`CON`, `nul.txt`);
/// opening one can hang the process. Refused on every platform. Mirrors `repo-path.ts`.
const RESERVED_DEVICE_NAMES: [&str; 22] = [
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

fn safe_segment(part: &str) -> bool {
    if part.is_empty() || part == "." || part == ".." {
        return false;
    }
    // Windows strips trailing dots and spaces, so `lesson.toml ` would alias `lesson.toml`.
    if part.ends_with('.') || part.ends_with(' ') {
        return false;
    }
    let stem = part
        .split('.')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_uppercase();
    !RESERVED_DEVICE_NAMES.contains(&stem.as_str())
}

/// A path inside a course: relative, `/`-separated, no `.`/`..`/empty parts, no backslash, colon,
/// `$` or control characters, no Windows device names, no segment ending in a dot or space. The
/// empty string is the course folder itself. Mirrors `isSafeRepoPath` in `repo-path.ts`.
pub fn safe_rel(path: &str) -> bool {
    if path.is_empty() {
        return true;
    }
    if path.chars().count() > 260 || path.starts_with('/') || path.ends_with('/') {
        return false;
    }
    if path
        .chars()
        .any(|c| c == '\\' || c == ':' || c == '$' || c.is_control())
    {
        return false;
    }
    path.split('/').all(safe_segment)
}

/// A course folder name is one safe segment.
pub fn safe_course(name: &str) -> bool {
    !name.is_empty() && !name.contains('/') && safe_rel(name)
}

/// `~`, `~/x` and `~\x` mean the home folder; anything else is used as given.
pub fn expand_home(raw: &str, home: &Path) -> PathBuf {
    if raw == "~" {
        return home.to_path_buf();
    }
    match raw.strip_prefix("~/").or_else(|| raw.strip_prefix("~\\")) {
        Some(rest) => home.join(rest),
        None => PathBuf::from(raw),
    }
}

/// The library location when `config.toml` names none: `<home>/questify/courses`.
pub fn default_roots(home: &Path) -> Vec<PathBuf> {
    vec![home.join("questify").join("courses")]
}

fn course_dir(roots: &[PathBuf], course: &str) -> Result<Option<PathBuf>, String> {
    if !safe_course(course) {
        return Err(format!("bad course folder: {course}"));
    }
    Ok(roots.iter().map(|r| r.join(course)).find(|p| p.is_dir()))
}

/// The absolute path of `rel` inside the course (`None` if the course does not exist). Fails if
/// the path is unsafe or, after resolving symlinks, leaves the course folder.
pub(crate) fn resolve_inside(
    roots: &[PathBuf],
    course: &str,
    rel: &str,
) -> Result<Option<PathBuf>, String> {
    if !safe_rel(rel) {
        return Err(format!("bad path: {rel}"));
    }
    let Some(dir) = course_dir(roots, course)? else {
        return Ok(None);
    };
    let full = if rel.is_empty() {
        dir.clone()
    } else {
        rel.split('/').fold(dir.clone(), |p, part| p.join(part))
    };
    let real_dir = dir.canonicalize().map_err(|e| e.to_string())?;
    match full.canonicalize() {
        // Return the resolved path, so what we check is what we read (no check/read gap).
        Ok(real_full) if real_full.starts_with(&real_dir) => Ok(Some(real_full)),
        Ok(_) => Err(format!("path leaves the course folder: {rel}")),
        // Not there (yet): callers treat that as empty / missing.
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(Some(full)),
        // Anything else (permissions, loops) must not silently skip the containment check.
        Err(e) => Err(format!("cannot resolve {rel}: {e}")),
    }
}

/// Validates the roots named in `config.toml`: `~` is expanded and every root must be an absolute
/// path (an empty or relative root would resolve against the app's working folder). An empty list
/// means the default location.
pub fn validate_roots(raw: &[String], home: &Path) -> Result<Vec<PathBuf>, String> {
    if raw.is_empty() {
        return Ok(default_roots(home));
    }
    raw.iter()
        .map(|entry| {
            let root = expand_home(entry, home);
            if entry.trim().is_empty() || !root.is_absolute() {
                return Err(format!(
                    "library root \"{entry}\" must be an absolute path (or start with ~)"
                ));
            }
            Ok(root)
        })
        .collect()
}

/// Folder names directly inside the roots, sorted; the first root wins on a clash.
pub fn list_course_folders(roots: &[PathBuf]) -> Vec<String> {
    let mut seen = BTreeSet::new();
    for root in roots {
        let Ok(entries) = fs::read_dir(root) else {
            continue;
        };
        for entry in entries.flatten() {
            let is_dir = entry.file_type().map(|t| t.is_dir()).unwrap_or(false);
            let name = entry.file_name().to_string_lossy().into_owned();
            if is_dir && safe_course(&name) {
                seen.insert(name);
            }
        }
    }
    seen.into_iter().collect()
}

/// Sub-folder names directly inside `dir`, sorted. Empty if the course or folder is missing.
pub fn list_dirs(roots: &[PathBuf], course: &str, dir: &str) -> Result<Vec<String>, String> {
    let Some(full) = resolve_inside(roots, course, dir)? else {
        return Ok(Vec::new());
    };
    let Ok(entries) = fs::read_dir(full) else {
        return Ok(Vec::new());
    };
    let mut names: Vec<String> = entries
        .flatten()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    Ok(names)
}

fn walk(dir: &Path, prefix: &str, depth: usize, out: &mut Vec<String>) {
    if depth > MAX_DEPTH {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if out.len() >= MAX_LISTED_FILES {
            return;
        }
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        let name = entry.file_name().to_string_lossy().into_owned();
        if kind.is_dir() {
            walk(&entry.path(), &format!("{prefix}{name}/"), depth + 1, out);
        } else if kind.is_file() {
            out.push(format!("{prefix}{name}"));
        }
    }
}

/// Every file below `dir` as relative `/` paths, sorted, capped. Empty if missing.
pub fn list_files(roots: &[PathBuf], course: &str, dir: &str) -> Result<Vec<String>, String> {
    let Some(full) = resolve_inside(roots, course, dir)? else {
        return Ok(Vec::new());
    };
    let mut out = Vec::new();
    walk(&full, "", 0, &mut out);
    out.sort();
    Ok(out)
}

/// UTF-8 text of a file; `None` if it does not exist or is not a file; error if too large.
pub fn read_text(roots: &[PathBuf], course: &str, rel: &str) -> Result<Option<String>, String> {
    let Some(full) = resolve_inside(roots, course, rel)? else {
        return Ok(None);
    };
    let meta = match fs::metadata(&full) {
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
    let bytes = fs::read(&full).map_err(|e| e.to_string())?;
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|_| format!("not valid UTF-8 text: {rel}"))
}

#[cfg(test)]
mod tests;
