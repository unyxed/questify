//! questify host: thin typed Tauri commands that implement `core` ports.
//! No business rules live here (docs/architecture.md, ADR 0011).

pub mod ai;
pub mod commands;
pub mod config;
pub mod courses;
pub mod fsutil;
pub mod logging;
pub mod media;
pub mod opener;
pub mod paths;
pub mod runner;
pub mod store;
pub mod userspace;
pub mod workspace;
pub mod wsl;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let resolver = app.path();
            // Debug builds only: end-to-end runs keep every root in one throwaway folder.
            let (paths, home) = match paths::e2e_roots(
                std::env::var_os(paths::E2E_HOME_VAR),
                cfg!(debug_assertions),
            ) {
                Some(roots) => (
                    paths::AppPaths::new(&roots.config_base, &roots.data_base, roots.log_dir),
                    roots.home,
                ),
                None => (
                    paths::AppPaths::new(
                        &resolver.config_dir()?,
                        &resolver.local_data_dir()?,
                        resolver.app_log_dir()?,
                    ),
                    resolver.home_dir()?,
                ),
            };
            paths.ensure_all()?;

            // A log we cannot open must not stop the app from starting.
            let level = match logging::init(&paths.log_dir, cfg!(debug_assertions)) {
                Ok(handle) => Some(handle),
                Err(reason) => {
                    eprintln!("questify: logging disabled: {reason}");
                    None
                }
            };
            tracing::info!(
                version = env!("CARGO_PKG_VERSION"),
                os = std::env::consts::OS,
                arch = std::env::consts::ARCH,
                config = %paths.config_dir.display(),
                user_space = %paths.user_space_dir.display(),
                data = %paths.data_dir.display(),
                logs = %paths.log_dir.display(),
                "questify started"
            );

            app.manage(commands::app::LogState(level));
            app.manage(commands::courses::CoursesState::new(home.clone()));
            app.manage(commands::workspace::WorkspaceState::new(home));
            app.manage(std::sync::Arc::new(commands::targets::TargetsState::default()));
            app.manage(commands::userspace::UserSpaceState::new(
                paths.user_space_dir.clone(),
            ));
            let events = store::EventStore::open(&paths.data_dir.join("events.sqlite3"))
                .map(std::sync::Arc::new);
            if let Err(reason) = &events {
                tracing::error!(%reason, "event log unavailable");
            }
            app.manage(commands::store::StoreState(events));
            app.manage(commands::runner::RunRegistry::default());
            app.manage(commands::ai::AiRegistry::default());
            app.manage(paths);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::ai::ai_complete,
            commands::ai::ai_check,
            commands::ai::ai_cancel,
            commands::app::app_paths,
            commands::app::config_ensure_default,
            commands::app::config_read,
            commands::app::config_write,
            commands::app::log_write,
            commands::app::log_read_recent,
            commands::app::log_set_level,
            commands::app::open_folder,
            commands::courses::courses_set_roots,
            commands::courses::courses_list_folders,
            commands::courses::courses_list_dirs,
            commands::courses::courses_list_files,
            commands::courses::courses_read_text,
            commands::runner::runner_run,
            commands::runner::runner_cancel,
            commands::store::store_append,
            commands::store::store_read,
            commands::targets::targets_list,
            commands::targets::targets_acquire,
            commands::targets::targets_release,
            commands::targets::targets_check,
            commands::workspace::workspace_ensure,
            commands::workspace::workspace_read,
            commands::workspace::workspace_write,
            commands::workspace::workspace_watch,
            commands::workspace::workspace_unwatch,
            commands::workspace::workspace_open_in_zed,
            commands::userspace::userspace_dir,
            commands::userspace::userspace_ensure_defaults,
            commands::userspace::userspace_read,
            commands::userspace::userspace_write,
            commands::userspace::userspace_read_asset,
            commands::userspace::userspace_watch,
        ])
        .run(tauri::generate_context!())
        .expect("error while running questify");
}
