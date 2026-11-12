//! Mirrors the shared CourseRepo contract (packages/cli/src/course-repo.contract.ts).

use super::*;

/// Builds `<root>/<course>/<path>` files from the same fixture the TypeScript contract uses.
fn fixture() -> (tempfile::TempDir, Vec<PathBuf>) {
    let dir = tempfile::tempdir().unwrap();
    let files: [(&str, String); 7] = [
        ("alpha/course.toml", "a".into()),
        ("alpha/lessons/01/lesson.toml", "l1".into()),
        ("alpha/lessons/01/starter/x.py", "x".into()),
        ("alpha/lessons/01/starter/sub/y.py", "y".into()),
        ("alpha/lessons/02/lesson.toml", "l2".into()),
        ("alpha/big.txt", "x".repeat(1_000_001)),
        ("beta/course.toml", "b".into()),
    ];
    for (rel, text) in files {
        let path = rel
            .split('/')
            .fold(dir.path().to_path_buf(), |p, s| p.join(s));
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }
    let roots = vec![dir.path().to_path_buf()];
    (dir, roots)
}

#[test]
fn lists_course_folders_sorted() {
    let (_dir, roots) = fixture();
    assert_eq!(list_course_folders(&roots), ["alpha", "beta"]);
}

#[test]
fn lists_subfolders_sorted_and_nothing_for_a_missing_one() {
    let (_dir, roots) = fixture();
    assert_eq!(list_dirs(&roots, "alpha", "lessons").unwrap(), ["01", "02"]);
    assert!(list_dirs(&roots, "alpha", "nope").unwrap().is_empty());
    assert!(list_dirs(&roots, "missing-course", "lessons")
        .unwrap()
        .is_empty());
}

#[test]
fn lists_files_recursively_as_relative_paths_sorted() {
    let (_dir, roots) = fixture();
    assert_eq!(
        list_files(&roots, "alpha", "lessons/01/starter").unwrap(),
        ["sub/y.py", "x.py"]
    );
    assert!(list_files(&roots, "alpha", "nope").unwrap().is_empty());
}

#[test]
fn reads_text_and_returns_none_for_missing_or_a_directory() {
    let (_dir, roots) = fixture();
    assert_eq!(
        read_text(&roots, "alpha", "course.toml")
            .unwrap()
            .as_deref(),
        Some("a")
    );
    assert_eq!(
        read_text(&roots, "alpha", "lessons/01/starter/sub/y.py")
            .unwrap()
            .as_deref(),
        Some("y")
    );
    assert_eq!(read_text(&roots, "alpha", "nope.toml").unwrap(), None);
    assert_eq!(read_text(&roots, "alpha", "lessons").unwrap(), None);
    assert_eq!(
        read_text(&roots, "missing-course", "course.toml").unwrap(),
        None
    );
}

#[test]
fn refuses_files_larger_than_one_megabyte() {
    let (_dir, roots) = fixture();
    assert!(read_text(&roots, "alpha", "big.txt").is_err());
}

#[test]
fn refuses_unsafe_paths_everywhere() {
    let (_dir, roots) = fixture();
    for bad in [
        "../beta/course.toml",
        "/etc/passwd",
        "a\\b",
        "C:/x",
        "lessons//x",
        "lessons/./x",
    ] {
        assert!(read_text(&roots, "alpha", bad).is_err(), "readText {bad:?}");
        assert!(
            list_files(&roots, "alpha", bad).is_err(),
            "listFiles {bad:?}"
        );
        assert!(list_dirs(&roots, "alpha", bad).is_err(), "listDirs {bad:?}");
    }
}

#[test]
fn refuses_unsafe_course_folder_names() {
    let (_dir, roots) = fixture();
    for bad in ["../beta", "a/b", "", ".."] {
        assert!(
            read_text(&roots, bad, "course.toml").is_err(),
            "readText {bad:?}"
        );
        assert!(list_files(&roots, bad, "").is_err(), "listFiles {bad:?}");
        assert!(list_dirs(&roots, bad, "").is_err(), "listDirs {bad:?}");
    }
}

#[test]
fn merges_several_roots_and_the_first_wins_a_clash() {
    let a = tempfile::tempdir().unwrap();
    let b = tempfile::tempdir().unwrap();
    for (root, course, text) in [
        (&a, "one", "from a"),
        (&a, "two", "from a"),
        (&b, "one", "from b"),
        (&b, "three", "from b"),
    ] {
        fs::create_dir_all(root.path().join(course)).unwrap();
        fs::write(root.path().join(course).join("course.toml"), text).unwrap();
    }
    let roots = vec![a.path().to_path_buf(), b.path().to_path_buf()];
    assert_eq!(list_course_folders(&roots), ["one", "three", "two"]);
    assert_eq!(
        read_text(&roots, "one", "course.toml").unwrap().as_deref(),
        Some("from a")
    );
    assert_eq!(
        read_text(&roots, "three", "course.toml")
            .unwrap()
            .as_deref(),
        Some("from b")
    );
}

#[test]
fn a_missing_root_is_an_empty_library() {
    let missing = vec![std::env::temp_dir().join("questify-no-such-root-xyz")];
    assert!(list_course_folders(&missing).is_empty());
}

#[test]
fn refuses_text_that_is_not_utf8() {
    let (dir, roots) = fixture();
    fs::write(dir.path().join("alpha").join("bin.dat"), [0xff, 0xfe, 0xfd]).unwrap();
    let err = read_text(&roots, "alpha", "bin.dat").unwrap_err();
    assert!(err.contains("UTF-8"), "{err}");
}

#[cfg(unix)]
#[test]
fn does_not_follow_a_symlink_out_of_the_course() {
    let (dir, roots) = fixture();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("secret.txt"), "secret").unwrap();
    std::os::unix::fs::symlink(outside.path(), dir.path().join("alpha").join("link")).unwrap();
    assert!(read_text(&roots, "alpha", "link/secret.txt").is_err());
    assert!(list_files(&roots, "alpha", "link").is_err());
}

#[test]
fn expands_the_home_folder_in_configured_roots() {
    let home = Path::new("home-dir");
    assert_eq!(expand_home("~", home), home);
    assert_eq!(expand_home("~/courses", home), home.join("courses"));
    assert_eq!(expand_home("~\\courses", home), home.join("courses"));
    assert_eq!(
        expand_home("/abs/courses", home),
        PathBuf::from("/abs/courses")
    );
    assert_eq!(
        default_roots(home),
        vec![home.join("questify").join("courses")]
    );
}

#[test]
fn path_rules_match_the_typescript_ones() {
    for ok in [
        "",
        "course.toml",
        "lessons/01-grow/lesson.toml",
        "a/b.c/d-e_f",
    ] {
        assert!(safe_rel(ok), "{ok:?}");
    }
    for bad in [
        "../x", "a/../b", "a/./b", "/abs", "a/", "a//b", "a\\b", "C:/x", "c:x", "f.txt:s",
        "a\u{0}b", "a\nb",
    ] {
        assert!(!safe_rel(bad), "{bad:?}");
    }
    assert!(safe_course("hello-lists"));
    assert!(!safe_course("") && !safe_course("a/b") && !safe_course(".."));
}

#[test]
fn path_rules_also_refuse_windows_devices_and_aliases() {
    for ok in [".gitignore", "console.log", "com10", "lessons/nullable"] {
        assert!(safe_rel(ok), "{ok:?}");
    }
    assert!(
        safe_rel(&"😀".repeat(200)),
        "200 characters are allowed however they are counted"
    );
    for bad in [
        "CON",
        "con",
        "lessons/01/NUL",
        "aux.txt",
        "COM1.log",
        "lpt9",
        "Prn.x.y",
        " nul ",
        "name.",
        "name ",
        "lessons/x./y",
        "lessons/x /y",
        "a$b",
        "x\u{7f}",
        "x\u{85}",
    ] {
        assert!(!safe_rel(bad), "{bad:?}");
    }
}

#[test]
fn a_device_name_is_refused_before_anything_is_opened() {
    let (_dir, roots) = fixture();
    for bad in ["CON", "lessons/01/NUL", "aux.txt"] {
        assert!(read_text(&roots, "alpha", bad).is_err(), "readText {bad:?}");
    }
}

#[test]
fn a_listing_is_capped_at_two_thousand_files() {
    let (dir, roots) = fixture();
    let many = dir.path().join("alpha").join("many");
    fs::create_dir_all(&many).unwrap();
    for i in 0..2_100 {
        fs::write(many.join(format!("f{i}.txt")), "x").unwrap();
    }
    assert_eq!(
        list_files(&roots, "alpha", "many").unwrap().len(),
        MAX_LISTED_FILES
    );
}

#[cfg(windows)]
#[test]
fn does_not_follow_a_junction_out_of_the_course() {
    let (dir, roots) = fixture();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("secret.txt"), "secret").unwrap();
    let link = dir.path().join("alpha").join("link");
    let status = std::process::Command::new("cmd")
        .args(["/C", "mklink", "/J"])
        .arg(&link)
        .arg(outside.path())
        .output()
        .unwrap();
    assert!(status.status.success(), "mklink failed: {status:?}");
    assert!(read_text(&roots, "alpha", "link/secret.txt").is_err());
    assert!(list_files(&roots, "alpha", "link").is_err());
}

#[test]
fn roots_from_config_must_be_absolute_or_start_with_the_home_folder() {
    let home = if cfg!(windows) {
        Path::new(r"C:\Users\me")
    } else {
        Path::new("/home/me")
    };
    assert_eq!(validate_roots(&[], home).unwrap(), default_roots(home));
    let ok = validate_roots(&["~/courses".to_string()], home).unwrap();
    assert_eq!(ok, vec![home.join("courses")]);
    let abs = if cfg!(windows) {
        "D:/courses"
    } else {
        "/srv/courses"
    };
    assert_eq!(
        validate_roots(&[abs.to_string()], home).unwrap(),
        vec![PathBuf::from(abs)]
    );
    for bad in ["", "  ", "courses", "./courses", "../courses"] {
        assert!(validate_roots(&[bad.to_string()], home).is_err(), "{bad:?}");
    }
}
