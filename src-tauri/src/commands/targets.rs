//! Thin typed commands over `crate::wsl`: list distros, keep a distro alive while a Linux lesson
//! is open, and the Settings > Health checks for the `linux` target (ADR 0013 point 5).
//! The `linux` target is unsupported on macOS; on Linux it is the host itself and never reaches
//! this module.

use serde::Serialize;
use tauri::State;

use crate::wsl::{self, InfoCache, Keeper};

use std::sync::Arc;

/// The keep-alive children and the cached distro info, shared by the runner, workspace and
/// opener commands. Managed as `Arc<TargetsState>` so commands can move it onto the blocking
/// pool (a Tauri `State` itself is not `'static`).
#[derive(Default)]
pub struct TargetsState {
    pub keeper: Keeper,
    pub info_cache: InfoCache,
}

/// One health check result, as shown in Settings > Health.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TargetCheck {
    /// Stable id the UI keys on (`wsl`, `distro`, `login-shell`, `timeout`, `gpu`).
    pub id: String,
    pub ok: bool,
    /// What to do when the check failed (already user-facing, never a raw error).
    pub detail: String,
}

fn ok(id: &str, detail: &str) -> TargetCheck {
    TargetCheck {
        id: id.to_string(),
        ok: true,
        detail: detail.to_string(),
    }
}

fn fail(id: &str, detail: String) -> TargetCheck {
    TargetCheck {
        id: id.to_string(),
        ok: false,
        detail,
    }
}

/// The installed distros, in `wsl.exe -l -q` order; empty with WSL's own message when none.
#[tauri::command]
pub async fn targets_list() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(wsl::list_distros)
        .await
        .map_err(|e| e.to_string())?
}

/// Starts the keep-alive for the distro (waiting out a cold start, about 3 s) and returns when
/// the distro answers. The quest screen shows "starting Linux" while this runs.
#[tauri::command]
pub async fn targets_acquire(
    targets: State<'_, Arc<TargetsState>>,
    distro: String,
) -> Result<(), String> {
    let targets = targets.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        targets.keeper.acquire(&distro)?;
        // Warm the info cache now, so the first run never waits for it.
        targets.info_cache.get(&distro)?;
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The lesson closed: drop one hold on the distro; the last hold stops the keep-alive.
#[tauri::command]
pub async fn targets_release(
    targets: State<'_, Arc<TargetsState>>,
    distro: String,
) -> Result<(), String> {
    let targets = targets.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        targets.keeper.release(&distro);
        Ok::<(), String>(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// The Settings > Health checks for the `linux` target. `distro` empty checks only that WSL
/// itself is present. `gpu` runs the `requires.gpu` check (`nvidia-smi` on the target).
#[tauri::command]
pub async fn targets_check(
    targets: State<'_, Arc<TargetsState>>,
    distro: Option<String>,
    gpu: bool,
) -> Result<Vec<TargetCheck>, String> {
    let targets = targets.inner().clone();
    let distro = distro.filter(|d| !d.is_empty());
    let results = tauri::async_runtime::spawn_blocking(move || check(&targets, distro, gpu))
        .await
        .map_err(|e| e.to_string())?;
    Ok(results)
}

fn check(state: &TargetsState, distro: Option<String>, gpu: bool) -> Vec<TargetCheck> {
    let mut results = Vec::new();

    // WSL itself: `--status` answers only when the optional component is installed.
    match wsl::call(&["--status"], wsl::CALL_TIMEOUT) {
        Ok(out) if out.status.success() => {
            results.push(ok("wsl", "WSL is installed."));
        }
        Ok(_) => {
            results.push(fail(
                "wsl",
                "WSL did not answer. Reinstall it with `wsl --install` and restart Windows."
                    .to_string(),
            ));
        }
        Err(e) => results.push(fail("wsl", e)),
    }
    if results.last().is_some_and(|c| !c.ok) {
        return results;
    }

    let Some(distro) = distro else {
        results.push(fail(
            "distro",
            "No Linux distro is selected. Pick one under Settings > Targets.".to_string(),
        ));
        return results;
    };

    // The distro is configured: it must start and answer.
    match wsl::call(&["-d", &distro, "--exec", "/bin/true"], wsl::CALL_TIMEOUT) {
        Ok(out) if out.status.success() => {
            results.push(ok("distro", &format!("The distro \"{distro}\" starts and answers.")));
        }
        Ok(_) => results.push(fail(
            "distro",
            format!(
                "The distro \"{distro}\" did not start. List the installed distros with `wsl -l -v` and pick a working one under Settings > Targets."
            ),
        )),
        Err(e) => results.push(fail("distro", e)),
    }
    if results.last().is_some_and(|c| !c.ok) {
        return results;
    }

    // Forget cached info: a recreated distro with a new user must not poison the checks.
    state.info_cache.forget(&distro);
    let info = match state.info_cache.get(&distro) {
        Ok(info) => info,
        Err(e) => {
            results.push(fail("login-shell", e));
            return results;
        }
    };

    // The login shell must run commands in the approved form (ADR 0013 point 6).
    match wsl::call(
        &[
            "-d",
            &distro,
            "--exec",
            "/usr/bin/timeout",
            "10",
            &info.shell,
            "-lc",
            "exec \"$@\"",
            "_",
            "/bin/true",
        ],
        wsl::CALL_TIMEOUT,
    ) {
        Ok(out) if out.status.success() => results.push(ok(
            "login-shell",
            &format!("Commands run through {} (user {}).", info.shell, info.user),
        )),
        Ok(_) => results.push(fail(
            "login-shell",
            format!(
                "The login shell {} did not work for user {}. Set the default user of the distro (`wsl -d {distro} --exec whoami` should print it) or install a shell it lists in /etc/passwd.",
                info.shell, info.user
            ),
        )),
        Err(e) => results.push(fail("login-shell", e)),
    }

    // `timeout` (coreutils or busybox) wraps every run (ADR 0013 point 5).
    match wsl::call(
        &["-d", &distro, "--exec", "/usr/bin/timeout", "10", "/bin/true"],
        wsl::CALL_TIMEOUT,
    ) {
        Ok(out) if out.status.success() => {
            results.push(ok("timeout", "Linux `timeout` is available."));
        }
        Ok(_) => results.push(fail(
            "timeout",
            "`/usr/bin/timeout` is missing. Install coreutils (or busybox) in the distro; every test run needs it.".to_string(),
        )),
        Err(e) => results.push(fail("timeout", e)),
    }

    if gpu {
        // `nvidia-smi` is on the WSL library path, which only the login shell's PATH has.
        match wsl::call(
            &[
                "-d",
                &distro,
                "--exec",
                "/usr/bin/timeout",
                "30",
                &info.shell,
                "-lc",
                "exec \"$@\"",
                "_",
                "nvidia-smi",
                "-L",
            ],
            wsl::CALL_TIMEOUT,
        ) {
            Ok(out) if out.status.success() => {
                results.push(ok("gpu", "nvidia-smi works on the target (GPU lessons can run)."));
            }
            Ok(_) => results.push(fail(
                "gpu",
                "`nvidia-smi` did not work in the distro. Update the NVIDIA driver on Windows and the WSL GPU libraries (`wsl --update`); GPU lessons skip until then.".to_string(),
            )),
            Err(e) => results.push(fail("gpu", e)),
        }
    }

    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_wsl_fails_the_first_check_and_stops() {
        // `check` with a distro but a failing WSL probe reports only the `wsl` check; the rest
        // is unreachable, so the UI never shows a wall of failures for one cause.
        // (The real path needs WSL; the pure part is the stop-early contract of `check`.)
        let state = TargetsState::default();
        // `--status` runs wsl.exe: on a machine without WSL this returns one failed check; on a
        // machine with WSL it proceeds to the distro check. Assert the shape only.
        let results = check(&state, None, false);
        assert!(!results.is_empty());
        assert_eq!(results[0].id, "wsl");
        if !results[0].ok {
            assert_eq!(results.len(), 1);
        } else {
            // No distro given: exactly the distro check follows.
            assert_eq!(results.len(), 2);
            assert_eq!(results[1].id, "distro");
            assert!(!results[1].ok);
        }
    }
}
