//! Thin typed commands over `crate::store` (the host side of the core `EventStore` port).
//! SQLite work runs on the blocking pool so a slow disk never stalls the app.

use std::sync::Arc;

use tauri::State;

use crate::store::{EventStore, NewEvent, StoredEvent};

/// The open event log, or why it could not be opened. The app still starts without it; every
/// command then answers with that reason, which the UI shows as a friendly message.
pub struct StoreState(pub Result<Arc<EventStore>, String>);

impl StoreState {
    fn get(&self) -> Result<Arc<EventStore>, String> {
        self.0.clone()
    }
}

async fn blocking<T: Send + 'static>(
    work: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(work)
        .await
        .map_err(|e| e.to_string())?
}

/// Appends one event; returns it with its id.
#[tauri::command]
pub async fn store_append(
    state: State<'_, StoreState>,
    event: NewEvent,
) -> Result<StoredEvent, String> {
    let store = state.get()?;
    blocking(move || store.append(&event)).await
}

/// Every event with an id greater than `after_id` (0 for all), oldest first.
#[tauri::command]
pub async fn store_read(
    state: State<'_, StoreState>,
    after_id: i64,
) -> Result<Vec<StoredEvent>, String> {
    let store = state.get()?;
    blocking(move || store.read(after_id)).await
}
