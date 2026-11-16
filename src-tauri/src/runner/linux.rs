//! The `linux` adapter: runs a request inside one WSL distro (ADR 0013 point 5, roadmap M2.5).
//!
//! The run folder lives in the distro's home (`~/questify/tmp/run-*`), reached from the host
//! through `\\wsl.localhost`; the host writes the learner files and reads the results over that
//! share. The command is `wsl.exe -d <distro> --cd <dir> --exec` through the distro's login
//! shell in the approved argument-safe form (`wsl::exec_argv`), wrapped in Linux `timeout -k`;
//! the host-side deadline and the job-object kill of `wsl.exe` are the backstop (the spike
//! verified killing `wsl.exe` leaves no Linux orphan). The environment is rebuilt inside the
//! distro: the login shell provides PATH and friends, and only the preset's variables plus
//! `QUESTIFY_RESULTS`/`QUESTIFY_SEED` are passed, as `env(1)` assignments — the Windows host
//! environment never crosses (WSLENV is emptied by `wsl::prepare`).

use std::fs;
use std::process::{Command, Stdio};

use super::{finish, wait_tree, write_all, RawRun, RunDir, RunRequest, RESULTS_FILE, SEED};
use crate::wsl;

/// Runs the request in the distro. The folder and report rules are the host adapter's (`run_in`
/// in `mod.rs`); only the spawn, the paths and the environment differ.
pub(crate) fn run(
    request: &RunRequest,
    cancel: &std::sync::atomic::AtomicBool,
    distro: &str,
    info: &wsl::DistroInfo,
) -> Result<RawRun, String> {    // The run folder: in the distro home, unique per run, never `/tmp` (a tmpfs wiped on restart).
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let root_linux = format!(
        "{}/questify/tmp/run-{}-{nanos}",
        info.home.trim_end_matches('/'),
        std::process::id()
    );
    let root = wsl::to_unc(distro, &root_linux);
    fs::create_dir_all(&root).map_err(|e| format!("cannot create the run folder: {e}"))?;
    let guard = RunDir(root.clone());

    write_all(&root, &request.files)?;
    write_all(&root, &request.tests)?;
    write_all(&root, &request.hidden_tests)?;

    // What `{results}` expands to, and the same file from the host side.
    let results_linux = format!("{root_linux}/{RESULTS_FILE}");
    let results_file = root.join(RESULTS_FILE);

    // The distro side gets only the preset's variables plus the two QUESTIFY ones, in the same
    // order as the host whitelist flow (preset env, then the QUESTIFY variables).
    let mut env: Vec<(String, String)> = request
        .env
        .iter()
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    env.push(("QUESTIFY_RESULTS".into(), results_linux.clone()));
    env.push(("QUESTIFY_SEED".into(), SEED.into()));

    let mut words = request
        .command
        .iter()
        .map(|a| a.replace("{results}", &results_linux));
    let program = words.next().ok_or("empty command")?;
    let args: Vec<String> = words.collect();
    let argv = wsl::exec_argv(
        distro, info, &root_linux, request.timeout_seconds, &env, &program, &args,
    );

    let mut command = Command::new(wsl::RUNNER);
    command
        .args(&argv)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    wsl::prepare(&mut command);

    let waited = wait_tree(command, cancel, request.timeout_seconds);
    if waited.is_cancelled() {
        // The guard (dropped on this return) deletes the run folder.
        return Err(super::CANCELLED.to_string());
    }
    let raw = finish(&results_file, waited);
    drop(guard);
    Ok(raw)
}

#[cfg(test)]
mod tests;
