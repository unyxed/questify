//! AI provider host runner (docs/spec/ai-providers.md, ADR 0011).
//!
//! Spawns AI CLI agents (claude, agy, codex, opencode) or executes HTTP calls in a confined
//! scratch directory (never learner workspace or repo), with process tree isolation and timeout.

#[cfg(test)]
mod tests;

use std::io::Read;
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::runner::tree;

pub const DEFAULT_TIMEOUT_SECONDS: u64 = 60;

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub struct AiMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct HostAiRequest {
    pub provider: String,
    pub system: Option<String>,
    pub messages: Vec<AiMessage>,
    pub purpose: String,
    pub max_output_tokens: Option<u32>,
    pub timeout_seconds: Option<u64>,
    pub response_format: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub struct HostAiResponse {
    pub text: String,
    pub provider: String,
    pub latency_ms: u64,
    pub prompt_tokens: Option<u32>,
    pub completion_tokens: Option<u32>,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
pub struct HostProviderStatus {
    pub available: bool,
    pub message: Option<String>,
    pub version: Option<String>,
}

/// Formats system prompt and messages into a combined string for CLI tools.
pub fn format_prompt(system: Option<&str>, messages: &[AiMessage]) -> String {
    let mut parts = Vec::new();
    if let Some(sys) = system {
        if !sys.trim().is_empty() {
            parts.push(format!("System:\n{sys}"));
        }
    }
    for m in messages {
        parts.push(format!("{}:\n{}", m.role, m.content));
    }
    parts.join("\n\n")
}

/// Returns the program name and arguments for a CLI provider.
pub fn cli_command_spec(provider: &str, prompt: &str) -> Result<(String, Vec<String>), String> {
    match provider {
        "claude_code_cli" => {
            let prog = if cfg!(windows) { "claude.exe" } else { "claude" };
            Ok((
                prog.to_string(),
                vec![
                    "-p".to_string(),
                    prompt.to_string(),
                    "--output-format".to_string(),
                    "json".to_string(),
                    "--no-session-persistence".to_string(),
                ],
            ))
        }
        "antigravity_cli" => {
            let prog = if cfg!(windows) { "agy.exe" } else { "agy" };
            Ok((
                prog.to_string(),
                vec![
                    "-p".to_string(),
                    prompt.to_string(),
                    "--output-format".to_string(),
                    "json".to_string(),
                    "--disable-slash-commands".to_string(),
                ],
            ))
        }
        "codex_cli" => {
            let prog = if cfg!(windows) { "codex.exe" } else { "codex" };
            Ok((
                prog.to_string(),
                vec!["exec".to_string(), prompt.to_string()],
            ))
        }
        "opencode_cli" => {
            let prog = if cfg!(windows) { "opencode.exe" } else { "opencode" };
            Ok((
                prog.to_string(),
                vec!["run".to_string(), prompt.to_string()],
            ))
        }
        other => Err(format!("unknown or unsupported CLI provider: {other}")),
    }
}

/// Parses JSON stdout produced by Claude Code (`claude -p --output-format json`).
pub fn parse_claude_output(stdout: &str, elapsed_ms: u64) -> Result<HostAiResponse, String> {
    let v: Value = serde_json::from_str(stdout.trim()).map_err(|e| {
        // If not valid JSON, treat raw text as output if not empty
        if !stdout.trim().is_empty() {
            return format!("raw:{stdout}");
        }
        format!("ProviderBadOutput: invalid json from Claude Code: {e}")
    })?;

    if let Some(true) = v.get("is_error").and_then(|e| e.as_bool()) {
        let err_msg = v
            .get("result")
            .and_then(|r| r.as_str())
            .unwrap_or("Claude Code reported an error");
        return Err(format!("ProviderRefused: {err_msg}"));
    }

    let text = v
        .get("result")
        .and_then(|r| r.as_str())
        .unwrap_or("")
        .to_string();

    let latency_ms = v
        .get("duration_ms")
        .and_then(|d| d.as_u64())
        .unwrap_or(elapsed_ms);

    let prompt_tokens = v
        .get("usage")
        .and_then(|u| u.get("input_tokens"))
        .and_then(|t| t.as_u64())
        .map(|t| t as u32);

    let completion_tokens = v
        .get("usage")
        .and_then(|u| u.get("output_tokens"))
        .and_then(|t| t.as_u64())
        .map(|t| t as u32);

    Ok(HostAiResponse {
        text,
        provider: "claude_code_cli".to_string(),
        latency_ms,
        prompt_tokens,
        completion_tokens,
    })
}

/// Parses JSON stdout produced by Antigravity CLI (`agy -p --output-format json`).
pub fn parse_agy_output(stdout: &str, elapsed_ms: u64) -> Result<HostAiResponse, String> {
    let v: Value = serde_json::from_str(stdout.trim())
        .map_err(|e| format!("ProviderBadOutput: invalid json from agy: {e}"))?;

    let status = v.get("status").and_then(|s| s.as_str()).unwrap_or("");
    if status != "SUCCESS" && !status.is_empty() {
        let err_msg = v
            .get("response")
            .and_then(|r| r.as_str())
            .unwrap_or("Antigravity CLI reported failure");
        return Err(format!("ProviderRefused: {err_msg}"));
    }

    let text = v
        .get("response")
        .and_then(|r| r.as_str())
        .unwrap_or("")
        .to_string();

    let latency_ms = v
        .get("duration_seconds")
        .and_then(|d| d.as_f64())
        .map(|s| (s * 1000.0) as u64)
        .unwrap_or(elapsed_ms);

    let prompt_tokens = v
        .get("usage")
        .and_then(|u| u.get("input_tokens"))
        .and_then(|t| t.as_u64())
        .map(|t| t as u32);

    let completion_tokens = v
        .get("usage")
        .and_then(|u| u.get("output_tokens"))
        .and_then(|t| t.as_u64())
        .map(|t| t as u32);

    Ok(HostAiResponse {
        text,
        provider: "antigravity_cli".to_string(),
        latency_ms,
        prompt_tokens,
        completion_tokens,
    })
}

/// Runs a completion request cancellably.
pub fn complete(req: &HostAiRequest, cancel: &AtomicBool) -> Result<HostAiResponse, String> {
    if cancel.load(Ordering::SeqCst) {
        return Err("ProviderCancelled".to_string());
    }

    let prompt = format_prompt(req.system.as_deref(), &req.messages);
    let (program, args) = cli_command_spec(&req.provider, &prompt)?;

    let timeout_secs = req.timeout_seconds.unwrap_or(DEFAULT_TIMEOUT_SECONDS);
    let scratch_dir = tempfile::Builder::new()
        .prefix("questify-ai-")
        .tempdir()
        .map_err(|e| format!("cannot create scratch directory: {e}"))?;

    let mut command = Command::new(&program);
    command
        .args(&args)
        .current_dir(scratch_dir.path())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    tree::prepare(&mut command);

    let started = Instant::now();
    let mut child = match command.spawn() {
        Ok(c) => c,
        Err(e) => {
            return Err(format!(
                "ProviderUnavailable: could not execute '{program}': {e}"
            ));
        }
    };
    let tree = tree::Tree::attach(&child);

    let deadline = started + Duration::from_secs(timeout_secs);
    loop {
        if cancel.load(Ordering::SeqCst) {
            tree.kill();
            let _ = child.wait();
            return Err("ProviderCancelled".to_string());
        }

        match child.try_wait() {
            Ok(Some(status)) => {
                let elapsed_ms = started.elapsed().as_millis() as u64;
                let mut stdout_buf = String::new();
                let mut stderr_buf = String::new();
                if let Some(mut out) = child.stdout.take() {
                    let _ = out.read_to_string(&mut stdout_buf);
                }
                if let Some(mut err) = child.stderr.take() {
                    let _ = err.read_to_string(&mut stderr_buf);
                }

                if req.provider == "claude_code_cli" {
                    match parse_claude_output(&stdout_buf, elapsed_ms) {
                        Ok(res) => return Ok(res),
                        Err(e) if e.starts_with("raw:") => {
                            let raw_text = e.trim_start_matches("raw:").to_string();
                            return Ok(HostAiResponse {
                                text: raw_text,
                                provider: req.provider.clone(),
                                latency_ms: elapsed_ms,
                                prompt_tokens: None,
                                completion_tokens: None,
                            });
                        }
                        Err(e) => return Err(e),
                    }
                } else if req.provider == "antigravity_cli" {
                    return parse_agy_output(&stdout_buf, elapsed_ms);
                } else {
                    if !status.success() {
                        return Err(format!(
                            "ProviderRefused: process exited with code {:?}: {}",
                            status.code(),
                            stderr_buf
                        ));
                    }
                    return Ok(HostAiResponse {
                        text: stdout_buf,
                        provider: req.provider.clone(),
                        latency_ms: elapsed_ms,
                        prompt_tokens: None,
                        completion_tokens: None,
                    });
                }
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    tree.kill();
                    let _ = child.wait();
                    return Err(format!(
                        "ProviderTimeout: request exceeded {timeout_secs}s timeout"
                    ));
                }
                thread::sleep(Duration::from_millis(25));
            }
            Err(e) => {
                tree.kill();
                let _ = child.wait();
                return Err(format!("ProviderUnavailable: wait error: {e}"));
            }
        }
    }
}

/// Checks if a provider CLI is installed and responsive.
pub fn check(provider: &str) -> HostProviderStatus {
    let (prog, args) = match provider {
        "claude_code_cli" => {
            let p = if cfg!(windows) { "claude.exe" } else { "claude" };
            (p, vec!["--version"])
        }
        "antigravity_cli" => {
            let p = if cfg!(windows) { "agy.exe" } else { "agy" };
            (p, vec!["--version"])
        }
        "codex_cli" => {
            let p = if cfg!(windows) { "codex.exe" } else { "codex" };
            (p, vec!["--version"])
        }
        "opencode_cli" => {
            let p = if cfg!(windows) { "opencode.exe" } else { "opencode" };
            (p, vec!["--version"])
        }
        _ => {
            return HostProviderStatus {
                available: false,
                message: Some(format!("Unknown provider '{provider}'")),
                version: None,
            };
        }
    };

    let mut command = Command::new(prog);
    command
        .args(&args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    tree::prepare(&mut command);

    match command.output() {
        Ok(out) if out.status.success() => {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            HostProviderStatus {
                available: true,
                message: None,
                version: if ver.is_empty() { None } else { Some(ver) },
            }
        }
        Ok(out) => {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            HostProviderStatus {
                available: false,
                message: Some(if err.is_empty() {
                    format!("Exited with code {:?}", out.status.code())
                } else {
                    err
                }),
                version: None,
            }
        }
        Err(e) => HostProviderStatus {
            available: false,
            message: Some(format!("Could not execute '{prog}': {e}")),
            version: None,
        },
    }
}
