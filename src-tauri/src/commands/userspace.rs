//! Thin typed commands over `crate::userspace` (the host side of the core `UserSpace` port).

use std::path::PathBuf;
use std::sync::Mutex;

use notify::RecommendedWatcher;
use tauri::{AppHandle, Emitter, State};

use crate::userspace::{self, Change, DefaultFile, Kind};

/// The config folder and the live watcher (kept alive for the life of the app).
pub struct UserSpaceState {
    base: PathBuf,
    watcher: Mutex<Option<RecommendedWatcher>>,
}

impl UserSpaceState {
    pub fn new(base: PathBuf) -> Self {
        Self {
            base,
            watcher: Mutex::new(None),
        }
    }
}

#[tauri::command]
pub async fn userspace_dir(state: State<'_, UserSpaceState>) -> Result<String, String> {
    Ok(state.base.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn userspace_ensure_defaults(
    state: State<'_, UserSpaceState>,
    files: Vec<DefaultFile>,
) -> Result<(), String> {
    userspace::ensure_defaults(&state.base, &files)
}

#[tauri::command]
pub async fn userspace_read(
    state: State<'_, UserSpaceState>,
    kind: Kind,
    name: String,
) -> Result<Option<String>, String> {
    userspace::read(&state.base, kind, &name)
}

#[tauri::command]
pub async fn userspace_write(
    state: State<'_, UserSpaceState>,
    kind: Kind,
    name: String,
    content: String,
) -> Result<(), String> {
    userspace::write(&state.base, kind, &name, &content)
}

/// Starts watching (once). Changes arrive as the `userspace://changed` event.
#[tauri::command]
pub async fn userspace_watch(
    app: AppHandle,
    state: State<'_, UserSpaceState>,
) -> Result<(), String> {
    let mut slot = state.watcher.lock().map_err(|e| e.to_string())?;
    if slot.is_none() {
        let watcher = userspace::watch(&state.base, move |change: Change| {
            let _ = app.emit("userspace://changed", change);
        })?;
        *slot = Some(watcher);
    }
    Ok(())
}
