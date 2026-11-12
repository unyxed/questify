//! Where questify keeps its files (docs/architecture.md, "Where things live on disk").

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AppPaths {
    /// `<OS config dir>/questify`: config.toml.
    pub config_dir: PathBuf,
    /// `<OS config dir>/questify-app`: the owner's editable settings, themes and layouts.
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

#[cfg(test)]
mod tests {
    use super::*;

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
