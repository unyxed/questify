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
fn only_the_host_target_exists_until_m2_5() {
    let f = fixture();
    let err = ensure(&f.roots, &f.space, "alpha", "01", "linux").unwrap_err();
    assert!(err.contains("linux"), "{err}");
    assert!(ensure(&f.roots, &f.space, "alpha", "01", "bogus").is_err());
    assert!(!f.space.join("alpha").exists());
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
