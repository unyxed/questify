use super::{
    check, cli_command_spec, format_prompt, parse_agy_output, parse_claude_output, AiMessage,
};

#[test]
fn format_prompt_combines_system_and_messages() {
    let messages = vec![
        AiMessage {
            role: "user".to_string(),
            content: "Hello tutor".to_string(),
        },
        AiMessage {
            role: "assistant".to_string(),
            content: "Hello learner".to_string(),
        },
    ];
    let prompt = format_prompt(Some("You are a patient tutor."), &messages);
    assert!(prompt.starts_with("System:\nYou are a patient tutor."));
    assert!(prompt.contains("user:\nHello tutor"));
    assert!(prompt.contains("assistant:\nHello learner"));
}

#[test]
fn format_prompt_without_system_includes_only_messages() {
    let messages = vec![AiMessage {
        role: "user".to_string(),
        content: "Only user prompt".to_string(),
    }];
    let prompt = format_prompt(None, &messages);
    assert_eq!(prompt, "user:\nOnly user prompt");
}

#[test]
fn cli_command_spec_builds_correct_arguments_for_claude() {
    let (prog, args) = cli_command_spec("claude_code_cli", "test prompt").unwrap();
    if cfg!(windows) {
        assert_eq!(prog, "claude.exe");
    } else {
        assert_eq!(prog, "claude");
    }
    assert_eq!(
        args,
        vec![
            "-p",
            "test prompt",
            "--output-format",
            "json",
            "--no-session-persistence"
        ]
    );
}

#[test]
fn cli_command_spec_builds_correct_arguments_for_antigravity() {
    let (prog, args) = cli_command_spec("antigravity_cli", "test prompt").unwrap();
    if cfg!(windows) {
        assert_eq!(prog, "agy.exe");
    } else {
        assert_eq!(prog, "agy");
    }
    assert_eq!(
        args,
        vec![
            "-p",
            "test prompt",
            "--output-format",
            "json",
            "--disable-slash-commands"
        ]
    );
}

#[test]
fn parse_claude_output_success() {
    let json = r#"{
        "type": "result",
        "result": "Consider using list.copy() or slicing.",
        "duration_ms": 1250,
        "is_error": false,
        "usage": {
            "input_tokens": 150,
            "output_tokens": 40
        }
    }"#;
    let res = parse_claude_output(json, 2000).unwrap();
    assert_eq!(res.text, "Consider using list.copy() or slicing.");
    assert_eq!(res.provider, "claude_code_cli");
    assert_eq!(res.latency_ms, 1250);
    assert_eq!(res.prompt_tokens, Some(150));
    assert_eq!(res.completion_tokens, Some(40));
}

#[test]
fn parse_claude_output_error_maps_to_provider_refused() {
    let json = r#"{
        "type": "result",
        "result": "Payment is past due",
        "is_error": true,
        "api_error_status": 403
    }"#;
    let err = parse_claude_output(json, 1000).unwrap_err();
    assert!(err.starts_with("ProviderRefused: Payment is past due"));
}

#[test]
fn parse_agy_output_success() {
    let json = r#"{
        "status": "SUCCESS",
        "response": "Here is a hint for lists.",
        "duration_seconds": 1.5,
        "usage": {
            "input_tokens": 200,
            "output_tokens": 25
        }
    }"#;
    let res = parse_agy_output(json, 2000).unwrap();
    assert_eq!(res.text, "Here is a hint for lists.");
    assert_eq!(res.provider, "antigravity_cli");
    assert_eq!(res.latency_ms, 1500);
    assert_eq!(res.prompt_tokens, Some(200));
    assert_eq!(res.completion_tokens, Some(25));
}

#[test]
fn cli_command_spec_builds_correct_arguments_for_codex_and_opencode() {
    let (prog_codex, args_codex) = cli_command_spec("codex_cli", "test prompt").unwrap();
    if cfg!(windows) {
        assert_eq!(prog_codex, "codex.exe");
    } else {
        assert_eq!(prog_codex, "codex");
    }
    assert_eq!(args_codex, vec!["exec", "test prompt"]);

    let (prog_open, args_open) = cli_command_spec("opencode_cli", "test prompt").unwrap();
    if cfg!(windows) {
        assert_eq!(prog_open, "opencode.exe");
    } else {
        assert_eq!(prog_open, "opencode");
    }
    assert_eq!(args_open, vec!["run", "test prompt"]);
}

#[test]
fn check_returns_status_for_known_providers() {
    let status = check("claude_code_cli");
    if status.available {
        assert!(status.version.is_some());
    } else {
        assert!(status.message.is_some());
    }

    let unknown = check("non_existent_provider");
    assert!(!unknown.available);
    assert!(unknown.message.unwrap().contains("Unknown provider"));

    let anthropic = check("anthropic_http");
    if std::env::var("ANTHROPIC_API_KEY").map(|k| !k.is_empty()).unwrap_or(false) {
        assert!(anthropic.available);
    } else {
        assert!(!anthropic.available);
        assert!(anthropic.message.unwrap().contains("ANTHROPIC_API_KEY"));
    }
}

#[test]
fn complete_http_anthropic_refuses_when_api_key_missing() {
    use super::{complete_http_anthropic, HostAiRequest, HostAnthropicConfig};
    let req = HostAiRequest {
        provider: "anthropic_http".to_string(),
        system: None,
        messages: vec![AiMessage {
            role: "user".to_string(),
            content: "hi".to_string(),
        }],
        purpose: "hint".to_string(),
        max_output_tokens: None,
        timeout_seconds: None,
        response_format: None,
        openai_config: None,
        anthropic_config: None,
    };
    let cfg = HostAnthropicConfig {
        model: Some("claude-sonnet-5-5".to_string()),
        api_key_env: Some("DEFINITELY_NON_EXISTENT_API_KEY_12345".to_string()),
    };
    let err = complete_http_anthropic(&req, Some(&cfg), 5).unwrap_err();
    assert!(err.contains("ProviderRefused"));
    assert!(err.contains("DEFINITELY_NON_EXISTENT_API_KEY_12345"));
}
