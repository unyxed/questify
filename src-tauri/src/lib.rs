//! questify host: thin typed Tauri commands that implement `core` ports.
//! No business rules live here (docs/architecture.md, ADR 0011).

pub mod commands;
pub mod media;
pub mod runner;
pub mod store;

pub fn run() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running questify");
}
