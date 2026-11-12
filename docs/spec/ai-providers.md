# AI providers

AI is optional. The app calls it through one port, so the owner can use Claude Code, Codex, opencode, an API key, or a local model.

## Port

```ts
interface AIProvider {
  name: string
  capabilities: { streaming: boolean; jsonOutput: boolean; maxContextHint?: number }
  complete(req: AIRequest): Promise<AIResponse>
  stream?(req: AIRequest): AsyncIterable<string>   // optional; falls back to complete()
  check(): Promise<ProviderStatus>                  // cheap "is this usable" call for Settings
}
```

`AIRequest`: `system: str`, `messages: list[Message]`, `purpose: hint | maker | roadmap | teach_back | review`, `max_output_tokens`, `timeout_s`, `response_format: text | json` with a zod schema when json.
`AIResponse`: `text`, `parsed` (optional), `usage` (optional), `provider`, `latency_ms`.
Errors: `ProviderUnavailable`, `ProviderTimeout`, `ProviderRefused`, `ProviderBadOutput`. The UI shows friendly messages and offers authored fallbacks.

## Adapters

| Adapter | How it runs | Covers |
|---|---|---|
| `claude_code_cli` | headless `claude -p "<prompt>"` with JSON output, run as a subprocess by the Rust host | the owner's default |
| `codex_cli` | headless `codex exec "<prompt>"` | Codex |
| `opencode_cli` | `opencode run "<prompt>"` | opencode, and any model it is configured for |
| `openai_compat_http` | HTTP to a configurable `base_url` using the OpenAI-style chat API | OpenAI, OpenRouter, Ollama, LM Studio, llama.cpp servers, other compatible endpoints (local models) |
| `anthropic_http` | HTTP to Anthropic's API | Claude via API key |

Verify each CLI's current flags and output format when implementing the adapter, and encode them in one place per adapter with a contract test. CLI adapters pass the prompt via stdin or an argument list (no shell), set `cwd` to a scratch directory (not the repo or the learner workspace unless the purpose requires files), and restrict tools where the CLI supports it (hints and teach-back need no tool use).

## Configuration (`config.toml`)

The `[ai]` table below is planned. The config schema (version 1, `docs/architecture.md`) rejects unknown keys, so these keys are added to the schema in roadmap M5 (M5.2 onward); do not write them to `config.toml` before then.

```toml
[ai]
provider = "claude_code_cli"          # or codex_cli | opencode_cli | openai_compat_http | anthropic_http | none
timeout_seconds = 60

[ai.openai_compat_http]
base_url = "http://localhost:11434/v1"
model = "qwen2.5-coder:7b"
api_key_env = "OPENAI_API_KEY"         # name of the env var; the key itself is never stored

[ai.anthropic_http]
model = "claude-sonnet-5-5"
api_key_env = "ANTHROPIC_API_KEY"
```

Secrets only via environment variables. Never log prompts together with credentials; log prompt sizes and purposes, not full prompts, unless debug logging is on.

## Contract tests

A shared parametrized test suite runs against every adapter: simple completion, JSON output parse, timeout handling, unavailable tool, and cancellation. Adapters that need a real tool are marked `@pytest.mark.live` and skipped by default; recorded-fixture variants run in CI.

## Cost and rate awareness

CLI adapters may consume the owner's plan usage. Keep prompts small: hints send only the allowlisted context. Settings shows the active provider and a "calls this session" counter. A per-session call cap (default 50) prevents runaway loops, configurable.

## Fallback behavior

No provider or provider error: authored hints still work; course maker and AI roadmap are disabled with a clear explanation and how to configure.
