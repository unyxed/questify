//! Thin typed commands over `crate::runner` (the host side of the core `TestRunner` port).
//! A run happens on the blocking pool so a slow test never stalls the app, and can be cancelled
//! by its id (the quest screen Cancel button).

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use tauri::State;

use crate::commands::targets::TargetsState;
use crate::runner::{self, RawRun, RunRequest};
/// How many cancels for runs that have not started yet are remembered (a cancel can overtake its run).
const EARLY_CANCELS: usize = 64;

#[derive(Default)]
struct Runs {
    /// Cancel flags of the runs in flight, by run id.
    live: HashMap<String, Arc<AtomicBool>>,
    /// Ids cancelled before their run was registered.
    early: HashSet<String>,
}

/// The runs in flight and the cancels that arrived early.
#[derive(Default)]
pub struct RunRegistry(Mutex<Runs>);

impl RunRegistry {
    /// Registers a run and returns its cancel flag, already set if a cancel got here first.
    fn begin(&self, run_id: &str) -> Result<Arc<AtomicBool>, String> {
        let mut runs = self.0.lock().map_err(|e| e.to_string())?;
        let flag = Arc::new(AtomicBool::new(runs.early.remove(run_id)));
        runs.live.insert(run_id.to_string(), Arc::clone(&flag));
        Ok(flag)
    }

    fn end(&self, run_id: &str) {
        if let Ok(mut runs) = self.0.lock() {
            runs.live.remove(run_id);
        }
    }

    fn cancel(&self, run_id: &str) -> Result<(), String> {
        let mut runs = self.0.lock().map_err(|e| e.to_string())?;
        if let Some(flag) = runs.live.get(run_id) {
            flag.store(true, Ordering::SeqCst);
        } else if runs.early.len() < EARLY_CANCELS {
            runs.early.insert(run_id.to_string());
        }
        Ok(())
    }
}

#[tauri::command]
pub async fn runner_run(
    registry: State<'_, RunRegistry>,
    targets: State<'_, Arc<TargetsState>>,
    request: RunRequest,
    run_id: String,
    distro: Option<String>,
) -> Result<RawRun, String> {
    let flag = registry.begin(&run_id)?;
    let targets = targets.inner().clone();
    let outcome = tauri::async_runtime::spawn_blocking(move || {
        if request.target == "linux" && cfg!(windows) {
            let distro = distro.filter(|d| !d.is_empty()).ok_or_else(|| {
                "no Linux distro was given for this run (Settings > Targets picks one)".to_string()
            })?;
            let info = targets.info_cache.get(&distro)?;
            targets.keeper.acquire(&distro)?;
            let outcome = runner::run_in_distro(&request, &flag, &distro, &info);
            // A failed run still releases its hold; the run folder is deleted either way.
            targets.keeper.release(&distro);
            outcome
        } else {
            runner::run_cancellable(&request, &flag)
        }
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    registry.end(&run_id);
    outcome
}

/// Cancels a run in flight, or one about to start. The run then fails with `cancelled`.
#[tauri::command]
pub async fn runner_cancel(registry: State<'_, RunRegistry>, run_id: String) -> Result<(), String> {
    registry.cancel(&run_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_cancel_that_arrives_before_its_run_is_not_lost() {
        let registry = RunRegistry::default();
        registry.cancel("r1").unwrap();
        let flag = registry.begin("r1").unwrap();
        assert!(flag.load(Ordering::SeqCst));
    }

    #[test]
    fn a_cancel_reaches_a_live_run_and_only_that_run() {
        let registry = RunRegistry::default();
        let a = registry.begin("a").unwrap();
        let b = registry.begin("b").unwrap();
        registry.cancel("a").unwrap();
        assert!(a.load(Ordering::SeqCst));
        assert!(!b.load(Ordering::SeqCst));
    }

    #[test]
    fn an_early_cancel_is_used_once_and_finished_runs_are_forgotten() {
        let registry = RunRegistry::default();
        registry.cancel("r").unwrap();
        assert!(registry.begin("r").unwrap().load(Ordering::SeqCst));
        registry.end("r");
        assert!(!registry.begin("r").unwrap().load(Ordering::SeqCst));
    }

    #[test]
    fn early_cancels_are_bounded() {
        let registry = RunRegistry::default();
        for i in 0..(EARLY_CANCELS + 10) {
            registry.cancel(&format!("id{i}")).unwrap();
        }
        let kept = (0..(EARLY_CANCELS + 10))
            .filter(|i| {
                registry
                    .begin(&format!("id{i}"))
                    .unwrap()
                    .load(Ordering::SeqCst)
            })
            .count();
        assert_eq!(kept, EARLY_CANCELS);
    }
}
