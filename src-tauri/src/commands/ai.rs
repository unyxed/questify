//! Thin typed commands over `crate::ai` (the host side of the core `AIProvider` port).

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use tauri::State;

use crate::ai::{self, HostAiRequest, HostAiResponse, HostProviderStatus};

#[derive(Default)]
pub struct AiRegistry(Mutex<HashMap<String, Arc<AtomicBool>>>);

impl AiRegistry {
    fn begin(&self, id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut map = self.0.lock().map_err(|e| e.to_string())?;
        let flag = Arc::new(AtomicBool::new(false));
        map.insert(id.to_string(), Arc::clone(&flag));
        Ok(flag)
    }

    fn end(&self, id: &str) {
        if let Ok(mut map) = self.0.lock() {
            map.remove(id);
        }
    }

    fn cancel(&self, id: &str) -> Result<(), String> {
        let map = self.0.lock().map_err(|e| e.to_string())?;
        if let Some(flag) = map.get(id) {
            flag.store(true, Ordering::SeqCst);
        }
        Ok(())
    }
}

#[tauri::command]
pub async fn ai_complete(
    registry: State<'_, AiRegistry>,
    request: HostAiRequest,
    req_id: Option<String>,
) -> Result<HostAiResponse, String> {
    let id = req_id.unwrap_or_else(|| format!("ai-{}", fastrand_id()));
    let flag = registry.begin(&id)?;

    let outcome = tauri::async_runtime::spawn_blocking(move || ai::complete(&request, &flag))
        .await
        .map_err(|e| e.to_string())
        .and_then(|r| r);

    registry.end(&id);
    outcome
}

#[tauri::command]
pub async fn ai_check(provider: String) -> Result<HostProviderStatus, String> {
    tauri::async_runtime::spawn_blocking(move || ai::check(&provider))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn ai_cancel(registry: State<'_, AiRegistry>, req_id: String) -> Result<(), String> {
    registry.cancel(&req_id)
}

fn fastrand_id() -> u64 {
    use std::time::SystemTime;
    SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0)
}
