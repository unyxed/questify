//! Hostile-name and link (symlink/junction) cases for `read_asset` (ADR 0016).

use super::assets_tests::{get, png, put};
use super::*;

#[test]
fn refuses_hostile_file_names() {
    let dir = tempfile::tempdir().unwrap();
    let b = dir.path();
    put(b, "t", "a.png", &png(8, 8));
    fs::write(b.join("themes").join("secret.png"), png(8, 8)).unwrap();
    let long = format!("{}.png", "x".repeat(64));
    let bad = [
        "../secret.png",
        "..\\secret.png",
        "..",
        "a..png",
        "sub/a.png",
        "sub\\a.png",
        "/etc/passwd.png",
        "C:\\x.png",
        "C:x.png",
        "a.png:stream",
        "a:b.png",
        "",
        ".png",
        "-a.png",
        "a b.png",
        "a.gif",
        "a.svg",
        "a",
        "a.png.exe",
        "nul.png",
        "NUL.png",
        "con.jpg",
        "com1.webp",
        "lpt9.png",
        "aux.tar.png",
        long.as_str(),
    ];
    for name in bad {
        assert!(get(b, "t", name).is_err(), "should refuse {name:?}");
    }
}

#[test]
fn refuses_hostile_theme_names() {
    let dir = tempfile::tempdir().unwrap();
    let b = dir.path();
    put(b, "t", "a.png", &png(8, 8));
    for theme in ["../t", "t/..", "a/b", "a\\b", "", "nul", "C:", "/abs"] {
        assert!(get(b, theme, "a.png").is_err(), "should refuse {theme:?}");
    }
}

#[cfg(unix)]
#[test]
fn refuses_a_symlinked_file() {
    let dir = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("secret.png"), png(8, 8)).unwrap();
    put(dir.path(), "t", "ok.png", &png(8, 8));
    let link = dir.path().join("themes/t/assets/link.png");
    std::os::unix::fs::symlink(outside.path().join("secret.png"), link).unwrap();
    assert!(get(dir.path(), "t", "link.png").is_err());
}

#[cfg(unix)]
#[test]
fn refuses_a_symlinked_assets_folder_or_theme_folder() {
    let dir = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("a.png"), png(8, 8)).unwrap();
    fs::create_dir_all(dir.path().join("themes/t")).unwrap();
    std::os::unix::fs::symlink(
        outside.path(),
        dir.path().join("themes").join("t").join("assets"),
    )
    .unwrap();
    assert!(get(dir.path(), "t", "a.png").is_err());
    std::os::unix::fs::symlink(outside.path(), dir.path().join("themes").join("u")).unwrap();
    assert!(get(dir.path(), "u", "a.png").is_err());
}

#[cfg(windows)]
fn junction(link: &Path, target: &Path) {
    let out = std::process::Command::new("cmd")
        .args(["/C", "mklink", "/J"])
        .arg(link)
        .arg(target)
        .output()
        .unwrap();
    assert!(out.status.success(), "mklink failed: {out:?}");
}

#[cfg(windows)]
#[test]
fn refuses_a_junctioned_assets_folder_or_theme_folder() {
    let dir = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("a.png"), png(8, 8)).unwrap();
    fs::create_dir_all(dir.path().join("themes/t")).unwrap();
    junction(
        &dir.path().join("themes").join("t").join("assets"),
        outside.path(),
    );
    assert!(get(dir.path(), "t", "a.png").is_err());
    junction(&dir.path().join("themes").join("u"), outside.path());
    assert!(get(dir.path(), "u", "a.png").is_err());
}

#[cfg(windows)]
#[test]
fn refuses_a_symlinked_file_when_this_machine_can_make_one() {
    let dir = tempfile::tempdir().unwrap();
    let outside = tempfile::tempdir().unwrap();
    fs::write(outside.path().join("secret.png"), png(8, 8)).unwrap();
    put(dir.path(), "t", "ok.png", &png(8, 8));
    let link = dir.path().join("themes/t/assets/link.png");
    if std::os::windows::fs::symlink_file(outside.path().join("secret.png"), link).is_err() {
        return; // creating symlinks needs a privilege this machine may not grant
    }
    assert!(get(dir.path(), "t", "link.png").is_err());
}
