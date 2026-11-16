//! Pure tests run everywhere; WSL-dependent tests are `#[ignore]`d and run by hand on a machine
//! with WSL (`cargo test -p questify --lib -- --ignored wsl`), per the roadmap note for M2.5:
//! the Linux-adapter checks need WSL and do not run in CI.

use std::path::Path;
use std::time::Duration;

use super::{
    decode_output, exec_argv, list_distros, parse_distros, resolve_info, to_linux, to_unc,
    DistroInfo, Keeper,
};

fn info() -> DistroInfo {
    DistroInfo {
        user: "mehrad".to_string(),
        shell: "/bin/bash".to_string(),
        home: "/home/mehrad".to_string(),
    }
}

#[test]
fn output_decodes_as_utf8_when_it_is_utf8() {
    assert_eq!(decode_output(b"Ubuntu-22.04\r\nDebian\n"), "Ubuntu-22.04\r\nDebian\n");
}

#[test]
fn output_decodes_as_utf16_when_utf8_is_rejected() {
    // "Arch\n" encoded as UTF-16LE, the default wsl.exe encoding before WSL_UTF8.
    let bytes: Vec<u8> = "Arch\n".encode_utf16().flat_map(u16::to_le_bytes).collect();
    assert_eq!(decode_output(&bytes), "Arch\n");
}

#[test]
fn distro_names_are_one_per_line_without_blanks() {
    assert_eq!(
        parse_distros("Arch\r\nUbuntu-22.04\r\n\r\nDebian\u{0}\r\n"),
        vec!["Arch", "Ubuntu-22.04", "Debian"]
    );
    assert!(parse_distros("").is_empty());
    assert!(parse_distros("\r\n\r\n").is_empty());
}

#[test]
fn unc_paths_are_built_from_parts_and_round_trip() {
    let unc = to_unc("Arch", "/home/mehrad/questify/workspace/a/01");
    assert!(unc.starts_with(to_unc("Arch", "")));
    assert!(unc.starts_with(Path::new(r"\\wsl.localhost\Arch")));
    assert_eq!(to_linux("Arch", &unc).unwrap(), "/home/mehrad/questify/workspace/a/01");
}

#[test]
fn the_share_root_translates_to_the_linux_root() {
    let root = to_unc("Arch", "");
    assert_eq!(to_linux("Arch", &root).unwrap(), "/");
}

#[test]
fn a_path_outside_the_share_is_refused() {
    assert!(to_linux("Arch", Path::new(r"C:\Users\mehrad")).is_err());
    assert!(to_linux("Arch", Path::new(r"\\wsl.localhost\Other\home\u")).is_err());
}

#[test]
fn a_linux_path_that_is_the_root_builds_the_share_root() {
    assert_eq!(to_unc("Arch", "/"), to_unc("Arch", ""));
}

#[test]
fn the_exec_argv_follows_the_approved_argument_safe_form() {
    let env = vec![
        ("QUESTIFY_RESULTS".to_string(), "/home/mehrad/.questify-results.xml".to_string()),
        ("PYTHONHASHSEED".to_string(), "0".to_string()),
    ];
    let argv = exec_argv(
        "Arch",
        &info(),
        "/home/mehrad/questify/tmp/run-1",
        20,
        &env,
        "python",
        &["-m".to_string(), "pytest".to_string()],
    );
    assert_eq!(
        argv,
        [
            "-d",
            "Arch",
            "--cd",
            "/home/mehrad/questify/tmp/run-1",
            "--exec",
            "/usr/bin/timeout",
            "-k",
            "2",
            "20",
            "/bin/bash",
            "-lc",
            "exec \"$@\"",
            "_",
            "/usr/bin/env",
            "QUESTIFY_RESULTS=/home/mehrad/.questify-results.xml",
            "PYTHONHASHSEED=0",
            "python",
            "-m",
            "pytest",
        ]
    );
}

#[test]
fn awkward_arguments_survive_verbatim() {
    // Nothing is interpolated: a `$`, `;` or space in an argument must reach the program as-is.
    let argv = exec_argv(
        "Arch",
        &info(),
        "/home/u",
        5,
        &[],
        "echo",
        &["a b;$HOME".to_string()],
    );
    assert_eq!(argv.last().unwrap(), "a b;$HOME");
    assert!(!argv.contains(&"sh".to_string()));
}

// The rest needs WSL and runs by hand on a developer machine (not in CI).

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn wsl_lists_the_installed_distros() {
    let distros = list_distros().expect("wsl.exe -l -q should work");
    assert!(!distros.is_empty(), "install a distro for the manual M2.5 checks");
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn the_distro_reports_user_shell_and_home() {
    let distros = list_distros().unwrap();
    let info = resolve_info(&distros[0]).expect("distro info should resolve");
    assert!(info.home.starts_with('/') && !info.home.starts_with("//"));
    assert!(info.shell.starts_with('/'));
    assert!(!info.user.is_empty());
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn a_command_runs_through_the_login_shell_form() {
    let distros = list_distros().unwrap();
    let info = resolve_info(&distros[0]).unwrap();
    let argv = exec_argv(
        &distros[0],
        &info,
        &info.home,
        20,
        &[],
        "uname",
        &["-s".to_string()],
    );
    let out = super::call(&argv, Duration::from_secs(30)).unwrap();
    assert!(out.status.success());
    let text = decode_output(&out.stdout);
    assert_eq!(text.trim(), "Linux");
}

#[test]
#[ignore = "needs WSL: run by hand on a developer machine"]
fn the_keeper_holds_the_distro_until_released() {
    let distros = list_distros().unwrap();
    let keeper = Keeper::default();
    keeper.acquire(&distros[0]).expect("acquire should start the distro");
    assert!(keeper.is_held(&distros[0]));
    keeper.acquire(&distros[0]).unwrap(); // a second holder is free
    keeper.release(&distros[0]);
    assert!(keeper.is_held(&distros[0])); // still one holder left
    keeper.release(&distros[0]);
    assert!(!keeper.is_held(&distros[0]));
    // Releasing below zero is harmless (a crashed lesson released twice).
    keeper.release(&distros[0]);
    assert!(!keeper.is_held(&distros[0]));
}
