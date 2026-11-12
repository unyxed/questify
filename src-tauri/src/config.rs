//! config.toml storage. The host only moves text; parsing and validation live in `core`.

use std::fs;
use std::io::ErrorKind;
use std::path::Path;

use crate::fsutil::write_atomic;

pub const FILE_NAME: &str = "config.toml";

/// Writes the shipped default if config.toml does not exist. Never overwrites the owner's file.
pub fn ensure_default(config_dir: &Path, content: &str) -> Result<(), String> {
    let path = config_dir.join(FILE_NAME);
    if !path.exists() {
        write_atomic(&path, content)?;
    }
    Ok(())
}

/// The file text, or `None` when it does not exist.
pub fn read(config_dir: &Path) -> Result<Option<String>, String> {
    match fs::read_to_string(config_dir.join(FILE_NAME)) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_the_default_once_and_never_overwrites_an_edit() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(read(dir.path()).unwrap(), None);

        ensure_default(dir.path(), "# default\n").unwrap();
        assert_eq!(read(dir.path()).unwrap().as_deref(), Some("# default\n"));

        fs::write(dir.path().join(FILE_NAME), "edited by the owner").unwrap();
        ensure_default(dir.path(), "# default\n").unwrap();
        assert_eq!(
            read(dir.path()).unwrap().as_deref(),
            Some("edited by the owner")
        );
    }

    #[test]
    fn creates_the_folder_if_it_is_missing() {
        let root = tempfile::tempdir().unwrap();
        let nested = root.path().join("not").join("yet");
        ensure_default(&nested, "x").unwrap();
        assert!(nested.join(FILE_NAME).is_file());
    }
}
