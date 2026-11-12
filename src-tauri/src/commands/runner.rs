//! Thin typed command over `crate::runner` (the host side of the core `TestRunner` port).
//! The run happens on the blocking pool so a slow test never stalls the app. Cancelling a run
//! arrives with the quest screen (M2.4), its first consumer.

use crate::runner::{self, RawRun, RunRequest};

#[tauri::command]
pub async fn runner_run(request: RunRequest) -> Result<RawRun, String> {
    tauri::async_runtime::spawn_blocking(move || runner::run(&request))
        .await
        .map_err(|e| e.to_string())?
}
