//! Where questify keeps its files (docs/architecture.md, "Where things live on disk").

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AppPaths {
    /// `<OS config dir>/questify`: config.toml.
    pub config_dir: PathBuf,
    /// `<OS config dir>/questify-app`: the user's editable settings, themes and layouts.
    pub user_space_dir: PathBuf,
    /// `<OS local data dir>/questify`: event log and media cache (later milestones).
    pub data_dir: PathBuf,
    /// The OS log folder for this app.
    pub log_dir: PathBuf,
}

impl AppPaths {
    pub fn new(config_base: &Path, data_base: &Path, log_dir: PathBuf) -> Self {
        Self {
            config_dir: config_base.join("questify"),
            user_space_dir: config_base.join("questify-app"),
            data_dir: data_base.join("questify"),
            log_dir,
        }
    }

    /// Creates every folder (first run). Safe to call on every start.
    pub fn ensure_all(&self) -> Result<(), String> {
        for dir in [
            &self.config_dir,
            &self.user_space_dir,
            &self.data_dir,
            &self.log_dir,
        ] {
            fs::create_dir_all(dir).map_err(|e| format!("cannot create {}: {e}", dir.display()))?;
        }
        Ok(())
    }
}

/// Name of the variable that moves every root under one folder (end-to-end tests only).
pub const E2E_HOME_VAR: &str = "QUESTIFY_E2E_HOME";

/// Every root the app uses, moved under one isolated folder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct E2eRoots {
    pub config_base: PathBuf,
    pub data_base: PathBuf,
    pub log_dir: PathBuf,
    pub home: PathBuf,
}

/// The isolated roots for an end-to-end run: `<root>/{config,data,logs,home}`. Honored only when
/// `debug` is true (debug builds), so a release build can never be re-pointed by the environment.
/// A relative or empty value is ignored.
pub fn e2e_roots(value: Option<OsString>, debug: bool) -> Option<E2eRoots> {
    if !debug {
        return None;
    }
    let root = PathBuf::from(value?);
    if root.as_os_str().is_empty() || !root.is_absolute() {
        return None;
    }
    Some(E2eRoots {
        config_base: root.join("config"),
        data_base: root.join("data"),
        log_dir: root.join("logs"),
        home: root.join("home"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn e2e_override_moves_every_root_under_the_given_folder() {
        let root = std::env::temp_dir().join("questify-e2e-root");
        let roots = e2e_roots(Some(root.clone().into_os_string()), true).unwrap();
        assert_eq!(roots.config_base, root.join("config"));
        assert_eq!(roots.data_base, root.join("data"));
        assert_eq!(roots.log_dir, root.join("logs"));
        assert_eq!(roots.home, root.join("home"));
    }

    #[test]
    fn e2e_override_is_ignored_without_debug_assertions_and_for_bad_values() {
        let root = std::env::temp_dir()
            .join("questify-e2e-root")
            .into_os_string();
        assert_eq!(e2e_roots(Some(root), false), None);
        assert_eq!(e2e_roots(None, true), None);
        assert_eq!(e2e_roots(Some(OsString::new()), true), None);
        assert_eq!(e2e_roots(Some("relative/dir".into()), true), None);
    }

    #[test]
    fn this_build_only_honors_the_override_when_it_is_a_debug_build() {
        let root = std::env::temp_dir()
            .join("questify-e2e-root")
            .into_os_string();
        assert_eq!(
            e2e_roots(Some(root), cfg!(debug_assertions)).is_some(),
            cfg!(debug_assertions)
        );
    }

    #[test]
    fn lays_folders_out_as_documented() {
        let p = AppPaths::new(Path::new("cfg"), Path::new("data"), PathBuf::from("logs"));
        assert_eq!(p.config_dir, Path::new("cfg").join("questify"));
        assert_eq!(p.user_space_dir, Path::new("cfg").join("questify-app"));
        assert_eq!(p.data_dir, Path::new("data").join("questify"));
        assert_eq!(p.log_dir, PathBuf::from("logs"));
    }

    #[test]
    fn first_run_creates_every_folder_and_a_second_run_is_harmless() {
        let root = tempfile::tempdir().unwrap();
        let p = AppPaths::new(
            &root.path().join("config"),
            &root.path().join("data"),
            root.path().join("logs").join("deep"),
        );
        p.ensure_all().unwrap();
        for dir in [&p.config_dir, &p.user_space_dir, &p.data_dir, &p.log_dir] {
            assert!(dir.is_dir(), "{} should exist", dir.display());
        }
        p.ensure_all().unwrap();
    }
}
