//! Hostile-input suite for `read_asset` (ADR 0016). Case names mirror the shared contract list.

use super::*;
use std::io::Write;

const MAX: usize = 2 * 1024 * 1024;

pub(super) fn png(w: u32, h: u32) -> Vec<u8> {
    let mut v = b"\x89PNG\r\n\x1a\n".to_vec();
    v.extend_from_slice(&13u32.to_be_bytes());
    v.extend_from_slice(b"IHDR");
    v.extend_from_slice(&w.to_be_bytes());
    v.extend_from_slice(&h.to_be_bytes());
    v.extend_from_slice(&[8, 6, 0, 0, 0, 0, 0, 0, 0]);
    v
}

fn jpeg(w: u16, h: u16) -> Vec<u8> {
    let mut v = vec![0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x04, 0x4A, 0x46]; // SOI + APP0 (len 4)
    v.extend_from_slice(&[0xFF, 0xC0, 0x00, 0x0B, 0x08]);
    v.extend_from_slice(&h.to_be_bytes());
    v.extend_from_slice(&w.to_be_bytes());
    v.extend_from_slice(&[1, 1, 0x11, 0]);
    v
}

fn riff(chunk: &[u8; 4], payload: &[u8]) -> Vec<u8> {
    let mut v = b"RIFF".to_vec();
    v.extend_from_slice(&(payload.len() as u32 + 12).to_le_bytes());
    v.extend_from_slice(b"WEBP");
    v.extend_from_slice(chunk);
    v.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    v.extend_from_slice(payload);
    v
}

fn webp_vp8(w: u16, h: u16) -> Vec<u8> {
    let mut p = vec![0x10, 0, 0, 0x9d, 0x01, 0x2a];
    p.extend_from_slice(&w.to_le_bytes());
    p.extend_from_slice(&h.to_le_bytes());
    riff(b"VP8 ", &p)
}

fn webp_vp8l(w: u32, h: u32) -> Vec<u8> {
    let bits = (w - 1) | ((h - 1) << 14);
    let mut p = vec![0x2f];
    p.extend_from_slice(&bits.to_le_bytes());
    riff(b"VP8L", &p)
}

fn webp_vp8x(w: u32, h: u32) -> Vec<u8> {
    let mut p = vec![0, 0, 0, 0];
    p.extend_from_slice(&(w - 1).to_le_bytes()[..3]);
    p.extend_from_slice(&(h - 1).to_le_bytes()[..3]);
    riff(b"VP8X", &p)
}

pub(super) fn put(base: &Path, theme: &str, file: &str, bytes: &[u8]) {
    let dir = base.join("themes").join(theme).join("assets");
    fs::create_dir_all(&dir).unwrap();
    fs::File::create(dir.join(file))
        .unwrap()
        .write_all(bytes)
        .unwrap();
}

pub(super) fn get(base: &Path, theme: &str, file: &str) -> Result<Option<Vec<u8>>, String> {
    read_asset(base, theme, file)
}

#[test]
fn reads_a_valid_asset_of_each_type() {
    let dir = tempfile::tempdir().unwrap();
    let b = dir.path();
    let cases: Vec<(&str, Vec<u8>)> = vec![
        ("a.png", png(64, 64)),
        ("b.jpg", jpeg(64, 64)),
        ("c.jpeg", jpeg(4096, 4096)),
        ("d.webp", webp_vp8(64, 64)),
        ("e.WEBP", webp_vp8l(4096, 4096)),
        ("f.webp", webp_vp8x(4096, 4096)),
    ];
    for (name, bytes) in &cases {
        put(b, "t", name, bytes);
        assert_eq!(get(b, "t", name).unwrap().as_ref(), Some(bytes), "{name}");
    }
}

#[test]
fn missing_file_or_theme_is_none() {
    let dir = tempfile::tempdir().unwrap();
    assert_eq!(get(dir.path(), "t", "a.png").unwrap(), None);
    put(dir.path(), "t", "a.png", &png(8, 8));
    assert_eq!(get(dir.path(), "t", "b.png").unwrap(), None);
    assert_eq!(get(dir.path(), "other", "a.png").unwrap(), None);
}

#[test]
fn refuses_oversized_files() {
    let dir = tempfile::tempdir().unwrap();
    let mut ok = png(8, 8);
    ok.resize(MAX, 0);
    put(dir.path(), "t", "ok.png", &ok);
    assert!(get(dir.path(), "t", "ok.png").is_ok());
    let mut big = png(8, 8);
    big.resize(MAX + 1, 0);
    put(dir.path(), "t", "big.png", &big);
    assert!(get(dir.path(), "t", "big.png").is_err());
}

#[test]
fn refuses_wrong_magic_bytes() {
    let dir = tempfile::tempdir().unwrap();
    for (name, bytes) in [
        ("text.png", b"hello world, not an image".to_vec()),
        (
            "svg.png",
            b"<svg xmlns='http://www.w3.org/2000/svg'/>".to_vec(),
        ),
        ("empty.png", vec![]),
        ("short.jpg", vec![0xFF, 0xD8]),
        ("gif.webp", b"GIF89a\x01\x00\x01\x00".to_vec()),
        ("riff.webp", b"RIFF\0\0\0\0WAVEfmt ".to_vec()),
    ] {
        put(dir.path(), "t", name, &bytes);
        assert!(get(dir.path(), "t", name).is_err(), "should refuse {name}");
    }
}

#[test]
fn refuses_an_extension_that_does_not_match_the_content() {
    let dir = tempfile::tempdir().unwrap();
    put(dir.path(), "t", "p.jpg", &png(8, 8));
    put(dir.path(), "t", "j.png", &jpeg(8, 8));
    put(dir.path(), "t", "w.png", &webp_vp8(8, 8));
    put(dir.path(), "t", "p.webp", &png(8, 8));
    for name in ["p.jpg", "j.png", "w.png", "p.webp"] {
        assert!(get(dir.path(), "t", name).is_err(), "should refuse {name}");
    }
}

#[test]
fn refuses_a_folder_with_more_than_sixteen_files() {
    let dir = tempfile::tempdir().unwrap();
    for i in 0..16 {
        put(dir.path(), "t", &format!("f{i}.png"), &png(8, 8));
    }
    assert!(get(dir.path(), "t", "f0.png").is_ok());
    put(dir.path(), "t", "f16.png", &png(8, 8));
    assert!(get(dir.path(), "t", "f0.png").is_err());
}

#[test]
fn refuses_huge_dimensions() {
    let dir = tempfile::tempdir().unwrap();
    let cases = [
        ("w.png", png(4097, 10)),
        ("h.png", png(10, 4097)),
        ("z.png", png(0, 10)),
        ("w.jpg", jpeg(4097, 10)),
        ("h.jpg", jpeg(10, 4097)),
        ("a.webp", webp_vp8(16383, 10)),
        ("b.webp", webp_vp8l(4097, 10)),
        ("c.webp", webp_vp8l(10, 16384)),
        ("d.webp", webp_vp8x(4097, 10)),
        ("e.webp", webp_vp8x(10, 1 << 24)),
        ("truncated.png", png(8, 8)[..20].to_vec()),
        ("truncated.jpg", jpeg(8, 8)[..10].to_vec()),
    ];
    for (name, bytes) in cases {
        put(dir.path(), "t", name, &bytes);
        assert!(get(dir.path(), "t", name).is_err(), "should refuse {name}");
    }
}

#[test]
fn refuses_a_directory_named_like_an_image() {
    let dir = tempfile::tempdir().unwrap();
    put(dir.path(), "t", "x.png", &png(8, 8));
    fs::create_dir(dir.path().join("themes/t/assets/d.png")).unwrap();
    assert!(get(dir.path(), "t", "d.png").is_err());
}

#[test]
fn a_theme_folder_copied_to_another_base_works_unchanged() {
    let a = tempfile::tempdir().unwrap();
    let b = tempfile::tempdir().unwrap();
    put(a.path(), "t", "p.png", &png(32, 32));
    write(a.path(), Kind::Theme, "t", "flat").unwrap();
    fs::write(a.path().join("themes/t/theme.json"), "folder").unwrap();
    let from = a.path().join("themes/t");
    let to = b.path().join("themes/t");
    fs::create_dir_all(to.join("assets")).unwrap();
    fs::copy(from.join("theme.json"), to.join("theme.json")).unwrap();
    fs::copy(from.join("assets/p.png"), to.join("assets/p.png")).unwrap();
    assert_eq!(
        get(a.path(), "t", "p.png").unwrap(),
        get(b.path(), "t", "p.png").unwrap()
    );
    assert!(get(b.path(), "t", "p.png").unwrap().is_some());
    assert_eq!(
        read(b.path(), Kind::Theme, "t").unwrap().as_deref(),
        Some("folder")
    );
}
