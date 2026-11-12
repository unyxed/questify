//! questify host: thin typed Tauri commands that implement `core` ports.
//! No business rules live here (docs/architecture.md, ADR 0011).

pub mod commands;
pub mod media;
pub mod runner;
pub mod store;
pub mod userspace;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let base = app.path().config_dir()?.join("questify-app");
            app.manage(commands::userspace::UserSpaceState::new(base));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::userspace::userspace_dir,
            commands::userspace::userspace_ensure_defaults,
            commands::userspace::userspace_read,
            commands::userspace::userspace_write,
            commands::userspace::userspace_watch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running questify");
}
