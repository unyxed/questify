//! The `linux` execution target on Windows: driving WSL from the host (ADR 0013, roadmap M2.5).
//!
//! Rules, from the ADR and the M0.2 spike (`docs/spec/video-playback.md`):
//!
//! - every child is `wsl.exe -d <distro> --exec ...`, created without a console window;
//! - distro commands run through the account's login shell in one argument-safe form,
//!   `<shell> -lc 'exec "$@"' _ prog arg...` — nothing is ever interpolated into a command string;
//! - the workspace and the run directories live in the distro's home (never `/mnt/c`, never
//!   `/tmp`); the host reaches them through `\\wsl.localhost\<distro>\...`;
//! - `wsl.exe` prints its own messages in UTF-16 by default; we ask for UTF-8 (`WSL_UTF8=1`) and
//!   still decode UTF-16 when the bytes look like it, so old WSL builds keep working;
//! - one keep-alive child per distro while a Linux lesson is open, so a cold start (~3 s) is paid
//!   once; the child is killed when the last lesson closes or the app exits.
//!
//! Everything here is host-side; `core` only ever sees the `linux` target name.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use crate::runner::tree;

/// How long a `wsl.exe` call may take before we kill it (a cold start is ~3 s; give it slack).
pub const CALL_TIMEOUT: Duration = Duration::from_secs(20);

/// The Windows-side program that drives WSL.
pub const RUNNER: &str = "wsl.exe";

/// In-distro absolute paths of the wrapper tools; `--exec` starts with a minimal PATH (the spike
/// measured it: `/usr/bin` is found, `/usr/lib/wsl/lib` is not), so the wrappers never depend on it.
pub const TIMEOUT_BIN: &str = "/usr/bin/timeout";
pub const ENV_BIN: &str = "/usr/bin/env";
/// The fallback login shell when `getent passwd` is unusable (ADR 0013 point 6).
pub const FALLBACK_SHELL: &str = "/bin/sh";

/// Sets the options every `wsl.exe` child needs: no console window, UTF-8 own output, and an
/// empty `WSLENV` so no Windows variable crosses into the distro. (The child's environment is
/// built inside the distro — login shell plus the whitelist of the run — so the host environment
/// never reaches a lesson. `wsl.exe` itself needs its environment to talk to the WSL service;
/// clearing it fails with `Wsl/Service/RPC_S_SYSTEM_HANDLE_TYPE_MISMATCH`.)
pub fn prepare(command: &mut Command) {
    tree::prepare(command);
    command.env("WSL_UTF8", "1");
    command.env("WSLENV", "");
}

/// Decodes `wsl.exe` output: strict UTF-8 when it is (we asked for `WSL_UTF8=1`), otherwise
/// UTF-16LE, the default encoding of `wsl.exe` messages. UTF-16 text of ASCII messages is also
/// valid UTF-8 (NUL is a UTF-8 character), so the shape is decided first: a UTF-16 byte-order
/// mark, or NUL bytes in every second position of ASCII-range text.
pub fn decode_output(bytes: &[u8]) -> String {
    let utf16 = bytes.len() >= 2
        && bytes.len().is_multiple_of(2)
        && (bytes.starts_with(&[0xFF, 0xFE])
            || bytes
                .as_chunks::<2>()
                .0
                .iter()
                .any(|pair| pair[1] == 0 && (0x20..0x7F).contains(&pair[0])));
    if !utf16 {
        return String::from_utf8_lossy(bytes).into_owned();
    }
    let units: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|c| u16::from_le_bytes(*c))
        .collect();
    String::from_utf16_lossy(&units)
}

/// The distro names `wsl.exe -l -q` printed, one per line, in print order.
pub fn parse_distros(text: &str) -> Vec<String> {
    text.lines()
        .map(|line| {
            line.trim_matches(|c: char| c.is_whitespace() || c.is_control() || c == '\u{0}')
        })
        .filter(|line| !line.is_empty())
        .map(str::to_string)
        .collect()
}

/// Runs `wsl.exe` with the given arguments to completion, with no window, a deadline and a
/// tree kill, and returns its decoded output. A missing `wsl.exe` (WSL not installed) and a hung
/// call are errors that name the reason.
pub fn call<S: AsRef<str>>(args: &[S], deadline: Duration) -> Result<Output, String> {
    let mut command = Command::new(RUNNER);
    command
        .args(args.iter().map(|a| a.as_ref()))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    prepare(&mut command);
    let started = Instant::now();
    let mut child = command.spawn().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            format!(
                "{RUNNER} was not found: Windows Subsystem for Linux is not installed. \
Install it with `wsl --install` (Settings > Health has the details)."
            )
        } else {
            format!("could not start {RUNNER}: {e}")
        }
    })?;
    let attached = tree::Tree::attach(&child);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if started.elapsed() >= deadline => break None,
            Ok(None) => thread::sleep(Duration::from_millis(10)),
            Err(e) => {
                attached.kill();
                return Err(format!("{RUNNER} could not run: {e}"));
            }
        }
    };
    attached.kill();
    let Some(status) = status else {
        return Err(format!("{RUNNER} did not answer within {} s", deadline.as_secs()));
    };
    // The pipes are closed by the kill above; a brief read is all that can block here.
    let out = child
        .stdout
        .take()
        .map(read_to_end)
        .unwrap_or_default();
    let err = child.stderr.take().map(read_to_end).unwrap_or_default();
    Ok(Output {
        status,
        stdout: out,
        stderr: err,
    })
}

fn read_to_end(mut stream: impl std::io::Read) -> Vec<u8> {
    let mut buf = Vec::new();
    let _ = std::io::Read::read_to_end(&mut stream, &mut buf);
    buf
}

/// The installed distros, in `wsl.exe -l -q` order. A nonzero exit (no distros installed, or a
/// message from WSL) is an error carrying WSL's own message so the UI can show it.
pub fn list_distros() -> Result<Vec<String>, String> {
    let out = call(&["-l", "-q"], CALL_TIMEOUT)?;
    if !out.status.success() {
        let detail = decode_output(&out.stderr);
        let detail = detail.trim();
        return Err(if detail.is_empty() {
            format!("{RUNNER} -l -q failed")
        } else {
            detail.to_string()
        });
    }
    Ok(parse_distros(&decode_output(&out.stdout)))
}

/// What the host needs to know about a distro to run and open things in it (ADR 0013 point 5-6).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DistroInfo {
    /// The distro's default user (from `whoami`).
    pub user: String,
    /// The user's login shell (from `getent passwd`), or `/bin/sh`.
    pub shell: String,
    /// The user's home folder inside the distro (from `getent passwd`).
    pub home: String,
}

/// Resolves the distro's user, login shell and home. Two calls, both argument-safe; `getent`
/// missing (busybox distros) falls back to `/bin/sh` and to discovering the home with `sh -c`.
pub fn resolve_info(distro: &str) -> Result<DistroInfo, String> {
    let out = call(&["-d", distro, "--exec", "whoami"], CALL_TIMEOUT)?;
    if !out.status.success() {
        return Err(format!(
            "the distro \"{distro}\" did not answer: {}",
            first_line(&decode_output(&out.stderr))
        ));
    }
    let user = decode_output(&out.stdout);
    let user = user.trim().to_string();
    if user.is_empty() {
        return Err(format!("the distro \"{distro}\" did not report its user"));
    }

    let passwd = call(&["-d", distro, "--exec", "getent", "passwd", &user], CALL_TIMEOUT)?;
    if passwd.status.success() {
        let text = decode_output(&passwd.stdout);
        let entry = text.lines().find(|l| !l.trim().is_empty());
        let fields: Vec<&str> = entry.unwrap_or("").split(':').collect();
        if fields.len() >= 6 {
            let home = fields[5].trim().to_string();
            let shell = fields
                .get(6)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| FALLBACK_SHELL.to_string());
            if home.starts_with('/') {
                return Ok(DistroInfo { user, shell, home });
            }
        }
    }
    // No `getent` (or an unusable entry): the POSIX fallback.
    let out = call(
        &["-d", distro, "--exec", FALLBACK_SHELL, "-c", "cd && pwd"],
        CALL_TIMEOUT,
    )?;
    if !out.status.success() {
        return Err(format!(
            "the distro \"{distro}\" has no usable login shell: {}",
            first_line(&decode_output(&out.stderr))
        ));
    }
    let home = decode_output(&out.stdout).trim().to_string();
    if !home.starts_with('/') {
        return Err(format!("the distro \"{distro}\" did not report its home folder"));
    }
    Ok(DistroInfo {
        user,
        shell: FALLBACK_SHELL.to_string(),
        home,
    })
}

fn first_line(text: &str) -> &str {
    text.lines().map(str::trim).find(|l| !l.is_empty()).unwrap_or("")
}

/// `\\wsl.localhost\<distro>` — the root every file of that distro is reached through.
pub fn unc_root(distro: &str) -> PathBuf {
    let mut root = PathBuf::from(r"\\wsl.localhost");
    root.push(distro);
    root
}

/// The UNC path of a Linux absolute path inside the distro. Parts are pushed, never concatenated,
/// so no separator handling can go wrong.
pub fn to_unc(distro: &str, linux_path: &str) -> PathBuf {
    let mut path = unc_root(distro);
    for part in linux_path.split('/') {
        if !part.is_empty() {
            path.push(part);
        }
    }
    path
}

/// The Linux absolute path for a UNC path under `\\wsl.localhost\<distro>` (the inverse of `to_unc`).
pub fn to_linux(distro: &str, unc: &Path) -> Result<String, String> {
    let root = unc_root(distro);
    let rel = unc
        .strip_prefix(&root)
        .map_err(|_| format!("not under {}: {root:?}", unc.display()))?;
    let mut out = String::new();
    for component in rel.components() {
        out.push('/');
        out.push_str(&component.as_os_str().to_string_lossy());
    }
    if out.is_empty() {
        out.push('/');
    }
    Ok(out)
}

/// Builds the `wsl.exe` argv for one run through the distro's login shell (ADR 0013 point 6):
/// `wsl.exe -d <distro> --cd <dir> --exec timeout -k <grace> <n> <shell> -lc 'exec "$@"' _
/// /usr/bin/env K=V... prog args...`. The env assignments and the program are separate arguments,
/// so a value with spaces, `$` or `;` arrives verbatim; PATH comes from the login shell.
pub fn exec_argv(
    distro: &str,
    info: &DistroInfo,
    cd_linux: &str,
    timeout_seconds: u64,
    env: &[(String, String)],
    program: &str,
    args: &[String],
) -> Vec<String> {
    let mut argv = vec![
        "-d".to_string(),
        distro.to_string(),
        "--cd".to_string(),
        cd_linux.to_string(),
        "--exec".to_string(),
        TIMEOUT_BIN.to_string(),
        "-k".to_string(),
        "2".to_string(),
        timeout_seconds.to_string(),
        info.shell.clone(),
        "-lc".to_string(),
        "exec \"$@\"".to_string(),
        "_".to_string(),
        ENV_BIN.to_string(),
    ];
    for (key, value) in env {
        argv.push(format!("{key}={value}"));
    }
    argv.push(program.to_string());
    argv.extend(args.iter().cloned());
    argv
}

/// Remembers one [`DistroInfo`] per distro for the life of the app. A distro recreated with a new
/// user mid-session is rare; `forget` (used by the health check) re-resolves.
#[derive(Default)]
pub struct InfoCache {
    entries: Mutex<HashMap<String, DistroInfo>>,
}

impl InfoCache {
    pub fn get(&self, distro: &str) -> Result<DistroInfo, String> {
        let mut entries = self.entries.lock().map_err(|e| e.to_string())?;
        if let Some(info) = entries.get(distro) {
            return Ok(info.clone());
        }
        let info = resolve_info(distro)?;
        entries.insert(distro.to_string(), info.clone());
        Ok(info)
    }

    pub fn forget(&self, distro: &str) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.remove(distro);
        }
    }
}

/// Keeps one distro alive (one child) while Linux lessons are open (ADR 0013 point 5).
///
/// The child is `wsl.exe --exec sleep 86400` in its own job object: when questify exits (even on a
/// crash), the handle closes and `wsl.exe` dies, so the distro idles out on its own schedule
/// instead of being kept up by an orphaned `sleep`.
#[derive(Default)]
pub struct Keeper {
    slots: Mutex<HashMap<String, Slot>>,
}

/// One hold on a running distro: the refcount and the keep-alive child.
#[derive(Default)]
struct Slot {
    refs: u32,
    child: Option<std::process::Child>,
    /// Owns the job handle while the child lives; killed on drop.
    _tree: Option<tree::Tree>,
}

impl Keeper {
    /// Makes sure the distro is running and stays running: refcount 0 → 1 spawns the keep-alive
    /// child and waits for the distro to answer (a cold start is ~3 s), any other count is free.
    pub fn acquire(&self, distro: &str) -> Result<(), String> {
        let mut slots = self.slots.lock().map_err(|e| e.to_string())?;
        let slot = slots.entry(distro.to_string()).or_default();
        slot.refs += 1;
        if slot.refs > 1 {
            return Ok(());
        }
        match spawn_keep_alive(distro) {
            Ok((child, attached)) => {
                slot.child = Some(child);
                slot._tree = Some(attached);
                Ok(())
            }
            Err(e) => {
                // The distro may still be reachable another way; do not count a dead keep-alive.
                slot.refs -= 1;
                if slot.refs == 0 {
                    slots.remove(distro);
                }
                Err(e)
            }
        }
    }

    /// One lesson stopped using the distro. At zero the keep-alive child is killed, so WSL can
    /// idle the distro out; a keep-alive that never existed (a failed acquire) is ignored.
    pub fn release(&self, distro: &str) {
        let mut slots = match self.slots.lock() {
            Ok(slots) => slots,
            Err(_) => return,
        };
        if let Some(slot) = slots.get_mut(distro) {
            slot.refs = slot.refs.saturating_sub(1);
            if slot.refs == 0 {
                if let Some(mut child) = slot.child.take() {
                    let _ = child.kill();
                    let _ = child.wait();
                }
                slot._tree = None;
                slots.remove(distro);
            }
        }
    }

    /// True while at least one lesson holds the distro (tests and diagnostics).
    pub fn is_held(&self, distro: &str) -> bool {
        self.slots
            .lock()
            .map(|slots| slots.contains_key(distro))
            .unwrap_or(false)
    }
}

fn spawn_keep_alive(distro: &str) -> Result<(std::process::Child, tree::Tree), String> {
    let mut command = Command::new(RUNNER);
    command
        .args(["-d", distro, "--exec", "/bin/sleep", "86400"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    prepare(&mut command);
    let mut child = command
        .spawn()
        .map_err(|e| format!("could not start the distro \"{distro}\": {e}"))?;
    let attached = tree::Tree::attach(&child);
    // Wait until the distro answers, so the first real call never races the cold start.
    let probe = call(&["-d", distro, "--exec", "/bin/true"], CALL_TIMEOUT);
    match probe {
        Ok(out) if out.status.success() => Ok((child, attached)),
        Ok(out) => {
            let _ = child.kill();
            let _ = child.wait();
            Err(format!(
                "the distro \"{distro}\" did not start: {}",
                first_line(&decode_output(&out.stderr))
            ))
        }
        Err(e) => {
            let _ = child.kill();
            let _ = child.wait();
            Err(e)
        }
    }
}

#[cfg(test)]
mod tests;
