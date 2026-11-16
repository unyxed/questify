//! Mirrors the Workspace contract (packages/core/src/testing/workspace.contract.test.ts): same
//! cases, same names. These run on every OS in the CI matrix.

use super::*;

struct Fixture {
    _courses: tempfile::TempDir,
    _space: tempfile::TempDir,
    roots: Vec<PathBuf>,
    space: PathBuf,
}

fn write(base: &Path, rel: &str, text: &str) {
    let path = rel.split('/').fold(base.to_path_buf(), |p, s| p.join(s));
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

fn fixture() -> Fixture {
    let courses = tempfile::tempdir().unwrap();
    let space = tempfile::tempdir().unwrap();
    write(courses.path(), "alpha/lessons/01/starter/x.py", "x");
    write(courses.path(), "alpha/lessons/01/starter/sub/y.py", "y");
    write(courses.path(), "alpha/lessons/01/solution/x.py", "SOLUTION");
    write(courses.path(), "alpha/lessons/02/lesson.toml", "no starter");
    Fixture {
        roots: vec![courses.path().to_path_buf()],
        space: space.path().to_path_buf(),
        _courses: courses,
        _space: space,
    }
}

fn read(f: &Fixture, rel: &str) -> String {
    let path = rel
        .split('/')
        .fold(f.space.join("alpha").join("01"), |p, s| p.join(s));
    fs::read_to_string(path).unwrap()
}

#[test]
fn first_ensure_copies_the_starter_including_nested_files() {
    let f = fixture();
    let out = ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    assert!(out.created);
    assert_eq!(out.files, ["sub/y.py", "x.py"]);
    assert_eq!(read(&f, "x.py"), "x");
    assert_eq!(read(&f, "sub/y.py"), "y");
}

#[test]
fn never_copies_the_solution() {
    let f = fixture();
    ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    assert!(!f.space.join("alpha").join("01").join("solution").exists());
}

#[test]
fn second_ensure_keeps_the_learners_edits() {
    let f = fixture();
    ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    write(&f.space, "alpha/01/x.py", "my edit");
    let out = ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    assert!(!out.created);
    assert_eq!(read(&f, "x.py"), "my edit");
}

#[test]
fn a_file_the_learner_deleted_is_not_restored() {
    let f = fixture();
    ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    fs::remove_file(f.space.join("alpha").join("01").join("x.py")).unwrap();
    let out = ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    assert!(!out.created);
    assert_eq!(out.files, ["sub/y.py"]);
}

#[test]
fn a_new_starter_file_does_not_touch_an_existing_workspace() {
    let f = fixture();
    ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    write(&f.roots[0], "alpha/lessons/01/starter/new.py", "new");
    let out = ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    assert_eq!(out.files, ["sub/y.py", "x.py"]);
}

#[test]
fn leaves_no_staging_folder_behind() {
    let f = fixture();
    ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    let names: Vec<String> = fs::read_dir(f.space.join("alpha"))
        .unwrap()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(names, ["01"]);
}

#[test]
fn refuses_unsafe_course_and_lesson_names() {
    let f = fixture();
    for bad in ["..", "a/b", "", "CON", "nul.txt", "x.", "a\\b"] {
        assert!(
            ensure(&f.roots, &f.space, bad, "01", "host").is_err(),
            "{bad}"
        );
        assert!(
            ensure(&f.roots, &f.space, "alpha", bad, "host").is_err(),
            "{bad}"
        );
    }
    assert!(!f.space.join("alpha").exists());
}

#[test]
fn a_missing_course_or_starter_is_an_error_not_an_empty_workspace() {
    let f = fixture();
    let missing_course = ensure(&f.roots, &f.space, "nope", "01", "host").unwrap_err();
    assert!(missing_course.contains("not found"), "{missing_course}");
    let missing_starter = ensure(&f.roots, &f.space, "alpha", "02", "host").unwrap_err();
    assert!(missing_starter.contains("starter"), "{missing_starter}");
    assert!(!f.space.join("alpha").join("02").exists());
}

#[test]
fn workspaces_are_separate_per_target_and_unknown_targets_are_refused() {
    let f = fixture();
    // A `linux` workspace is a fresh copy under the same root layout (the linux root itself is
    // the distro share; here the keying rule is what the mirror contract asserts).
    let out = ensure(&f.roots, &f.space, "alpha", "01", "linux").unwrap();
    assert_eq!(out.files, ["sub/y.py", "x.py"]);
    assert!(ensure(&f.roots, &f.space, "alpha", "01", "bogus").is_err());
}

#[test]
fn a_starter_link_to_outside_the_course_is_never_followed() {
    let f = fixture();
    let outside = tempfile::tempdir().unwrap();
    write(outside.path(), "secret.txt", "secret");
    let link = f.roots[0].join("alpha/lessons/01/starter/leak.txt");
    let target = outside.path().join("secret.txt");
    #[cfg(unix)]
    std::os::unix::fs::symlink(&target, &link).unwrap();
    #[cfg(windows)]
    if std::os::windows::fs::symlink_file(&target, &link).is_err() {
        return; // creating symlinks needs a privilege this machine may not grant
    }
    let out = ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    assert_eq!(out.files, ["sub/y.py", "x.py"]);
    assert!(!f.space.join("alpha").join("01").join("leak.txt").exists());
}

#[test]
fn an_empty_starter_is_an_error() {
    let f = fixture();
    fs::create_dir_all(f.roots[0].join("alpha/lessons/03/starter")).unwrap();
    let err = ensure(&f.roots, &f.space, "alpha", "03", "host").unwrap_err();
    assert!(err.contains("starter"), "{err}");
    assert!(!f.space.join("alpha").join("03").exists());
}

#[test]
fn concurrent_first_opens_both_succeed_and_leave_one_workspace() {
    let f = fixture();
    let results: Vec<Ensured> = std::thread::scope(|s| {
        let handles: Vec<_> = (0..4)
            .map(|_| s.spawn(|| ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap()))
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).collect()
    });
    assert!(results.iter().all(|r| r.files == ["sub/y.py", "x.py"]));
    assert!(results.iter().filter(|r| r.created).count() >= 1);
    let names: Vec<String> = fs::read_dir(f.space.join("alpha"))
        .unwrap()
        .flatten()
        .map(|e| e.file_name().to_string_lossy().into_owned())
        .collect();
    assert_eq!(names, ["01"]);
}

// --- reading, writing and watching (M2.4) -------------------------------------------------

fn opened() -> (Fixture, PathBuf) {
    let f = fixture();
    ensure(&f.roots, &f.space, "alpha", "01", "host").unwrap();
    let dir = files::dir(&f.space, "alpha", "01", "host").unwrap();
    (f, dir)
}

#[test]
fn reads_a_workspace_file_and_returns_none_for_a_missing_one_or_a_folder() {
    let (_f, dir) = opened();
    assert_eq!(
        files::read_file(&dir, "x.py").unwrap().as_deref(),
        Some("x")
    );
    assert_eq!(
        files::read_file(&dir, "sub/y.py").unwrap().as_deref(),
        Some("y")
    );
    assert_eq!(files::read_file(&dir, "nope.py").unwrap(), None);
    assert_eq!(files::read_file(&dir, "sub").unwrap(), None);
}

#[test]
fn writes_replace_a_file_and_create_new_ones_without_leaving_temp_files() {
    let (_f, dir) = opened();
    files::write_file(&dir, "x.py", "changed").unwrap();
    files::write_file(&dir, "new/deep.py", "fresh").unwrap();
    assert_eq!(
        files::read_file(&dir, "x.py").unwrap().as_deref(),
        Some("changed")
    );
    assert_eq!(
        files::read_file(&dir, "new/deep.py").unwrap().as_deref(),
        Some("fresh")
    );
    let listing = list(&dir);
    assert!(listing.iter().all(|n| !n.ends_with(".tmp")), "{listing:?}");
}

#[test]
fn file_access_refuses_unsafe_paths_and_missing_workspaces() {
    let (f, dir) = opened();
    for bad in [
        "",
        "..",
        "../x.py",
        "/etc/passwd",
        "a\\b",
        "C:/x",
        "CON",
        "x.",
    ] {
        assert!(files::read_file(&dir, bad).is_err(), "read {bad}");
        assert!(files::write_file(&dir, bad, "x").is_err(), "write {bad}");
    }
    assert!(files::dir(&f.space, "alpha", "99", "host").is_err());
    assert!(files::dir(&f.space, "..", "01", "host").is_err());
    assert!(files::dir(&f.space, "alpha", "01", "bogus").is_err());
}

#[test]
fn refuses_files_over_one_megabyte_and_non_utf8_text() {
    let (_f, dir) = opened();
    assert!(files::write_file(&dir, "big.txt", &"x".repeat(1_000_001)).is_err());
    fs::write(dir.join("big.txt"), "x".repeat(1_000_001)).unwrap();
    assert!(files::read_file(&dir, "big.txt").is_err());
    fs::write(dir.join("bin.dat"), [0xff, 0xfe, 0x00]).unwrap();
    assert!(files::read_file(&dir, "bin.dat").is_err());
}

#[test]
fn a_link_inside_the_workspace_cannot_reach_outside_it() {
    let (_f, dir) = opened();
    let outside = tempfile::tempdir().unwrap();
    write(outside.path(), "secret.txt", "secret");
    let link = dir.join("leak");
    #[cfg(unix)]
    std::os::unix::fs::symlink(outside.path(), &link).unwrap();
    #[cfg(windows)]
    if std::os::windows::fs::symlink_dir(outside.path(), &link).is_err() {
        return; // creating symlinks needs a privilege this machine may not grant
    }
    assert!(files::read_file(&dir, "leak/secret.txt").is_err());
    assert!(files::write_file(&dir, "leak/new.txt", "x").is_err());
    assert!(!outside.path().join("new.txt").exists());
}

fn next_change(rx: &std::sync::mpsc::Receiver<files::Change>, want: &str) -> bool {
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    while let Some(left) = deadline.checked_duration_since(std::time::Instant::now()) {
        match rx.recv_timeout(left) {
            Ok(c) if c.path == want => return true,
            Ok(_) => {}
            Err(_) => return false,
        }
    }
    false
}

#[test]
fn watching_reports_an_outside_edit_and_our_own_write_but_never_temp_files() {
    let (_f, dir) = opened();
    let (tx, rx) = std::sync::mpsc::channel();
    let _watcher = files::watch(&dir, false, move |c| {
        let _ = tx.send(c);
    })
    .unwrap();
    // An edit from another program (Zed):
    fs::write(dir.join("x.py"), "edited elsewhere").unwrap();
    assert!(
        next_change(&rx, "x.py"),
        "no change reported for the outside edit"
    );
    // Our own atomic write: reported for the file, never for `x.py.tmp`.
    files::write_file(&dir, "sub/y.py", "ours").unwrap();
    let mut saw_tmp = false;
    let mut saw_file = false;
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
    while !saw_file && std::time::Instant::now() < deadline {
        if let Ok(c) = rx.recv_timeout(std::time::Duration::from_millis(200)) {
            saw_tmp |= c.path.ends_with(".tmp");
            saw_file |= c.path == "sub/y.py";
        }
    }
    assert!(saw_file, "no change reported for our own write");
    assert!(!saw_tmp, "a temp file was reported");
}

/// The `linux` target on a real distro: the workspace lives in the distro home, reached through
/// `\\wsl.localhost`, and the poll watcher sees edits from the Linux side. Needs WSL, so it runs
/// by hand (like the runner contract cases), never in CI (roadmap M2.5).
#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn linux_workspaces_live_in_the_distro_home_and_the_poll_watcher_sees_edits() {
    use std::time::Duration;

    let distros = crate::wsl::list_distros().expect("wsl.exe should work");
    let name = distros
        .first()
        .expect("install a distro for the manual M2.5 checks");
    let info = crate::wsl::resolve_info(name).unwrap();
    let root = crate::wsl::to_unc(name, &linux_root(&info.home));

    // Unique lesson folder, so repeated runs never see an old workspace.
    let course = "questify-wsl-checks";
    let lesson = format!(
        "ws-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_millis()
    );
    let course_root = tempfile::tempdir().unwrap();
    write(
        &course_root.path().to_path_buf(),
        &format!("{course}/lessons/{lesson}/starter/x.py"),
        "x",
    );
    let roots = vec![course_root.path().to_path_buf()];

    let out = ensure(&roots, &root, course, &lesson, "linux").unwrap();
    assert!(out.created, "first open creates the workspace");
    assert_eq!(out.files, ["x.py"]);
    let again = ensure(&roots, &root, course, &lesson, "linux").unwrap();
    assert!(!again.created, "second open leaves the workspace alone");

    // The atomic write lands on the Linux side with the full content (rename over the share).
    let dir = files::dir(&root, course, &lesson, "linux").unwrap();
    files::write_file(&dir, "x.py", "edited").unwrap();
    let text = files::read_file(&dir, "x.py").unwrap();
    assert_eq!(text.as_deref(), Some("edited"));

    // The poll watcher reports an edit made on the Linux side (Zed writing in the distro).
    let (tx, rx) = std::sync::mpsc::channel();
    let watcher = files::watch(&dir, true, move |c| tx.send(c).unwrap()).unwrap();
    let dir_linux = crate::wsl::to_linux(name, &dir).unwrap();
    crate::wsl::call(
        &[
            "-d",
            name.as_str(),
            "--exec",
            "/bin/sh",
            "-c",
            &format!("echo from-linux > '{dir_linux}/y.py'"),
        ],
        crate::wsl::CALL_TIMEOUT,
    )
    .unwrap();
    let change = rx
        .recv_timeout(Duration::from_secs(10))
        .expect("the poll watcher should report the edit");
    assert_eq!(change.path, "y.py");
    drop(watcher);

    // Cleanup: the checked folders live under the distro home's questify/workspace.
    let _ = fs::remove_dir_all(crate::wsl::to_unc(
        name,
        &format!(
            "{}/questify/workspace/{course}",
            info.home.trim_end_matches('/')
        ),
    ));
}
