//! Learner workspace: the learner's editable copy of a lesson's `starter/`. Host adapter for the
//! core `Workspace` port. Rules (docs/spec/lesson-format.md, "Workspace"; ADR 0013):
//!
//! - created from `starter/` the first time a lesson is opened, never again;
//! - never overwritten: if the folder exists it is left exactly as the learner has it (a deleted
//!   file stays deleted; `reset` is a separate, confirmed action);
//! - created atomically (copied to a staging folder, then renamed), so a crash cannot leave a
//!   half-copied workspace that later looks like the learner's own;
//! - only the files of `starter/` are copied (never `solution/`, `tests/` or hidden tests).
//!
//! The mirrored tests live in `tests.rs` and run on every OS in the CI matrix.

pub mod files;

use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use serde::Serialize;

use crate::courses::{self, MAX_LISTED_FILES};

/// Makes each staging folder name unique, so two concurrent opens of one lesson never share one.
static STAGING_SEQ: AtomicU64 = AtomicU64::new(0);

/// Where the learner's workspaces live for the `host` target: `<home>/questify/workspace`.
pub fn default_root(home: &Path) -> PathBuf {
    home.join("questify").join("workspace")
}

/// The workspace root *inside* a distro for the `linux` target: the distro home's
/// `questify/workspace` (ADR 0013 point 5). The host reaches it through `wsl::to_unc`.
pub fn linux_root(distro_home: &str) -> String {
    format!("{}/questify/workspace", distro_home.trim_end_matches('/'))
}

#[cfg(test)]
mod linux_root_tests {
    use super::linux_root;

    #[test]
    fn the_linux_root_is_the_distro_homes_questify_workspace() {
        assert_eq!(linux_root("/home/u"), "/home/u/questify/workspace");
        assert_eq!(linux_root("/home/u/"), "/home/u/questify/workspace");
    }
}

/// What `ensure` did and what the workspace holds now.
#[derive(Debug, Serialize)]
pub struct Ensured {
    /// True when this call created the workspace from `starter/`.
    pub created: bool,
    /// Every file in the workspace as relative `/` paths, sorted.
    pub files: Vec<String>,
}

/// Both targets are real since M2.5: `host` runs on the OS, `linux` in a distro (ADR 0013).
fn check_target(target: &str) -> Result<(), String> {
    match target {
        "host" | "linux" => Ok(()),
        other => Err(format!("unknown execution target: {other}")),
    }
}

/// Makes sure `<workspace_root>/<course>/<lesson>` exists, creating it from the lesson's starter on
/// first use. Existing workspaces are returned untouched.
pub fn ensure(
    roots: &[PathBuf],
    workspace_root: &Path,
    course: &str,
    lesson: &str,
    target: &str,
) -> Result<Ensured, String> {
    check_target(target)?;
    if !courses::safe_course(course) {
        return Err(format!("bad course folder: {course}"));
    }
    if !courses::safe_course(lesson) {
        return Err(format!("bad lesson folder: {lesson}"));
    }
    // If `dest` is a link to a folder, it counts as the learner's workspace (they own that folder).
    let dest = workspace_root.join(course).join(lesson);
    if dest.is_dir() {
        return Ok(Ensured {
            created: false,
            files: list(&dest),
        });
    }

    let starter = format!("lessons/{lesson}/starter");
    if courses::list_course_folders(roots)
        .iter()
        .all(|name| name != course)
    {
        return Err(format!("course not found: {course}"));
    }
    // Existence check only; the file reads below go through the confined helpers.
    courses::resolve_inside(roots, course, &starter)?
        .filter(|p| p.is_dir())
        .ok_or_else(|| format!("lesson {course}/{lesson} has no starter folder"))?;
    let files = courses::list_files(roots, course, &starter)?;
    if files.len() >= MAX_LISTED_FILES {
        return Err(format!(
            "starter has too many files (limit {MAX_LISTED_FILES})"
        ));
    }
    // An empty starter is an error (L003: code lessons need one) and matches the in-memory fake.
    if files.is_empty() {
        return Err(format!("lesson {course}/{lesson} has no starter folder"));
    }
    // Read everything first: a bad file (too large, not UTF-8, unsafe name) fails before any write.
    let mut contents = Vec::with_capacity(files.len());
    for rel in &files {
        let text = courses::read_text(roots, course, &format!("{starter}/{rel}"))?
            .ok_or_else(|| format!("starter file vanished: {rel}"))?;
        contents.push((rel.as_str(), text));
    }

    let parent = workspace_root.join(course);
    fs::create_dir_all(&parent).map_err(|e| e.to_string())?;
    // A crash can leave a `.<lesson>.staging-*` folder behind; it is hidden from `list` and harmless.
    let seq = STAGING_SEQ.fetch_add(1, Ordering::Relaxed);
    let staging = parent.join(format!(".{lesson}.staging-{}-{seq}", std::process::id()));
    let _ = fs::remove_dir_all(&staging);
    let built = build(&staging, &contents);
    if let Err(e) = built {
        let _ = fs::remove_dir_all(&staging);
        return Err(e);
    }
    match fs::rename(&staging, &dest) {
        Ok(()) => Ok(Ensured {
            created: true,
            files: list(&dest),
        }),
        Err(e) => {
            let _ = fs::remove_dir_all(&staging);
            // Lost a race with another open of the same lesson: theirs stands.
            if dest.is_dir() {
                Ok(Ensured {
                    created: false,
                    files: list(&dest),
                })
            } else if e.kind() == ErrorKind::PermissionDenied {
                Err(format!("cannot create the workspace: {e}"))
            } else {
                Err(e.to_string())
            }
        }
    }
}

fn build(staging: &Path, contents: &[(&str, String)]) -> Result<(), String> {
    fs::create_dir_all(staging).map_err(|e| e.to_string())?;
    for (rel, text) in contents {
        let path = rel.split('/').fold(staging.to_path_buf(), |p, s| p.join(s));
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        fs::write(&path, text).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn list(dir: &Path) -> Vec<String> {
    fn walk(dir: &Path, prefix: &str, out: &mut Vec<String>) {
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
                walk(&entry.path(), &format!("{prefix}{name}/"), out);
            } else if kind.is_file() {
                out.push(format!("{prefix}{name}"));
            }
        }
    }
    let mut out = Vec::new();
    walk(dir, "", &mut out);
    out.sort();
    out
}

#[cfg(test)]
mod tests;
