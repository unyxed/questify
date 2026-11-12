//! Thin typed command over `crate::workspace` (the host side of the core `Workspace` port).
//! File work runs on the blocking pool so a slow disk never stalls the app.

use std::path::PathBuf;

use tauri::State;

use crate::commands::courses::CoursesState;
use crate::workspace::{self, Ensured};

/// Where learner workspaces live (`<home>/questify/workspace`).
pub struct WorkspaceState {
    root: PathBuf,
}

impl WorkspaceState {
    pub fn new(home: PathBuf) -> Self {
        Self {
            root: workspace::default_root(&home),
        }
    }
}

/// Creates the learner workspace from the lesson's `starter/` on first open; an existing one is
/// returned untouched. `target` is `host` (`linux` arrives with M2.5).
#[tauri::command]
pub async fn workspace_ensure(
    courses: State<'_, CoursesState>,
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
) -> Result<Ensured, String> {
    let roots = courses.roots()?;
    let root = state.root.clone();
    tauri::async_runtime::spawn_blocking(move || {
        workspace::ensure(&roots, &root, &course, &lesson, &target)
    })
    .await
    .map_err(|e| e.to_string())?
}
