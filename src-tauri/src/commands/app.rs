//! Thin typed commands for paths, config.toml and logging.

use tauri::State;

use crate::config;
use crate::logging::{self, LevelHandle};
use crate::opener;
use crate::paths::AppPaths;

/// The log-level handle, kept so `config.toml` can change the level after it is read.
/// `None` when the log file could not be opened: the app still runs, just without a log.
pub struct LogState(pub Option<LevelHandle>);

#[tauri::command]
pub async fn app_paths(paths: State<'_, AppPaths>) -> Result<AppPaths, String> {
    Ok(paths.inner().clone())
}

#[tauri::command]
pub async fn config_ensure_default(
    paths: State<'_, AppPaths>,
    content: String,
) -> Result<(), String> {
    config::ensure_default(&paths.config_dir, &content)
}

#[tauri::command]
pub async fn config_read(paths: State<'_, AppPaths>) -> Result<Option<String>, String> {
    config::read(&paths.config_dir)
}

#[tauri::command]
pub async fn config_write(paths: State<'_, AppPaths>, content: String) -> Result<(), String> {
    config::write(&paths.config_dir, &content)
}

#[tauri::command]
pub async fn log_write(level: String, message: String) -> Result<(), String> {
    logging::write(&level, &message);
    Ok(())
}

#[tauri::command]
pub async fn log_read_recent(
    paths: State<'_, AppPaths>,
    limit: Option<usize>,
) -> Result<Vec<String>, String> {
    logging::read_recent(&paths.log_dir, limit.unwrap_or(100))
}

#[tauri::command]
pub async fn log_set_level(state: State<'_, LogState>, level: String) -> Result<(), String> {
    match &state.0 {
        Some(handle) => logging::set_level(handle, &level),
        None => Ok(()),
    }
}

#[tauri::command]
pub async fn open_folder(paths: State<'_, AppPaths>, target: String) -> Result<(), String> {
    let dir = match target.as_str() {
        "config" => paths.config_dir.clone(),
        "log" => paths.log_dir.clone(),
        "data" => paths.data_dir.clone(),
        "userspace" => paths.user_space_dir.clone(),
        _ => return Err(format!("unknown folder target '{target}'")),
    };
    opener::open_folder(&dir)
}
