//! Thin typed commands over `crate::runner` (the host side of the core `TestRunner` port).
//! A run happens on the blocking pool so a slow test never stalls the app, and can be cancelled
//! by its id (the quest screen Cancel button).

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use tauri::State;

use crate::runner::{self, RawRun, RunRequest};

/// Cancel flags of the runs in flight, by run id.
#[derive(Default)]
pub struct RunRegistry(Mutex<HashMap<String, Arc<AtomicBool>>>);

#[tauri::command]
pub async fn runner_run(
    registry: State<'_, RunRegistry>,
    request: RunRequest,
    run_id: String,
) -> Result<RawRun, String> {
    let flag = Arc::new(AtomicBool::new(false));
    registry
        .0
        .lock()
        .map_err(|e| e.to_string())?
        .insert(run_id.clone(), Arc::clone(&flag));
    let outcome =
        tauri::async_runtime::spawn_blocking(move || runner::run_cancellable(&request, &flag))
            .await
            .map_err(|e| e.to_string())
            .and_then(|r| r);
    if let Ok(mut runs) = registry.0.lock() {
        runs.remove(&run_id);
    }
    outcome
}

/// Cancels a run in flight (a no-op if it already finished). The run then fails with `cancelled`.
#[tauri::command]
pub async fn runner_cancel(registry: State<'_, RunRegistry>, run_id: String) -> Result<(), String> {
    if let Some(flag) = registry.0.lock().map_err(|e| e.to_string())?.get(&run_id) {
        flag.store(true, Ordering::SeqCst);
    }
    Ok(())
}
