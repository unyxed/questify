//! First-run install of a theme that ships as a folder (`theme.json` plus images, ADR 0016).
//! Every image passes the same rules as `read_asset`, and the folder is built beside the final
//! place and renamed into it, so a refused default leaves nothing behind.

use std::fs;
use std::path::Path;

use super::assets::{validate_asset, MAX_THEME_FILES};
use super::{valid_name, DefaultFile};

fn sextet(c: u8) -> Option<u32> {
    match c {
        b'A'..=b'Z' => Some(u32::from(c - b'A')),
        b'a'..=b'z' => Some(u32::from(c - b'a') + 26),
        b'0'..=b'9' => Some(u32::from(c - b'0') + 52),
        b'+' => Some(62),
        b'/' => Some(63),
        _ => None,
    }
}

/// Standard base64 (padding optional). Small on purpose: avoids a dependency for a few KB.
fn decode_base64(text: &str) -> Result<Vec<u8>, String> {
    let digits = text.trim_end_matches('=').as_bytes();
    let mut out = Vec::with_capacity(digits.len() * 3 / 4);
    let (mut acc, mut bits) = (0u32, 0u32);
    for &c in digits {
        acc = ((acc << 6) | sextet(c).ok_or("default asset is not valid base64")?) & 0xFFFF;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(u8::try_from((acc >> bits) & 0xFF).map_err(|e| e.to_string())?);
        }
    }
    Ok(out)
}

/// Installs `themes/<name>/` from a default, unless the user already has that theme (folder or flat file).
pub(super) fn install_theme_folder(base: &Path, f: &DefaultFile) -> Result<(), String> {
    if !valid_name(&f.name) {
        return Err(format!("invalid file name \"{}\"", f.name));
    }
    let themes = base.join("themes");
    let target = themes.join(&f.name);
    if fs::symlink_metadata(&target).is_ok() || themes.join(format!("{}.json", f.name)).exists() {
        return Ok(());
    }
    if f.assets.len() > MAX_THEME_FILES {
        return Err("a theme default may hold at most 16 images".into());
    }
    let mut decoded: Vec<(&str, Vec<u8>)> = Vec::new();
    for a in &f.assets {
        let bytes = decode_base64(&a.base64)?;
        validate_asset(&a.file, &bytes)?;
        if decoded.iter().any(|(name, _)| *name == a.file) {
            return Err(format!("duplicate default asset \"{}\"", a.file));
        }
        decoded.push((a.file.as_str(), bytes));
    }
    // The leading dot makes the name invalid as a theme, so the watcher ignores the staging folder.
    let staging = themes.join(format!(".{}.staging", f.name));
    let _ = fs::remove_dir_all(&staging);
    let built = (|| {
        fs::create_dir_all(staging.join("assets")).map_err(|e| e.to_string())?;
        fs::write(staging.join("theme.json"), &f.content).map_err(|e| e.to_string())?;
        for (name, bytes) in &decoded {
            fs::write(staging.join("assets").join(name), bytes).map_err(|e| e.to_string())?;
        }
        fs::rename(&staging, &target).map_err(|e| e.to_string())
    })();
    if built.is_err() {
        let _ = fs::remove_dir_all(&staging);
    }
    built
}
