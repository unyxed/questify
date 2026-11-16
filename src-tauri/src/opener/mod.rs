//! Opening things in other programs (host adapter for the core `Opener` port). Today: Zed, for a
//! lesson workspace folder. The program is started with an argument list (no shell) and left
//! running; on Windows no console window appears.

use std::path::Path;
use std::process::{Command, Stdio};

/// Starts `program <dir>` and returns without waiting for it. A missing program gives a message
/// the user can act on instead of a raw OS error.
pub fn open_with(program: &str, dir: &Path) -> Result<(), String> {
    let mut command = Command::new(program);
    command
        .arg(dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    match command.spawn() {
        Ok(mut child) => {
            // Reap it in the background so a short-lived launcher never becomes a zombie.
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            Ok(())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err(format!(
            "{program} was not found. Install it and make sure `{program}` is on your PATH."
        )),
        Err(e) => Err(format!("could not start {program}: {e}")),
    }
}

/// Opens a folder in Zed (`zed <folder>`).
pub fn open_in_zed(dir: &Path) -> Result<(), String> {
    open_with("zed", dir)
}

/// Opens a folder that lives inside a WSL distro in Zed: `zed --wsl <user>@<distro> <linux-path>`
/// (Zed's remote WSL mode, ADR 0013 point 5). `dir` must be the in-distro absolute path, not the
/// UNC one, so Zed opens it through its own WSL connection.
pub fn open_in_zed_wsl(distro: &str, user: &str, dir_linux: &str) -> Result<(), String> {
    let mut command = Command::new("zed");
    command
        .args(["--wsl", &format!("{user}@{distro}"), dir_linux])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    match command.spawn() {
        Ok(mut child) => {
            // Reap it in the background so a short-lived launcher never becomes a zombie.
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            Ok(())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err(
            "zed was not found. Install it and make sure `zed` is on your PATH.".to_string(),
        ),
        Err(e) => Err(format!("could not start zed: {e}")),
    }
}

/// Opens a directory in the host's native file explorer (explorer / open / xdg-open).
pub fn open_folder(dir: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        open_with("explorer", dir)
    }
    #[cfg(target_os = "macos")]
    {
        open_with("open", dir)
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        open_with("xdg-open", dir)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_program_gives_a_friendly_message() {
        let err = open_with("questify-no-such-program-xyz", Path::new(".")).unwrap_err();
        assert!(err.contains("was not found"), "{err}");
        assert!(err.contains("PATH"), "{err}");
    }

    #[test]
    fn an_existing_program_is_started_without_waiting_for_it() {
        // `node <folder>` exits with an error right away; we only prove a start without a wait.
        assert!(open_with("node", Path::new(".")).is_ok());
    }
}
