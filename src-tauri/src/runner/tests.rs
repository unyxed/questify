//! Mirrors the TestRunner contract (packages/cli/src/test-runner.contract.ts): same cases, same
//! names, same `node` fixture scripts (packages/cli/fixtures/runner), so no pytest is needed.

use super::*;
use std::path::PathBuf;

fn script(name: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("packages")
        .join("cli")
        .join("fixtures")
        .join("runner")
        .join(name);
    fs::read_to_string(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

fn map(pairs: &[(&str, &str)]) -> BTreeMap<String, String> {
    pairs
        .iter()
        .map(|(k, v)| (k.to_string(), v.to_string()))
        .collect()
}

/// The fixture lesson: `node check.js {results}` against `answer.txt`.
fn base(answer: &str) -> RunRequest {
    RunRequest {
        command: vec!["node".into(), "check.js".into(), "{results}".into()],
        course: None,
        files: map(&[("answer.txt", answer)]),
        tests: map(&[("check.js", &script("check.js"))]),
        hidden_tests: BTreeMap::new(),
        env: BTreeMap::new(),
        timeout_seconds: 20,
        target: "host".into(),
    }
}

fn with_script(name: &str) -> RunRequest {
    RunRequest {
        command: vec!["node".into(), name.into()],
        files: BTreeMap::new(),
        tests: map(&[(name, &script(name))]),
        ..base("")
    }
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

#[test]
fn the_starter_reports_failures() {
    let raw = run(&base("nope")).unwrap();
    assert_eq!(raw.exit_code, Some(1));
    assert_eq!(cases(&raw), 2);
    assert_eq!(failures(&raw), 2);
    assert!(raw
        .junit_xml
        .unwrap()
        .contains("expected a different answer"));
}

#[test]
fn the_solution_passes_everything() {
    let raw = run(&base("42")).unwrap();
    assert_eq!(raw.exit_code, Some(0));
    assert_eq!(cases(&raw), 2);
    assert_eq!(failures(&raw), 0);
}

#[test]
fn replaces_results_in_the_command_and_sets_questify_results_to_the_same_path() {
    // check.js exits 9 if the two differ.
    let raw = run(&base("42")).unwrap();
    assert_eq!(raw.exit_code, Some(0));
    assert!(raw.junit_xml.unwrap().contains("<testsuite"));
}

#[test]
fn a_learner_file_can_never_replace_a_test() {
    let mut request = base("nope");
    request
        .files
        .insert("check.js".into(), "process.exit(0)".into());
    let raw = run(&request).unwrap();
    assert_eq!(raw.exit_code, Some(1));
    assert_eq!(failures(&raw), 2);
}

#[test]
fn hidden_tests_run_only_when_supplied_and_are_marked_hidden() {
    let solved = base("42");
    assert_eq!(cases(&run(&solved).unwrap()), 2);
    let mut submit = base("42");
    submit.hidden_tests = map(&[("tests_hidden/expected.txt", "43")]);
    let raw = run(&submit).unwrap();
    assert_eq!(cases(&raw), 3);
    assert_eq!(failures(&raw), 1);
    // Marking a case hidden is core's job (by classname); the adapter must carry it through.
    assert!(raw.junit_xml.unwrap().contains("tests_hidden.expected"));
}

#[test]
fn a_crash_with_no_results_file_reports_no_xml_and_the_stderr_tail() {
    let raw = run(&with_script("crash.js")).unwrap();
    assert_eq!(raw.exit_code, Some(3));
    assert!(raw.junit_xml.is_none());
    assert!(raw.stderr_tail.contains("boom"));
}

#[test]
fn a_missing_program_reports_no_xml_instead_of_failing() {
    let mut request = base("42");
    request.command = vec!["questify-no-such-program-xyz".into()];
    let raw = run(&request).unwrap();
    assert!(raw.junit_xml.is_none());
    assert!(!raw.stderr_tail.is_empty());
}

#[test]
fn kills_the_whole_process_tree_on_timeout() {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let heartbeat = std::env::temp_dir().join(format!(
        "questify-heartbeat-rust-{}-{nanos}",
        std::process::id()
    ));
    let mut request = with_script("tree.js");
    request.timeout_seconds = 2;
    request
        .env
        .insert("HEARTBEAT".into(), heartbeat.to_string_lossy().into_owned());
    let started = Instant::now();
    let raw = run(&request).unwrap();
    assert!(raw.timed_out);
    assert_eq!(raw.exit_code, None);
    assert!(started.elapsed() < Duration::from_secs(10));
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
fn caps_output_to_the_tail_of_each_stream_and_says_so() {
    let raw = run(&with_script("flood.js")).unwrap();
    assert!(raw.truncated);
    assert!(raw.stdout_tail.len() <= OUTPUT_CAP_BYTES);
    assert!(raw.stderr_tail.len() <= OUTPUT_CAP_BYTES);
    assert!(raw.stdout_tail.contains("END-OF-STDOUT"));
    assert!(raw.stderr_tail.contains("END-OF-STDERR"));
}

#[test]
fn scrubs_the_environment_but_keeps_the_whitelist_the_preset_env_and_the_questify_vars() {
    // A unique name, so parallel tests never see it.
    std::env::set_var("QUESTIFY_TEST_SECRET_RUST", "hunter2");
    std::env::set_var("ANTHROPIC_API_KEY_RUST", "sk-test");
    let mut request = with_script("env.js");
    request.env.insert("PYTHONHASHSEED".into(), "0".into());
    let raw = run(&request).unwrap();
    assert!(!raw.stdout_tail.contains("hunter2"));
    assert!(!raw.stdout_tail.contains("sk-test"));
    assert!(!raw.stdout_tail.contains("QUESTIFY_TEST_SECRET_RUST"));
    assert!(!raw.stdout_tail.contains("ANTHROPIC_API_KEY_RUST"));
    let upper = raw.stdout_tail.to_ascii_uppercase();
    assert!(upper.contains("\"PATH\""));
    assert!(raw.stdout_tail.contains("\"PYTHONHASHSEED\":\"0\""));
    assert!(raw.stdout_tail.contains("\"QUESTIFY_SEED\":\"0\""));
    assert!(raw.stdout_tail.contains("questify-results"));
}

#[test]
fn runs_in_a_fresh_temp_folder_and_deletes_it_afterwards() {
    let raw = run(&with_script("env.js")).unwrap();
    let marker = "\"cwd\":\"";
    let start = raw.stdout_tail.find(marker).unwrap() + marker.len();
    let end = raw.stdout_tail[start..].find('"').unwrap() + start;
    let cwd = raw.stdout_tail[start..end].replace("\\\\", "\\");
    let cwd = PathBuf::from(cwd);
    assert!(
        cwd.starts_with(std::env::temp_dir().canonicalize().unwrap())
            || cwd.starts_with(std::env::temp_dir())
    );
    assert!(!cwd.exists());
}

#[test]
fn refuses_an_unsafe_request_before_running_anything() {
    let mut bad_files = base("42");
    bad_files.files.insert("../escape.txt".into(), "x".into());
    let mut bad_tests = base("42");
    bad_tests.tests.insert("/abs.js".into(), "x".into());
    let mut no_command = base("42");
    no_command.command.clear();
    let mut no_timeout = base("42");
    no_timeout.timeout_seconds = 0;
    let mut too_long = base("42");
    too_long.timeout_seconds = 121;
    let mut planted = base("42");
    planted
        .files
        .insert(".questify-results.xml".into(), "<testsuite/>".into());
    let mut linux = base("42");
    linux.target = "linux".into();
    for request in [
        bad_files, bad_tests, no_command, no_timeout, too_long, linux,
    ] {
        assert!(run(&request).is_err());
    }
}

#[test]
fn reports_a_duration() {
    assert!(run(&with_script("crash.js")).unwrap().duration_ms > 0);
}

#[test]
fn cancelling_kills_the_whole_tree_and_reports_cancelled() {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    let heartbeat = std::env::temp_dir().join(format!(
        "questify-heartbeat-cancel-{}-{nanos}",
        std::process::id()
    ));
    let mut request = with_script("tree.js");
    request.timeout_seconds = 30;
    request
        .env
        .insert("HEARTBEAT".into(), heartbeat.to_string_lossy().into_owned());
    let cancel = AtomicBool::new(false);
    let started = Instant::now();
    let outcome = thread::scope(|s| {
        let run = s.spawn(|| run_cancellable(&request, &cancel));
        thread::sleep(Duration::from_millis(1200));
        cancel.store(true, Ordering::SeqCst);
        run.join().unwrap()
    });
    assert_eq!(outcome.unwrap_err(), CANCELLED);
    assert!(started.elapsed() < Duration::from_secs(10));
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

/// Performance budget (docs/spec/performance.md): a trivial run (temp dir, spawn, job object,
/// read results) must stay far below the "few seconds of tool overhead" in the vision. The budget
/// is ~10x the measured baseline so a slow CI runner does not flake; `PERF_FACTOR` scales it.
#[test]
#[ignore = "timing test: run by `pnpm perf` (release build, one test at a time)"]
fn perf_trivial_run_overhead() {
    let factor: f64 = std::env::var("PERF_FACTOR")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(1.0);
    let request = base("nope");
    run(&request).unwrap(); // warm-up
    let mut samples: Vec<f64> = (0..7)
        .map(|_| {
            let t0 = std::time::Instant::now();
            run(&request).unwrap();
            t0.elapsed().as_secs_f64() * 1000.0
        })
        .collect();
    samples.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let median = samples[samples.len() / 2];
    let budget = 500.0 * factor;
    println!("[perf] trivial run (rust adapter): {median:.1} ms (budget {budget:.0} ms)");
    assert!(
        median < budget,
        "median {median:.1} ms over budget {budget} ms"
    );
}
