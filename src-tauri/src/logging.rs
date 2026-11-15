//! Application log: a rotating file in the OS log folder (daily files, the last five kept), mirrored
//! to the terminal in debug builds. The UI writes through `write`; panics are logged too.

use std::path::Path;

use tracing::Subscriber;
use tracing_appender::rolling::{RollingFileAppender, Rotation};
use tracing_subscriber::{fmt, prelude::*, reload, EnvFilter, Registry};

/// Lets `log_set_level` change the level after `config.toml` has been read.
pub type LevelHandle = reload::Handle<EnvFilter, Registry>;

/// Our own targets (`questify_lib`, `ui`) log at `level`; every dependency stays at `warn`.
pub fn filter_for(level: &str) -> Result<EnvFilter, String> {
    match level {
        "debug" | "info" | "warn" | "error" => Ok(EnvFilter::new(format!(
            "warn,questify_lib={level},ui={level}"
        ))),
        other => Err(format!("unknown log level \"{other}\"")),
    }
}

/// Builds the subscriber (file always, terminal optionally) starting at `info`.
pub fn build(
    log_dir: &Path,
    mirror_to_terminal: bool,
) -> Result<(impl Subscriber + Send + Sync + 'static, LevelHandle), String> {
    let (filter, handle) = reload::Layer::new(filter_for("info")?);
    let file = RollingFileAppender::builder()
        .rotation(Rotation::DAILY)
        .filename_prefix("questify")
        .filename_suffix("log")
        .max_log_files(5)
        .build(log_dir)
        .map_err(|e| format!("cannot open the log file in {}: {e}", log_dir.display()))?;
    let file_layer = fmt::layer().with_ansi(false).with_writer(file);
    let terminal_layer = mirror_to_terminal.then(|| fmt::layer().with_writer(std::io::stderr));
    let subscriber = Registry::default()
        .with(filter)
        .with(file_layer)
        .with(terminal_layer);
    Ok((subscriber, handle))
}

/// Starts logging for the whole process and routes panics into the log.
pub fn init(log_dir: &Path, mirror_to_terminal: bool) -> Result<LevelHandle, String> {
    let (subscriber, handle) = build(log_dir, mirror_to_terminal)?;
    tracing::subscriber::set_global_default(subscriber).map_err(|e| e.to_string())?;
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        tracing::error!(target: "questify_lib::panic", "panic: {info}");
        previous(info);
    }));
    Ok(handle)
}

pub fn set_level(handle: &LevelHandle, level: &str) -> Result<(), String> {
    handle.reload(filter_for(level)?).map_err(|e| e.to_string())
}

const MAX_UI_MESSAGE_CHARS: usize = 4_000;

/// UI text is untrusted input to the log: control characters (newlines, escape codes) are shown
/// escaped so one call is always one line, and very long text is cut.
fn sanitize(message: &str) -> String {
    let mut out = String::new();
    for c in message.chars().take(MAX_UI_MESSAGE_CHARS) {
        if c.is_control() {
            out.extend(c.escape_default());
        } else {
            out.push(c);
        }
    }
    if message.chars().count() > MAX_UI_MESSAGE_CHARS {
        out.push_str(" ...(truncated)");
    }
    out
}

/// A line from the UI (target `ui`).
pub fn write(level: &str, message: &str) {
    let message = sanitize(message);
    match level {
        "debug" => tracing::debug!(target: "ui", "{message}"),
        "warn" => tracing::warn!(target: "ui", "{message}"),
        "error" => tracing::error!(target: "ui", "{message}"),
        _ => tracing::info!(target: "ui", "{message}"),
    }
}

/// Reads the newest log file from `log_dir` and returns at most `max_lines` recent lines.
pub fn read_recent(log_dir: &Path, max_lines: usize) -> Result<Vec<String>, String> {
    if !log_dir.is_dir() {
        return Ok(Vec::new());
    }

    let mut log_files = Vec::new();
    if let Ok(entries) = std::fs::read_dir(log_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_file() {
                let name = entry.file_name().to_string_lossy().into_owned();
                if name.starts_with("questify") && name.ends_with(".log") {
                    log_files.push(path);
                }
            }
        }
    }

    if log_files.is_empty() {
        return Ok(Vec::new());
    }

    log_files.sort();
    let newest = &log_files[log_files.len() - 1];

    let content = std::fs::read_to_string(newest).map_err(|e| e.to_string())?;
    let lines: Vec<String> = content.lines().map(|s| s.to_string()).collect();
    let count = lines.len();
    if count <= max_lines {
        Ok(lines)
    } else {
        Ok(lines[count - max_lines..].to_vec())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn log_text(dir: &Path) -> String {
        let mut text = String::new();
        for entry in fs::read_dir(dir).unwrap().flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with("questify") && name.ends_with(".log") {
                text.push_str(&fs::read_to_string(entry.path()).unwrap());
            }
        }
        text
    }

    #[test]
    fn a_logged_line_lands_in_a_daily_log_file_with_level_and_message() {
        let dir = tempfile::tempdir().unwrap();
        let (subscriber, _handle) = build(dir.path(), false).unwrap();
        tracing::subscriber::with_default(subscriber, || {
            tracing::info!("questify started");
        });
        let text = log_text(dir.path());
        assert!(text.contains("INFO"), "log was: {text}");
        assert!(text.contains("questify started"), "log was: {text}");
    }

    #[test]
    fn ui_lines_are_tagged_and_levels_are_respected_until_changed() {
        let dir = tempfile::tempdir().unwrap();
        let (subscriber, handle) = build(dir.path(), false).unwrap();
        tracing::subscriber::with_default(subscriber, || {
            write("debug", "hidden at info");
            write("warn", "shown warning");
            set_level(&handle, "debug").unwrap();
            write("debug", "shown at debug");
        });
        let text = log_text(dir.path());
        assert!(!text.contains("hidden at info"), "log was: {text}");
        assert!(text.contains("shown warning"), "log was: {text}");
        assert!(text.contains("shown at debug"), "log was: {text}");
        assert!(
            text.contains("ui:"),
            "ui lines should carry the ui target: {text}"
        );
    }

    #[test]
    fn dependencies_stay_quiet_below_warn() {
        let dir = tempfile::tempdir().unwrap();
        let (subscriber, _handle) = build(dir.path(), false).unwrap();
        tracing::subscriber::with_default(subscriber, || {
            tracing::info!(target: "hyper", "chatty dependency");
            tracing::warn!(target: "hyper", "dependency warning");
        });
        let text = log_text(dir.path());
        assert!(!text.contains("chatty dependency"), "log was: {text}");
        assert!(text.contains("dependency warning"), "log was: {text}");
    }

    #[test]
    fn ui_text_cannot_forge_log_lines_or_inject_escape_codes() {
        let dir = tempfile::tempdir().unwrap();
        let (subscriber, _handle) = build(dir.path(), false).unwrap();
        tracing::subscriber::with_default(subscriber, || {
            write(
                "info",
                "real\n2026-01-01T00:00:00Z ERROR ui: forged line\u{1b}[31m",
            );
        });
        let text = log_text(dir.path());
        assert_eq!(
            text.lines().count(),
            1,
            "one call must be one line: {text:?}"
        );
        assert!(!text.contains('\u{1b}'), "escape code leaked: {text:?}");
        assert!(
            text.contains("forged line"),
            "text should still be readable: {text:?}"
        );
    }

    #[test]
    fn very_long_ui_text_is_truncated() {
        let dir = tempfile::tempdir().unwrap();
        let (subscriber, _handle) = build(dir.path(), false).unwrap();
        tracing::subscriber::with_default(subscriber, || {
            write("info", &"x".repeat(100_000));
        });
        let text = log_text(dir.path());
        assert!(text.len() < 5_000, "log line was {} bytes", text.len());
        assert!(
            text.contains("truncated"),
            "should say it was cut: {text:.200}"
        );
    }

    #[test]
    fn rejects_unknown_levels() {
        assert!(filter_for("loud").is_err());
        assert!(filter_for("debug").is_ok());
    }

    #[test]
    fn read_recent_returns_latest_lines_and_handles_missing_dir() {
        let dir = tempfile::tempdir().unwrap();
        assert_eq!(
            read_recent(&dir.path().join("missing"), 10).unwrap(),
            Vec::<String>::new()
        );

        let log_file = dir.path().join("questify.2026-11-15.log");
        std::fs::write(&log_file, "line1\nline2\nline3\nline4\n").unwrap();

        let all = read_recent(dir.path(), 10).unwrap();
        assert_eq!(all, vec!["line1", "line2", "line3", "line4"]);

        let recent2 = read_recent(dir.path(), 2).unwrap();
        assert_eq!(recent2, vec!["line3", "line4"]);
    }
}
