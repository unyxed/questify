//! Thin typed commands over `crate::courses` (the host side of the core `CourseRepo` port).
//! File work runs on the blocking pool so a slow disk never stalls the app.

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tauri::State;

use crate::courses;

/// The library roots (from `config.toml` via `courses_set_roots`) and the home folder.
pub struct CoursesState {
    home: PathBuf,
    roots: Mutex<Vec<PathBuf>>,
    configured: AtomicBool,
}

impl CoursesState {
    /// Starts with the default library location so it works before `config.toml` is read.
    pub fn new(home: PathBuf) -> Self {
        let roots = courses::default_roots(&home);
        Self {
            home,
            roots: Mutex::new(roots),
            configured: AtomicBool::new(false),
        }
    }

    pub(crate) fn roots(&self) -> Result<Vec<PathBuf>, String> {
        self.roots
            .lock()
            .map(|r| r.clone())
            .map_err(|e| e.to_string())
    }
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

/// Sets the library roots. An empty list means the default location. Roots must be absolute (or
/// start with `~`). They can be set once per run: asking again with the same roots (a reloaded
/// window) is fine; changing them needs an app restart, so the page cannot re-point the library.
#[tauri::command]
pub async fn courses_set_roots(
    state: State<'_, CoursesState>,
    roots: Vec<String>,
) -> Result<(), String> {
    let list = courses::validate_roots(&roots, &state.home)?;
    let mut slot = state.roots.lock().map_err(|e| e.to_string())?;
    if state.configured.load(Ordering::SeqCst) && *slot != list {
        return Err(
            "the library folders were already set for this run; restart the app to change them"
                .to_string(),
        );
    }
    *slot = list;
    state.configured.store(true, Ordering::SeqCst);
    Ok(())
}

#[tauri::command]
pub async fn courses_list_folders(state: State<'_, CoursesState>) -> Result<Vec<String>, String> {
    let roots = state.roots()?;
    blocking(move || Ok(courses::list_course_folders(&roots))).await
}

#[tauri::command]
pub async fn courses_list_dirs(
    state: State<'_, CoursesState>,
    course: String,
    dir: String,
) -> Result<Vec<String>, String> {
    let roots = state.roots()?;
    blocking(move || courses::list_dirs(&roots, &course, &dir)).await
}

#[tauri::command]
pub async fn courses_list_files(
    state: State<'_, CoursesState>,
    course: String,
    dir: String,
) -> Result<Vec<String>, String> {
    let roots = state.roots()?;
    blocking(move || courses::list_files(&roots, &course, &dir)).await
}

#[tauri::command]
pub async fn courses_read_text(
    state: State<'_, CoursesState>,
    course: String,
    path: String,
) -> Result<Option<String>, String> {
    let roots = state.roots()?;
    blocking(move || courses::read_text(&roots, &course, &path)).await
}
