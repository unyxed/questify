//! Test runner (host adapter for the core `TestRunner` port, docs/spec/test-runner.md, ADR 0006).
//! Fresh temp folder (learner files, then tests, then hidden tests on top), argument-list spawn
//! with no shell, whitelisted environment, timeout that kills the whole process tree, output
//! capped to its tail, folder removed afterwards. It returns the raw outcome; `core` parses the
//! JUnit XML. Mirrors `packages/cli/src/node-test-runner.ts`; both run one contract suite
//! (`packages/cli/src/test-runner.contract.ts`, mirrored in `tests.rs`).
//!
//! Honest limits: lesson code runs with the user's privileges; nothing here blocks network or
//! files outside the temp folder.

pub(crate) mod linux;
pub(crate) mod tree;use std::collections::BTreeMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::courses::safe_rel;

pub const OUTPUT_CAP_BYTES: usize = 64 * 1024;
pub const RESULTS_MAX_BYTES: u64 = 4 * 1024 * 1024;
pub const MAX_TIMEOUT_SECONDS: u64 = 120;
pub(crate) const SEED: &str = "0";
/// Where results are read from; a request may not write it (it would fake a report).
const RESULTS_FILE: &str = ".questify-results.xml";
/// How long to wait for the output readers after the process is gone, in case something that
/// escaped the kill (for example a daemon) still holds a pipe.
const READER_GRACE: Duration = Duration::from_secs(2);

/// Windows needs LOCALAPPDATA/APPDATA/PROGRAMDATA to find the user's Python install (without them `python` resolves wrongly).
/// The only variables a lesson process inherits (matched case-insensitively). Everything else,
/// API keys included, is dropped. Mirrors `ENV_WHITELIST` in `node-test-runner.ts`.
pub const ENV_WHITELIST: [&str; 16] = [
    "PATH",
    "PATHEXT",
    "SYSTEMROOT",
    "SYSTEMDRIVE",
    "WINDIR",
    "COMSPEC",
    "TEMP",
    "TMP",
    "TMPDIR",
    "HOME",
    "USERPROFILE",
    "LOCALAPPDATA",
    "APPDATA",
    "PROGRAMDATA",
    "LANG",
    "LC_ALL",
];

/// One run, as plain data (the core `RunRequest`).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunRequest {
    pub command: Vec<String>,
    /// The course folder the run belongs to (the host uses it to pick the user's distro).
    #[serde(default)]
    pub course: Option<String>,
    pub files: BTreeMap<String, String>,
    pub tests: BTreeMap<String, String>,
    pub hidden_tests: BTreeMap<String, String>,
    pub env: BTreeMap<String, String>,
    pub timeout_seconds: u64,
    pub target: String,
}

/// What came back (the core `RawRun`); `core` parses the JUnit text.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RawRun {
    pub exit_code: Option<i32>,
    pub timed_out: bool,
    pub junit_xml: Option<String>,
    pub stdout_tail: String,
    pub stderr_tail: String,
    pub duration_ms: u64,
    pub truncated: bool,
}

/// Mirrors `validateRunRequest` in core: adapters repeat the checks (defense in depth).
/// Target support is decided later, by the adapter that runs the request.
pub fn validate(request: &RunRequest) -> Result<(), String> {
    match request.target.as_str() {
        "host" | "linux" => {}
        other => return Err(format!("unknown execution target: {other}")),
    }
    if request.command.is_empty() || request.command.iter().any(String::is_empty) {
        return Err("the run command must be a non-empty argument list".into());
    }
    if request.timeout_seconds < 1 || request.timeout_seconds > MAX_TIMEOUT_SECONDS {
        return Err(format!(
            "timeout must be 1 to {MAX_TIMEOUT_SECONDS} seconds"
        ));
    }
    for group in [&request.files, &request.tests, &request.hidden_tests] {
        for path in group.keys() {
            if path.is_empty() || !safe_rel(path) || path.eq_ignore_ascii_case(RESULTS_FILE) {
                return Err(format!("unsafe file path in run request: {path}"));
            }
        }
    }
    Ok(())
}

pub(crate) fn write_all(dir: &Path, files: &BTreeMap<String, String>) -> Result<(), String> {
    for (rel, text) in files {
        let path = rel.split('/').fold(dir.to_path_buf(), |p, s| p.join(s));
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| format!("cannot write {rel}: {e}"))?;
        }
        fs::write(&path, text).map_err(|e| format!("cannot write {rel}: {e}"))?;
    }
    Ok(())
}

fn build_env(extra: &BTreeMap<String, String>, results: &str) -> Vec<(String, String)> {
    let mut env: Vec<(String, String)> = std::env::vars()
        .filter(|(k, _)| ENV_WHITELIST.contains(&k.to_ascii_uppercase().as_str()))
        .collect();
    env.extend(extra.iter().map(|(k, v)| (k.clone(), v.clone())));
    env.push(("QUESTIFY_RESULTS".into(), results.into()));
    env.push(("QUESTIFY_SEED".into(), SEED.into()));
    env
}

/// Reads a stream to the end on its own thread, keeping only the last `OUTPUT_CAP_BYTES`.
fn collect_tail(mut stream: impl Read + Send + 'static) -> thread::JoinHandle<(Vec<u8>, bool)> {
    thread::spawn(move || {
        let mut tail: Vec<u8> = Vec::new();
        let mut cut = false;
        let mut chunk = [0u8; 8192];
        while let Ok(n) = stream.read(&mut chunk) {
            if n == 0 {
                break;
            }
            tail.extend_from_slice(&chunk[..n]);
            if tail.len() > OUTPUT_CAP_BYTES * 2 {
                tail.drain(..tail.len() - OUTPUT_CAP_BYTES);
                cut = true;
            }
        }
        if tail.len() > OUTPUT_CAP_BYTES {
            tail.drain(..tail.len() - OUTPUT_CAP_BYTES);
            cut = true;
        }
        (tail, cut)
    })
}

fn read_results(file: &Path) -> Option<String> {
    let meta = fs::metadata(file).ok()?;
    if !meta.is_file() || meta.len() > RESULTS_MAX_BYTES {
        return None;
    }
    fs::read(file)
        .ok()
        .map(|b| String::from_utf8_lossy(&b).into_owned())
}

/// Deletes the run folder, retrying briefly (Windows can hold a file for a moment after a kill).
fn remove_dir(path: &Path) {
    for _ in 0..10 {
        if fs::remove_dir_all(path).is_ok() || !path.exists() {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
    tracing::warn!(dir = %path.display(), "could not delete the run folder");
}

/// Runs the request. A failing test is not an error; only an invalid request or a folder that
/// cannot be prepared is. A program that cannot start comes back as a run with no results, so the
/// report is `crashed` with the reason in the stderr tail.
pub fn run(request: &RunRequest) -> Result<RawRun, String> {
    run_cancellable(request, &AtomicBool::new(false))
}

/// The error text of a run that was cancelled (the adapter maps it to a typed error).
pub const CANCELLED: &str = "cancelled";

/// Like `run`, but stops early (killing the whole tree, deleting the folder) as soon as `cancel`
/// is set, and then returns `Err(CANCELLED)`. The `linux` target needs the distro resolved first
/// (`run_in_distro`); without it, the request is refused with the fix in the message.
pub fn run_cancellable(request: &RunRequest, cancel: &AtomicBool) -> Result<RawRun, String> {
    validate(request)?;
    match request.target.as_str() {
        "linux" if cfg!(windows) => Err(
            "no Linux distro was given for this run (Settings > Targets picks one)".into(),
        ),
        // On Linux the `linux` target is the host itself (ADR 0013 point 1).
        "linux" if cfg!(target_os = "linux") => host_run(request, cancel),
        "linux" => Err("the linux target is not supported on macOS (Settings > Health explains)"
            .into()),
        _ => host_run(request, cancel),
    }
}

/// The host adapter: a fresh OS temp folder, the command run directly.
fn host_run(request: &RunRequest, cancel: &AtomicBool) -> Result<RawRun, String> {
    let dir = tempfile::Builder::new()
        .prefix("questify-run-")
        .tempdir()
        .map_err(|e| format!("cannot create the run folder: {e}"))?;
    // The guard deletes the folder (with retries) even if the run panics.
    let guard = RunDir(dir.keep());
    run_in(&guard.0, request, cancel)
}

/// Runs a `linux` request in one specific distro (Windows host; ADR 0013 point 5).
pub fn run_in_distro(
    request: &RunRequest,
    cancel: &AtomicBool,
    distro: &str,
    info: &crate::wsl::DistroInfo,
) -> Result<RawRun, String> {
    validate(request)?;
    if request.target != "linux" {
        return Err(format!(
            "the distro was given for target \"{}\" (only \"linux\" runs in a distro)",
            request.target
        ));
    }
    linux::run(request, cancel, distro, info)
}

pub(crate) struct RunDir(PathBuf);

impl Drop for RunDir {
    fn drop(&mut self) {
        remove_dir(&self.0);
    }
}

/// What one waited child produced, shared by the host and linux adapters. A spawn failure is
/// carried as `spawn_error` (both adapters report it as a `crashed` run), not as an error.
pub(crate) struct Waited {
    spawn_error: Option<String>,
    status: Option<std::process::ExitStatus>,
    timed_out: bool,
    cancelled: bool,
    stdout: Vec<u8>,
    stdout_cut: bool,
    stderr: Vec<u8>,
    stderr_cut: bool,
    duration_ms: u64,
}

impl Waited {
    /// True when the run stopped because the cancel flag was set (the caller then reports
    /// `Err(CANCELLED)`).
    pub(crate) fn is_cancelled(&self) -> bool {
        self.cancelled
    }
}

/// Spawns the command, waits with the cancel flag and the deadline, kills the whole tree and
/// joins the output tails. A spawn failure is carried in `Waited.spawn_error`.
pub(crate) fn wait_tree(mut command: Command, cancel: &AtomicBool, timeout_seconds: u64) -> Waited {
    let started = Instant::now();
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(e) => {
            return Waited {
                spawn_error: Some(format!(
                    "could not start \"{}\": {e}",
                    command.get_program().to_string_lossy()
                )),
                status: None,
                timed_out: false,
                cancelled: false,
                stdout: Vec::new(),
                stdout_cut: false,
                stderr: Vec::new(),
                stderr_cut: false,
                duration_ms: 0,
            }
        }
    };
    let tree = tree::Tree::attach(&child);
    let stdout = child.stdout.take().map(collect_tail);
    let stderr = child.stderr.take().map(collect_tail);

    let deadline = started + Duration::from_secs(timeout_seconds);
    let mut timed_out = false;
    let mut cancelled = false;
    let status = loop {
        if cancel.load(Ordering::SeqCst) {
            cancelled = true;
            tree.kill();
            break child.wait().ok();
        }
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if Instant::now() >= deadline => {
                timed_out = true;
                tree.kill();
                break child.wait().ok();
            }
            Ok(None) => thread::sleep(Duration::from_millis(10)),
            Err(_) => break None,
        }
    };
    // Whatever the child left running (a grandchild still holding the pipes) goes now.
    tree.kill();
    // `Tree` owns the Windows job handle (closed on drop); on Unix it holds only a pgid.
    #[allow(clippy::drop_non_drop)]
    drop(tree);

    // Bounded wait: if something escaped the kill and still holds a pipe, return what we have.
    let join = |h: Option<thread::JoinHandle<(Vec<u8>, bool)>>| {
        let Some(handle) = h else {
            return Default::default();
        };
        let (tx, rx) = mpsc::channel();
        thread::spawn(move || {
            let _ = tx.send(handle.join().unwrap_or_default());
        });
        rx.recv_timeout(READER_GRACE).unwrap_or_default()
    };
    let (out, out_cut) = join(stdout);
    let (err, err_cut) = join(stderr);
    Waited {
        spawn_error: None,
        status,
        timed_out,
        cancelled,
        stdout: out,
        stdout_cut: out_cut,
        stderr: err,
        stderr_cut: err_cut,
        duration_ms: started.elapsed().as_millis() as u64,
    }
}

/// Assembles the report; the caller checks `cancelled` first (`Err(CANCELLED)`), and a spawn
/// failure becomes a `crashed` run with the reason in the stderr tail.
pub(crate) fn finish(results_file: &Path, waited: Waited) -> RawRun {
    if let Some(spawn_error) = waited.spawn_error {
        return RawRun {
            exit_code: None,
            timed_out: false,
            junit_xml: None,
            stdout_tail: String::new(),
            stderr_tail: spawn_error,
            duration_ms: 0,
            truncated: false,
        };
    }
    RawRun {
        exit_code: if waited.timed_out {
            None
        } else {
            waited.status.and_then(|s| s.code())
        },
        timed_out: waited.timed_out,
        junit_xml: read_results(results_file),
        stdout_tail: String::from_utf8_lossy(&waited.stdout).into_owned(),
        stderr_tail: String::from_utf8_lossy(&waited.stderr).into_owned(),
        duration_ms: waited.duration_ms,
        truncated: waited.stdout_cut || waited.stderr_cut,
    }
}

fn run_in(root: &Path, request: &RunRequest, cancel: &AtomicBool) -> Result<RawRun, String> {
    write_all(root, &request.files)?;
    write_all(root, &request.tests)?;
    write_all(root, &request.hidden_tests)?;

    let results_file = root.join(RESULTS_FILE);
    let results = results_file.to_string_lossy().into_owned();
    let mut words = request
        .command
        .iter()
        .map(|a| a.replace("{results}", &results));
    let program = words.next().ok_or("empty command")?;

    let mut command = Command::new(&program);
    command
        .args(words)
        .current_dir(root)
        .env_clear()
        .envs(build_env(&request.env, &results))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    tree::prepare(&mut command);

    let waited = wait_tree(command, cancel, request.timeout_seconds);
    if waited.is_cancelled() {
        return Err(CANCELLED.to_string());
    }
    Ok(finish(&results_file, waited))
}

#[cfg(test)]
mod tests;
