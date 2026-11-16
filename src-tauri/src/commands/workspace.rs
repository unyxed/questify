//! Thin typed commands over `crate::workspace` (the host side of the core `Workspace` and
//! `Opener` ports). File work runs on the blocking pool so a slow disk never stalls the app.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use notify::Watcher;
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use crate::commands::courses::CoursesState;
use crate::commands::targets::TargetsState;
use crate::opener;
use crate::workspace::{self, files, Ensured};

/// Where learner workspaces live and the live watchers. The `host` root is
/// `<home>/questify/workspace`; a `linux` workspace lives in the distro home
/// (`questify/workspace` there, reached through `\\wsl.localhost\<distro>`, ADR 0013).
pub struct WorkspaceState {
    host_root: PathBuf,
    /// One live watcher per open workspace (dropped to stop watching). Shared with the blocking
    /// closures, which cannot borrow the `State`.
    watchers: Arc<Mutex<HashMap<String, Box<dyn Watcher + Send + Sync>>>>,
}

impl WorkspaceState {
    pub fn new(home: PathBuf) -> Self {
        Self {
            host_root: workspace::default_root(&home),
            watchers: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}

/// The root for one workspace key: the host folder, or the distro's share root. A `linux` target
/// without a distro is refused with the fix (the UI always sends one).
fn root_for(
    host_root: &Path,
    targets: &TargetsState,
    target: &str,
    distro: Option<String>,
) -> Result<PathBuf, String> {
    match (target, distro.as_deref()) {
        ("host", _) => Ok(host_root.to_path_buf()),
        ("linux", Some(distro)) if !distro.is_empty() => {
            let info = targets.info_cache.get(distro)?;
            Ok(crate::wsl::to_unc(distro, &workspace::linux_root(&info.home)))
        }
        ("linux", _) => Err(
            "no Linux distro was given for this lesson (Settings > Targets picks one)".into(),
        ),
        (other, _) => Err(format!("unknown execution target: {other}")),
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
/// returned untouched. `target` is `host` or `linux`; a `linux` workspace is created inside the
/// distro home and reached through `\\wsl.localhost` (the `distro` names it, ADR 0013).
#[tauri::command]
pub async fn workspace_ensure(
    courses: State<'_, CoursesState>,
    state: State<'_, WorkspaceState>,
    targets: State<'_, Arc<TargetsState>>,
    course: String,
    lesson: String,
    target: String,
    distro: Option<String>,
) -> Result<Ensured, String> {
    let roots = courses.roots()?;
    let host_root = state.host_root.clone();
    let targets = targets.inner().clone();
    blocking(move || {
        let root = root_for(&host_root, &targets, &target, distro)?;
        workspace::ensure(&roots, &root, &course, &lesson, &target)
    })
    .await
}

/// UTF-8 text of a workspace file, or null if it does not exist.
#[tauri::command]
pub async fn workspace_read(
    state: State<'_, WorkspaceState>,
    targets: State<'_, Arc<TargetsState>>,
    course: String,
    lesson: String,
    target: String,
    path: String,
    distro: Option<String>,
) -> Result<Option<String>, String> {
    let host_root = state.host_root.clone();
    let targets = targets.inner().clone();
    blocking(move || {
        let root = root_for(&host_root, &targets, &target, distro)?;
        files::read_file(&files::dir(&root, &course, &lesson, &target)?, &path)
    })
    .await
}

/// Replaces (or creates) a workspace file atomically.
#[tauri::command]
#[allow(clippy::too_many_arguments)] // one flat, typed argument per field of the call
pub async fn workspace_write(
    state: State<'_, WorkspaceState>,
    targets: State<'_, Arc<TargetsState>>,
    course: String,
    lesson: String,
    target: String,
    path: String,
    text: String,
    distro: Option<String>,
) -> Result<(), String> {
    let host_root = state.host_root.clone();
    let targets = targets.inner().clone();
    blocking(move || {
        let root = root_for(&host_root, &targets, &target, distro)?;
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
/// A `linux` workspace is polled (the share has no change notifications).
#[tauri::command]
pub async fn workspace_watch(
    app: AppHandle,
    state: State<'_, WorkspaceState>,
    targets: State<'_, Arc<TargetsState>>,
    course: String,
    lesson: String,
    target: String,
    distro: Option<String>,
) -> Result<(), String> {
    let host_root = state.host_root.clone();
    let watchers = state.watchers.clone();
    let targets = targets.inner().clone();
    blocking(move || {
        let root = root_for(&host_root, &targets, &target, distro)?;
        let dir = files::dir(&root, &course, &lesson, &target)?;
        let key = watch_key(&course, &lesson, &target);
        let poll = target == "linux";
        let mut watchers = watchers.lock().map_err(|e| e.to_string())?;
        if watchers.contains_key(&key) {
            return Ok(());
        }
        let base = ChangedPayload {
            course,
            lesson,
            target,
            path: String::new(),
        };
        let watcher = files::watch(&dir, poll, move |change| {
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
    })
    .await
}

/// Stops watching a workspace (when its screen closes).
#[tauri::command]
pub async fn workspace_unwatch(
    state: State<'_, WorkspaceState>,
    course: String,
    lesson: String,
    target: String,
) -> Result<(), String> {
    let watchers = state.watchers.clone();
    blocking(move || {
        watchers
            .lock()
            .map_err(|e| e.to_string())?
            .remove(&watch_key(&course, &lesson, &target));
        Ok(())
    })
    .await
}

/// Opens the lesson workspace folder in Zed: `zed <folder>` on the host, `zed --wsl <user>@<distro>
/// <linux-path>` for a `linux` workspace (ADR 0013 point 5).
#[tauri::command]
pub async fn workspace_open_in_zed(
    state: State<'_, WorkspaceState>,
    targets: State<'_, Arc<TargetsState>>,
    course: String,
    lesson: String,
    target: String,
    distro: Option<String>,
) -> Result<(), String> {
    let host_root = state.host_root.clone();
    let targets = targets.inner().clone();
    blocking(move || match target.as_str() {
        "host" => opener::open_in_zed(&files::dir(&host_root, &course, &lesson, &target)?),
        "linux" => {
            let root = root_for(&host_root, &targets, &target, distro.clone())?;
            let dir = files::dir(&root, &course, &lesson, &target)?;
            let distro = distro.filter(|d| !d.is_empty()).ok_or_else(|| {
                "no Linux distro was given for this lesson (Settings > Targets picks one)"
                    .to_string()
            })?;
            let dir_linux = crate::wsl::to_linux(&distro, &dir)?;
            let info = targets.info_cache.get(&distro)?;
            opener::open_in_zed_wsl(&distro, &info.user, &dir_linux)
        }
        other => Err(format!("unknown execution target: {other}")),
    })
    .await
}
