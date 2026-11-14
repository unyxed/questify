//! Hostile-input suite for theme-folder defaults (`ensure_defaults` with assets, ADR 0016).

use super::*;

const B64_PNG: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42GPQ0DH5DwACkAGIrUDE0wAAAABJRU5ErkJggg==";

fn themed(assets: Vec<(&str, &str)>) -> Vec<DefaultFile> {
    vec![DefaultFile {
        kind: Kind::Theme,
        name: "studio".into(),
        content: "{\"x\":1}".into(),
        assets: assets
            .into_iter()
            .map(|(file, base64)| DefaultAsset {
                file: file.into(),
                base64: base64.into(),
            })
            .collect(),
    }]
}

fn left_nothing(base: &Path) -> bool {
    !base.join("themes").join("studio").exists()
        && !base.join("themes").join(".studio.staging").exists()
}

fn encode(bytes: &[u8]) -> String {
    const T: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let n = chunk
            .iter()
            .enumerate()
            .fold(0u32, |a, (i, &b)| a | (u32::from(b) << (16 - 8 * i)));
        for i in 0..=chunk.len() {
            out.push(T[((n >> (18 - 6 * i)) & 63) as usize] as char);
        }
    }
    out
}

#[test]
fn installs_a_theme_folder_that_reads_back() {
    let dir = tempfile::tempdir().unwrap();
    ensure_defaults(dir.path(), &themed(vec![("portrait.png", B64_PNG)])).unwrap();
    assert_eq!(
        read(dir.path(), Kind::Theme, "studio").unwrap().as_deref(),
        Some("{\"x\":1}")
    );
    let bytes = read_asset(dir.path(), "studio", "portrait.png")
        .unwrap()
        .unwrap();
    assert!(bytes.starts_with(b"\x89PNG"));
    assert!(!dir.path().join("themes").join(".studio.staging").exists());
    // Running again changes nothing and does not fail.
    ensure_defaults(dir.path(), &themed(vec![("portrait.png", B64_PNG)])).unwrap();
}

#[test]
fn an_existing_folder_or_flat_theme_is_left_untouched() {
    let dir = tempfile::tempdir().unwrap();
    let folder = dir.path().join("themes").join("studio");
    fs::create_dir_all(&folder).unwrap();
    fs::write(folder.join("theme.json"), "mine").unwrap();
    ensure_defaults(dir.path(), &themed(vec![("portrait.png", B64_PNG)])).unwrap();
    assert_eq!(
        fs::read_to_string(folder.join("theme.json")).unwrap(),
        "mine"
    );
    assert!(!folder.join("assets").exists());

    let other = tempfile::tempdir().unwrap();
    fs::create_dir_all(other.path().join("themes")).unwrap();
    fs::write(other.path().join("themes").join("studio.json"), "flat").unwrap();
    ensure_defaults(other.path(), &themed(vec![("portrait.png", B64_PNG)])).unwrap();
    assert!(!other.path().join("themes").join("studio").exists());
}

#[test]
fn refuses_hostile_defaults_and_leaves_no_folder() {
    let mut big = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0\x01\0\0\0\x01".to_vec();
    big.resize(2 * 1024 * 1024 + 1, 0);
    let big64 = encode(&big);
    let text64 = encode(b"this is not an image at all");
    let jpeg64 = encode(&[0xFF, 0xD8, 0xFF, 0xC0, 0, 11, 8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
    let huge64 = {
        let mut v = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR".to_vec();
        v.extend_from_slice(&5000u32.to_be_bytes());
        v.extend_from_slice(&10u32.to_be_bytes());
        encode(&v)
    };
    let cases: Vec<(&str, &str)> = vec![
        ("../evil.png", B64_PNG),
        ("a/b.png", B64_PNG),
        ("/abs.png", B64_PNG),
        ("C:a.png", B64_PNG),
        ("con.png", B64_PNG),
        ("a..png", B64_PNG),
        ("a.gif", B64_PNG),
        ("big.png", &big64),
        ("huge.png", &huge64),
        ("text.png", &text64),
        ("a.png", &jpeg64),
        ("a.png", "!!!not base64!!!"),
        ("a.jpg", B64_PNG),
    ];
    for (file, data) in cases {
        let dir = tempfile::tempdir().unwrap();
        let r = ensure_defaults(dir.path(), &themed(vec![("ok.png", B64_PNG), (file, data)]));
        assert!(r.is_err(), "should refuse {file}");
        assert!(left_nothing(dir.path()), "left files for {file}");
    }
}

#[test]
fn refuses_more_than_sixteen_and_duplicate_images() {
    let names: Vec<String> = (0..17).map(|i| format!("f{i}.png")).collect();
    let dir = tempfile::tempdir().unwrap();
    let r = ensure_defaults(
        dir.path(),
        &themed(names.iter().map(|f| (f.as_str(), B64_PNG)).collect()),
    );
    assert!(r.is_err() && left_nothing(dir.path()));
    let dir = tempfile::tempdir().unwrap();
    let r = ensure_defaults(
        dir.path(),
        &themed(vec![("a.png", B64_PNG), ("a.png", B64_PNG)]),
    );
    assert!(r.is_err() && left_nothing(dir.path()));
}

#[test]
fn assets_on_a_non_theme_default_are_refused() {
    let dir = tempfile::tempdir().unwrap();
    let files = vec![DefaultFile {
        kind: Kind::Layout,
        name: "study".into(),
        content: "x".into(),
        assets: vec![DefaultAsset {
            file: "a.png".into(),
            base64: B64_PNG.into(),
        }],
    }];
    assert!(ensure_defaults(dir.path(), &files).is_err());
}

#[test]
fn read_refusals_carry_a_reason_code() {
    let dir = tempfile::tempdir().unwrap();
    let err = read_asset(dir.path(), "t", "../x.png").unwrap_err();
    assert!(err.starts_with("asset-refused:bad-name:"), "{err}");
}
