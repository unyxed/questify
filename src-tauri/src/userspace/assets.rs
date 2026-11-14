//! Read-only access to one image of one theme folder (ADR 0016). Hostile-input safe: the name is
//! a plain file name, nothing may be a link, and the content must really be a small PNG, JPEG or
//! WebP. Image headers are parsed by hand to avoid a decoder dependency.

use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::path::Path;

use super::{valid_name, RESERVED_NAMES};

const MAX_BYTES: u64 = 2 * 1024 * 1024;
const MAX_FILES: usize = 16;
const MAX_SIDE: u32 = 4096;

/// A refusal the UI can map back to a reason: `asset-refused:<reason>:<plain text>`. The reasons
/// are the core `ThemeAssetRefusalReason` values.
fn refuse(reason: &str, text: &str) -> String {
    format!("asset-refused:{reason}:{text}")
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Format {
    Png,
    Jpeg,
    Webp,
}

fn format_of_extension(ext: &str) -> Option<Format> {
    match ext.to_ascii_lowercase().as_str() {
        "png" => Some(Format::Png),
        "jpg" | "jpeg" => Some(Format::Jpeg),
        "webp" => Some(Format::Webp),
        _ => None,
    }
}

/// `[A-Za-z0-9][A-Za-z0-9_.-]{0,63}` with an allowed extension, no `..`, no device name.
fn valid_file_name(file: &str) -> Option<Format> {
    let mut chars = file.chars();
    let ok = matches!(chars.next(), Some(c) if c.is_ascii_alphanumeric())
        && file.len() <= 64
        && chars.all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-'))
        && !file.contains("..");
    if !ok {
        return None;
    }
    // Windows treats `nul.png` and `nul.tar.png` as the device: check the part before the first dot.
    let base = file.split('.').next().unwrap_or("");
    if RESERVED_NAMES.contains(&base.to_ascii_uppercase().as_str()) {
        return None;
    }
    format_of_extension(file.rsplit_once('.')?.1)
}

/// True for symlinks and, on Windows, any reparse point (junctions, mount points).
fn is_link(meta: &fs::Metadata) -> bool {
    meta.file_type().is_symlink() || is_reparse_point(meta)
}

#[cfg(windows)]
fn is_reparse_point(meta: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
fn is_reparse_point(_meta: &fs::Metadata) -> bool {
    false
}

/// `Ok(None)` when absent, `Err` when it is a link or not a directory.
fn plain_dir(path: &Path) -> Result<Option<()>, String> {
    match fs::symlink_metadata(path) {
        Ok(m) if is_link(&m) => Err("asset path must not contain links".into()),
        Ok(m) if m.is_dir() => Ok(Some(())),
        Ok(_) => Err("asset path is not a folder".into()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn be16(b: &[u8], at: usize) -> Option<u32> {
    Some(u32::from(u16::from_be_bytes(
        b.get(at..at + 2)?.try_into().ok()?,
    )))
}

fn le(b: &[u8], at: usize, n: usize) -> Option<u32> {
    let s = b.get(at..at + n)?;
    Some(s.iter().rev().fold(0, |acc, &x| (acc << 8) | u32::from(x)))
}

fn png_size(b: &[u8]) -> Option<(u32, u32)> {
    if b.get(..8)? != b"\x89PNG\r\n\x1a\n" || b.get(12..16)? != b"IHDR" {
        return None;
    }
    let be32 = |at: usize| Some(u32::from_be_bytes(b.get(at..at + 4)?.try_into().ok()?));
    Some((be32(16)?, be32(20)?))
}

fn jpeg_size(b: &[u8]) -> Option<(u32, u32)> {
    if b.get(..3)? != [0xFF, 0xD8, 0xFF] {
        return None;
    }
    let mut i = 2;
    loop {
        while *b.get(i)? != 0xFF {
            i += 1;
        }
        while *b.get(i)? == 0xFF {
            i += 1;
        }
        let marker = *b.get(i)?;
        i += 1;
        match marker {
            0x01 | 0xD0..=0xD8 => continue, // standalone markers
            0xD9 | 0xDA => return None,     // end of image / scan before any frame header
            0xC0..=0xCF if !matches!(marker, 0xC4 | 0xC8 | 0xCC) => {
                return Some((be16(b, i + 5)?, be16(b, i + 3)?));
            }
            _ => i += usize::try_from(be16(b, i)?).ok()?,
        }
    }
}

fn webp_size(b: &[u8]) -> Option<(u32, u32)> {
    if b.get(..4)? != b"RIFF" || b.get(8..12)? != b"WEBP" {
        return None;
    }
    let data = 20; // first chunk payload
    match b.get(12..16)? {
        b"VP8 " if b.get(data + 3..data + 6)? == [0x9d, 0x01, 0x2a] => {
            Some((le(b, data + 6, 2)? & 0x3fff, le(b, data + 8, 2)? & 0x3fff))
        }
        b"VP8L" if *b.get(data)? == 0x2f => {
            let bits = le(b, data + 1, 4)?;
            Some(((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1))
        }
        b"VP8X" => Some((le(b, data + 4, 3)? + 1, le(b, data + 7, 3)? + 1)),
        _ => None,
    }
}

fn check_image(bytes: &[u8], expected: Format) -> Result<(), String> {
    let (format, size) = if bytes.starts_with(b"\x89PNG") {
        (Format::Png, png_size(bytes))
    } else if bytes.starts_with(&[0xFF, 0xD8]) {
        (Format::Jpeg, jpeg_size(bytes))
    } else if bytes.starts_with(b"RIFF") {
        (Format::Webp, webp_size(bytes))
    } else {
        return Err(refuse(
            "wrong-type",
            "asset is not a PNG, JPEG or WebP image",
        ));
    };
    if format != expected {
        return Err(refuse(
            "wrong-type",
            "asset content does not match its file extension",
        ));
    }
    let (w, h) = size.ok_or_else(|| refuse("wrong-type", "asset image header is unreadable"))?;
    if w == 0 || h == 0 || w > MAX_SIDE || h > MAX_SIDE {
        return Err(refuse(
            "too-big-dimensions",
            &format!("asset image must be 1 to {MAX_SIDE} px per side, got {w}x{h}"),
        ));
    }
    Ok(())
}

/// Bytes of `themes/<theme>/assets/<file>`, or `None` when the theme, folder or file is missing.
pub fn read_asset(base: &Path, theme: &str, file: &str) -> Result<Option<Vec<u8>>, String> {
    if !valid_name(theme) {
        return Err(refuse(
            "bad-name",
            &format!("invalid theme name \"{theme}\""),
        ));
    }
    let expected = valid_file_name(file)
        .ok_or_else(|| refuse("bad-name", &format!("invalid asset name \"{file}\"")))?;
    let themes = base.join("themes");
    let theme_dir = themes.join(theme);
    let assets = theme_dir.join("assets");
    // Every folder on the way is checked without following links.
    for dir in [&themes, &theme_dir, &assets] {
        if plain_dir(dir)?.is_none() {
            return Ok(None);
        }
    }
    let path = assets.join(file);
    let meta = match fs::symlink_metadata(&path) {
        Ok(m) => m,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    if is_link(&meta) {
        return Err("asset must not be a link".into());
    }
    if !meta.is_file() {
        return Err("asset is not a regular file".into());
    }
    let entries = fs::read_dir(&assets)
        .map_err(|e| e.to_string())?
        .take(MAX_THEME_FILES + 1)
        .count();
    if entries > MAX_FILES {
        return Err(refuse(
            "too-many-files",
            &format!("theme assets folder holds more than {MAX_FILES} files"),
        ));
    }
    // The checked path is the one read: it must still resolve inside the assets folder.
    let real = path.canonicalize().map_err(|e| e.to_string())?;
    let real_assets = assets.canonicalize().map_err(|e| e.to_string())?;
    if real.parent() != Some(real_assets.as_path()) {
        return Err("asset resolves outside the assets folder".into());
    }
    let mut bytes = Vec::new();
    File::open(&real)
        .map_err(|e| e.to_string())?
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(refuse("too-large", "asset is larger than 2 MB"));
    }
    check_image(&bytes, expected)?;
    Ok(Some(bytes))
}

/// The rules a bundled default asset must pass before it is written (same as for reading one).
pub(super) fn validate_asset(file: &str, bytes: &[u8]) -> Result<(), String> {
    let expected = valid_file_name(file)
        .ok_or_else(|| refuse("bad-name", &format!("invalid asset name \"{file}\"")))?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err(refuse("too-large", "asset is larger than 2 MB"));
    }
    check_image(bytes, expected)
}

/// Most files a theme folder may hold.
pub(super) const MAX_THEME_FILES: usize = MAX_FILES;
