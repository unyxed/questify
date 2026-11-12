//! Thin typed commands over `crate::workspace` (the host side of the core `Workspace` and
//! `Opener` ports). File work runs on the blocking pool so a slow disk never stalls the app.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use notify::RecommendedWatcher;
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use crate::commands::courses::CoursesState;
use crate::opener;
use crate::workspace::{self, files, Ensured};

/// Where learner workspaces live (`<home>/questify/workspace`) and the live watchers.
pub struct WorkspaceState {
    root: PathBuf,
    /// One live watcher per open workspace (dropped to stop watching).
    watchers: Mutex<HashMap<String, RecommendedWatcher>>,
}

impl WorkspaceState {
    pub fn new(home: PathBuf) -> Self {
        Self {
            root: workspace::default_root(&home),
            watchers: Mutex::new(HashMap::new()),
        }
    }
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

/// Creates the learner workspace from the lesson starter on first open; an existing one is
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
    blocking(move || workspace::ensure(&roots, &root, &course, &lesson, &target)).await
}

/// UTF-8 text of a workspace file, or null if it does not exist.
#[tauri::command]
pub async fn workspace_read(
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
    path: String,
) -> Result<Option<String>, String> {
    let root = state.root.clone();
    blocking(move || files::read_file(&files::dir(&root, &course, &lesson, &target)?, &path)).await
}

/// Replaces (or creates) a workspace file atomically.
#[tauri::command]
pub async fn workspace_write(
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
    path: String,
    text: String,
) -> Result<(), String> {
    let root = state.root.clone();
    blocking(move || {
        files::write_file(&files::dir(&root, &course, &lesson, &target)?, &path, &text)
    })
    .await
}

/// Payload of the `workspace://changed` event.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ChangedPayload {
    course: String,
    lesson: String,
    target: String,
    path: String,
}

fn watch_key(course: &str, lesson: &str, target: &str) -> String {
    format!("{target}/{course}/{lesson}")
}

/// Starts watching a workspace (once per workspace). Changes arrive as `workspace://changed`.
#[tauri::command]
pub async fn workspace_watch(
    app: AppHandle,
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
) -> Result<(), String> {
    let dir = files::dir(&state.root, &course, &lesson, &target)?;
    let key = watch_key(&course, &lesson, &target);
    let mut watchers = state.watchers.lock().map_err(|e| e.to_string())?;
    if watchers.contains_key(&key) {
        return Ok(());
    }
    let base = ChangedPayload {
        course,
        lesson,
        target,
        path: String::new(),
    };
    let watcher = files::watch(&dir, move |change| {
        let _ = app.emit(
            "workspace://changed",
            ChangedPayload {
                path: change.path,
                ..base.clone()
            },
        );
    })?;
    watchers.insert(key, watcher);
    Ok(())
}

/// Stops watching a workspace (when its screen closes).
#[tauri::command]
pub async fn workspace_unwatch(
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
) -> Result<(), String> {
    let mut watchers = state.watchers.lock().map_err(|e| e.to_string())?;
    watchers.remove(&watch_key(&course, &lesson, &target));
    Ok(())
}

/// Opens the lesson workspace folder in Zed.
#[tauri::command]
pub async fn workspace_open_in_zed(
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
) -> Result<(), String> {
    let root = state.root.clone();
    blocking(move || opener::open_in_zed(&files::dir(&root, &course, &lesson, &target)?)).await
}
