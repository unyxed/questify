//! Mirrors the TestRunner contract for the `linux` adapter: same cases as the host suite
//! (`../../tests.rs`, itself mirroring packages/cli/src/test-runner.contract.ts), with POSIX sh
//! fixture scripts (packages/cli/fixtures/runner-linux) so no toolchain is needed in the distro.
//!
//! These checks need WSL, so they run by hand on a developer machine, not in CI (roadmap M2.5):
//! `cargo test --manifest-path src-tauri/Cargo.toml --lib -- --ignored`

use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use crate::runner::{run_in_distro, CANCELLED, OUTPUT_CAP_BYTES, RawRun, RunRequest};
use crate::wsl::{self, DistroInfo};

fn script(name: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("packages")
        .join("cli")
        .join("fixtures")
        .join("runner-linux")
        .join(name);
    fs::read_to_string(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

fn map(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

fn failures(raw: &RawRun) -> usize {
    raw.junit_xml
        .as_deref()
        .unwrap_or("")
        .matches("<failure")
        .count()
}

fn cases(raw: &RawRun) -> usize {
    raw.junit_xml
        .as_deref()
        .unwrap_or("")
        .matches("<testcase")
        .count()
}

/// The fixture lesson: `sh check.sh {results}` against `answer.txt`, on the `linux` target.
fn base(answer: &str) -> RunRequest {
    RunRequest {
        command: vec!["sh".into(), "check.sh".into(), "{results}".into()],
        course: None,
        files: map(&[("answer.txt", answer)]),
        tests: map(&[("check.sh", &script("check.sh"))]),
        hidden_tests: BTreeMap::new(),
        env: BTreeMap::new(),
        timeout_seconds: 20,
        target: "linux".into(),
    }
}

/// Swaps the test script of a request for another fixture.
fn with_script(mut request: RunRequest, name: &str) -> RunRequest {
    request.command = vec!["sh".into(), name.into()];
    request.tests = map(&[(name, &script(name))]);
    request
}

/// The first installed distro, resolved. Panics with a fix when WSL or a distro is missing.
fn distro() -> (String, DistroInfo) {
    let distros = wsl::list_distros().expect("wsl.exe should work on this machine");
    let name = distros
        .first()
        .expect("install a distro for the manual M2.5 checks (wsl --install)");
    let info = wsl::resolve_info(name).expect("the distro should report its user, shell and home");
    (name.clone(), info)
}

fn run(request: &RunRequest, name: &str, info: &DistroInfo) -> Result<RawRun, String> {
    run_in_distro(request, &AtomicBool::new(false), name, info)
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn the_starter_reports_failures() {
    let (name, info) = distro();
    let raw = run(&base("nope"), &name, &info).unwrap();
    assert_eq!(raw.exit_code, Some(1));
    assert_eq!(cases(&raw), 2);
    assert_eq!(failures(&raw), 2);
    assert!(raw
        .junit_xml
        .unwrap()
        .contains("expected a different answer"));
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn the_solution_passes_everything() {
    let (name, info) = distro();
    let raw = run(&base("42"), &name, &info).unwrap();
    assert_eq!(raw.exit_code, Some(0));
    assert_eq!(cases(&raw), 2);
    assert_eq!(failures(&raw), 0);
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn replaces_results_in_the_command_and_sets_questify_results_to_the_same_path() {
    // check.sh exits 9 if the env var and the expanded `{results}` differ; the solution run
    // exits 0 only when they match.
    let (name, info) = distro();
    let raw = run(&base("42"), &name, &info).unwrap();
    assert_eq!(raw.exit_code, Some(0));
    assert!(raw.junit_xml.unwrap().contains("<testsuite"));
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn a_learner_file_can_never_replace_a_test() {
    let (name, info) = distro();
    let mut request = base("nope");
    request
        .files
        .insert("check.sh".into(), "#!/bin/sh\nexit 0\n".into());
    let raw = run(&request, &name, &info).unwrap();
    assert_eq!(raw.exit_code, Some(1));
    assert_eq!(failures(&raw), 2);
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn hidden_tests_run_only_when_supplied_and_are_marked_hidden() {
    let (name, info) = distro();
    assert_eq!(cases(&run(&base("42"), &name, &info).unwrap()), 2);
    let mut submit = base("42");
    submit.hidden_tests = map(&[("tests_hidden/expected.txt", "43")]);
    let raw = run(&submit, &name, &info).unwrap();
    assert_eq!(cases(&raw), 3);
    assert_eq!(failures(&raw), 1);
    // Marking a case hidden is core's job (by classname); the adapter must carry it through.
    assert!(raw.junit_xml.unwrap().contains("tests_hidden.expected"));
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn a_crash_with_no_results_file_reports_no_xml_and_the_stderr_tail() {
    let (name, info) = distro();
    let raw = run(&with_script(base("42"), "crash.sh"), &name, &info).unwrap();
    assert_eq!(raw.exit_code, Some(3));
    assert!(raw.junit_xml.is_none());
    assert!(raw.stderr_tail.contains("boom"));
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn a_missing_program_reports_no_xml_instead_of_failing() {
    let (name, info) = distro();
    let mut request = base("42");
    request.command = vec!["questify-no-such-program-xyz".into()];
    let raw = run(&request, &name, &info).unwrap();
    assert!(raw.junit_xml.is_none());
    assert!(!raw.stderr_tail.is_empty());
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn caps_output_to_the_tail_of_each_stream_and_says_so() {
    let (name, info) = distro();
    let raw = run(&with_script(base("42"), "flood.sh"), &name, &info).unwrap();
    assert!(raw.truncated);
    assert!(raw.stdout_tail.len() <= OUTPUT_CAP_BYTES);
    assert!(raw.stderr_tail.len() <= OUTPUT_CAP_BYTES);
    assert!(raw.stdout_tail.contains("END-OF-STDOUT"));
    assert!(raw.stderr_tail.contains("END-OF-STDERR"));
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn scrubs_the_environment_and_finds_path_through_the_login_shell() {
    // A unique name, so parallel tests never see it.
    std::env::set_var("QUESTIFY_TEST_SECRET_LINUX", "hunter2");
    let (name, info) = distro();
    let mut request = with_script(base("42"), "env.sh");
    request.env.insert("PYTHONHASHSEED".into(), "0".into());
    let raw = run(&request, &name, &info).unwrap();
    assert!(!raw.stdout_tail.contains("hunter2"));
    assert!(!raw.stdout_tail.contains("QUESTIFY_TEST_SECRET_LINUX"));
    let upper = raw.stdout_tail.to_ascii_uppercase();
    assert!(upper.contains("\nPATH="), "the login shell must provide PATH");
    assert!(raw.stdout_tail.contains("PYTHONHASHSEED=0"));
    assert!(raw.stdout_tail.contains("QUESTIFY_SEED=0"));
    assert!(raw.stdout_tail.contains("questify/tmp/"));
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn runs_in_a_fresh_home_folder_and_deletes_it_afterwards() {
    let (name, info) = distro();
    let raw = run(&with_script(base("42"), "env.sh"), &name, &info).unwrap();
    let marker = "cwd=";
    let start = raw.stdout_tail.find(marker).unwrap() + marker.len();
    let end = raw.stdout_tail[start..].find('\n').unwrap() + start;
    let cwd = raw.stdout_tail[start..end].trim().to_string();
    assert!(
        cwd.starts_with(&format!(
            "{}/questify/tmp/run-",
            info.home.trim_end_matches('/')
        )),
        "the run folder must live in the distro home: {cwd}"
    );
    assert!(
        !wsl::to_unc(&name, &cwd).exists(),
        "the run folder must be deleted"
    );
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn kills_the_whole_process_tree_on_timeout() {
    let (name, info) = distro();
    // The heartbeat file lives in the distro home; the host reads it through the share.
    let heartbeat_linux = format!(
        "{}/questify/tmp/heartbeat-timeout-linux",
        info.home.trim_end_matches('/')
    );
    let heartbeat = wsl::to_unc(&name, &heartbeat_linux);
    let _ = fs::remove_file(&heartbeat);

    let mut request = with_script(base("42"), "tree.sh");
    request.timeout_seconds = 2;
    request
        .env
        .insert("HEARTBEAT".into(), heartbeat_linux.clone());
    let started = Instant::now();
    let raw = run(&request, &name, &info).unwrap();
    assert!(raw.timed_out);
    assert_eq!(raw.exit_code, None);
    assert!(started.elapsed() < Duration::from_secs(15));
    thread::sleep(Duration::from_millis(300));
    let size = fs::metadata(&heartbeat).unwrap().len();
    assert!(size > 0, "the grandchild never ran");
    thread::sleep(Duration::from_millis(700));
    assert_eq!(
        fs::metadata(&heartbeat).unwrap().len(),
        size,
        "grandchild still alive"
    );
    let _ = fs::remove_file(&heartbeat);
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn cancelling_kills_the_whole_tree_and_reports_cancelled() {
    let (name, info) = distro();
    let heartbeat_linux = format!(
        "{}/questify/tmp/heartbeat-cancel-linux",
        info.home.trim_end_matches('/')
    );
    let heartbeat = wsl::to_unc(&name, &heartbeat_linux);
    let _ = fs::remove_file(&heartbeat);

    let mut request = with_script(base("42"), "tree.sh");
    request.timeout_seconds = 30;
    request
        .env
        .insert("HEARTBEAT".into(), heartbeat_linux.clone());
    let cancel = AtomicBool::new(false);
    let started = Instant::now();
    let outcome = thread::scope(|s| {
        let run = s.spawn(|| run_in_distro(&request, &cancel, &name, &info));
        thread::sleep(Duration::from_millis(1200));
        cancel.store(true, Ordering::SeqCst);
        run.join().unwrap()
    });
    assert_eq!(outcome.unwrap_err(), CANCELLED);
    assert!(started.elapsed() < Duration::from_secs(15));
    thread::sleep(Duration::from_millis(300));
    let size = fs::metadata(&heartbeat).unwrap().len();
    assert!(size > 0, "the grandchild never ran");
    thread::sleep(Duration::from_millis(1000));
    assert_eq!(
        fs::metadata(&heartbeat).unwrap().len(),
        size,
        "grandchild still alive"
    );
    let _ = fs::remove_file(&heartbeat);
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn reports_a_duration() {
    let (name, info) = distro();
    let raw = run(&with_script(base("42"), "crash.sh"), &name, &info).unwrap();
    assert!(raw.duration_ms > 0);
}

/// The small Linux-only fixture lesson (packages/cli/fixtures/lesson-linux) as the app would run
/// it: starter files, visible tests under `tests/`, the lesson's `run.command` with `{results}`.
/// Its test needs `uname -s`, so the starter can never pass on the Windows host (roadmap M2.5).
#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn the_linux_only_fixture_lesson_fails_on_the_starter_and_passes_on_the_solution() {
    let (name, info) = distro();
    let lesson = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("packages")
        .join("cli")
        .join("fixtures")
        .join("lesson-linux")
        .join("lessons")
        .join("01-kernel-name");
    let check = fs::read_to_string(lesson.join("tests").join("check.sh")).unwrap();
    let request_for = |answer: &str| RunRequest {
        command: vec!["sh".into(), "tests/check.sh".into(), "{results}".into()],
        course: None,
        files: map(&[("answer.txt", answer)]),
        tests: map(&[("tests/check.sh", &check)]),
        hidden_tests: BTreeMap::new(),
        env: BTreeMap::new(),
        timeout_seconds: 20,
        target: "linux".into(),
    };

    let starter = run(&request_for(&fs::read_to_string(lesson.join("starter").join("answer.txt")).unwrap()), &name, &info).unwrap();
    assert_eq!(starter.exit_code, Some(1));
    assert_eq!(cases(&starter), 1);
    assert_eq!(failures(&starter), 1);
    assert!(starter.junit_xml.unwrap().contains("uname -s says Linux"));

    let solution = run(&request_for(&fs::read_to_string(lesson.join("solution").join("answer.txt")).unwrap()), &name, &info).unwrap();
    assert_eq!(solution.exit_code, Some(0));
    assert_eq!(cases(&solution), 1);
    assert_eq!(failures(&solution), 0);
}
