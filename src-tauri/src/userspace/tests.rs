use super::*;
use std::sync::mpsc;
use std::time::Duration;

fn defaults() -> Vec<DefaultFile> {
    vec![
        DefaultFile {
            kind: Kind::Settings,
            name: "settings".into(),
            content: "{}".into(),
        },
        DefaultFile {
            kind: Kind::Theme,
            name: "default-dark".into(),
            content: "dark".into(),
        },
        DefaultFile {
            kind: Kind::Layout,
            name: "study".into(),
            content: "study".into(),
        },
    ]
}

#[test]
fn rejects_names_that_could_escape_the_folder() {
    let base = Path::new("base");
    for bad in [
        "",
        "../x",
        "a/b",
        "a\\b",
        "-leading",
        "has space",
        &"x".repeat(65),
        "dot.json",
    ] {
        assert!(
            file_path(base, Kind::Theme, bad).is_err(),
            "should reject {bad:?}"
        );
    }
    assert!(file_path(base, Kind::Theme, "My_theme-2").is_ok());
}

#[test]
fn rejects_windows_reserved_device_names_in_any_case() {
    let base = Path::new("base");
    for bad in [
        "con", "CON", "Nul", "aux", "prn", "com1", "COM9", "lpt1", "Lpt9",
    ] {
        assert!(
            file_path(base, Kind::Theme, bad).is_err(),
            "should reject {bad:?}"
        );
    }
    // Names that merely start with a reserved word are fine.
    assert!(file_path(base, Kind::Theme, "console").is_ok());
    assert!(file_path(base, Kind::Theme, "com10").is_ok());
}

#[test]
fn ensure_defaults_leaves_no_temp_files() {
    let dir = tempfile::tempdir().unwrap();
    ensure_defaults(dir.path(), &defaults()).unwrap();
    let mut leftovers = Vec::new();
    for sub in ["themes", "layouts", ""] {
        for entry in fs::read_dir(dir.path().join(sub)).unwrap().flatten() {
            if entry.file_name().to_string_lossy().ends_with(".tmp") {
                leftovers.push(entry.path());
            }
        }
    }
    assert!(
        leftovers.is_empty(),
        "temp files left behind: {leftovers:?}"
    );
}

#[test]
fn maps_kinds_to_the_documented_layout() {
    let base = Path::new("base");
    assert_eq!(
        file_path(base, Kind::Settings, "settings").unwrap(),
        base.join("settings.json")
    );
    assert_eq!(
        file_path(base, Kind::Theme, "a").unwrap(),
        base.join("themes").join("a.json")
    );
    assert_eq!(
        file_path(base, Kind::Layout, "b").unwrap(),
        base.join("layouts").join("b.json")
    );
}

#[test]
fn maps_event_paths_back_to_changes_and_ignores_everything_else() {
    let base = Path::new("base");
    let theme = base.join("themes").join("dark.json");
    assert_eq!(
        change_from_path(base, &theme),
        Some(Change {
            kind: Kind::Theme,
            name: "dark".into()
        })
    );
    assert_eq!(
        change_from_path(base, &base.join("settings.json")),
        Some(Change {
            kind: Kind::Settings,
            name: "settings".into()
        })
    );
    assert_eq!(
        change_from_path(base, &base.join("themes").join("dark.json.tmp")),
        None
    );
    assert_eq!(
        change_from_path(base, &base.join("themes").join("..").join("x.json")),
        None
    );
    assert_eq!(
        change_from_path(base, &base.join("mods").join("m.json")),
        None
    );
    assert_eq!(
        change_from_path(base, Path::new("elsewhere/settings.json")),
        None
    );
}

#[test]
fn first_run_creates_the_defaults_and_never_overwrites_an_edited_file() {
    let dir = tempfile::tempdir().unwrap();
    ensure_defaults(dir.path(), &defaults()).unwrap();
    assert_eq!(
        read(dir.path(), Kind::Theme, "default-dark")
            .unwrap()
            .as_deref(),
        Some("dark")
    );

    write(
        dir.path(),
        Kind::Theme,
        "default-dark",
        "edited by the owner",
    )
    .unwrap();
    ensure_defaults(dir.path(), &defaults()).unwrap();
    assert_eq!(
        read(dir.path(), Kind::Theme, "default-dark")
            .unwrap()
            .as_deref(),
        Some("edited by the owner")
    );
}

#[test]
fn reading_a_missing_file_is_none_not_an_error() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(read(dir.path(), Kind::Layout, "nope").unwrap(), None);
}

#[test]
fn write_replaces_atomically_and_leaves_no_temp_file() {
    let dir = tempfile::tempdir().unwrap();
    write(dir.path(), Kind::Settings, "settings", "one").unwrap();
    write(dir.path(), Kind::Settings, "settings", "two").unwrap();
    assert_eq!(
        read(dir.path(), Kind::Settings, "settings")
            .unwrap()
            .as_deref(),
        Some("two")
    );
    let leftovers: Vec<_> = fs::read_dir(dir.path())
        .unwrap()
        .filter_map(Result::ok)
        .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
        .collect();
    assert!(
        leftovers.is_empty(),
        "temp files left behind: {leftovers:?}"
    );
}

#[test]
fn watcher_reports_an_edit_made_by_another_program() {
    let dir = tempfile::tempdir().unwrap();
    ensure_defaults(dir.path(), &defaults()).unwrap();
    let (tx, rx) = mpsc::channel();
    let _watcher = watch(dir.path(), move |c| {
        let _ = tx.send(c);
    })
    .unwrap();

    // An editor saving the file: plain write, not through our own write().
    fs::write(
        file_path(dir.path(), Kind::Theme, "default-dark").unwrap(),
        "changed",
    )
    .unwrap();

    let expected = Change {
        kind: Kind::Theme,
        name: "default-dark".into(),
    };
    let deadline = Duration::from_secs(5);
    let mut seen = false;
    while let Ok(change) = rx.recv_timeout(deadline) {
        if change == expected {
            seen = true;
            break;
        }
    }
    assert!(
        seen,
        "no change event for the edited theme within {deadline:?}"
    );
}
