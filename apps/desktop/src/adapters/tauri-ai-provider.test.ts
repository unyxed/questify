import { domain, type ports } from "@questify/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]): unknown => invoke(...args),
}));

import { createTauriAIProvider } from "./tauri-ai-provider";

beforeEach(() => {
  invoke.mockReset();
});

describe("TauriAIProvider", () => {
  it("complete sends formatted request to host command and returns response", async () => {
    invoke.mockResolvedValueOnce({
      text: "You should copy the list before mutating it.",
      provider: "claude_code_cli",
      latency_ms: 850,
      prompt_tokens: 120,
      completion_tokens: 25,
    });

    const provider = createTauriAIProvider("claude_code_cli");
    const req: ports.AIRequest = {
      system: "Act as a tutor",
      messages: [{ role: "user", content: "How to copy a list?" }],
      purpose: "hint",
      timeoutSeconds: 30,
    };

    const res = await provider.complete(req);
    expect(invoke).toHaveBeenCalled();
    const [command, payload] = invoke.mock.calls[0] as [
      string,
      { request: Record<string, unknown> },
    ];
    expect(command).toBe("ai_complete");
    expect(payload.request.provider).toBe("claude_code_cli");
    expect(payload.request.system).toBe("Act as a tutor");
    expect(payload.request.purpose).toBe("hint");
    expect(payload.request.timeout_seconds).toBe(30);
    expect(res.text).toBe("You should copy the list before mutating it.");
    expect(res.provider).toBe("claude_code_cli");
    expect(res.latencyMs).toBe(850);
    expect(res.usage).toEqual({
      promptTokens: 120,
      completionTokens: 25,
    });
  });

  it("complete parses JSON output when responseFormat is json", async () => {
    invoke.mockResolvedValueOnce({
      text: '{"hint":"Use list slice [:]"}',
      provider: "claude_code_cli",
      latency_ms: 500,
    });

    const provider = createTauriAIProvider("claude_code_cli");
    const res = await provider.complete({
      messages: [{ role: "user", content: "Give hint as json" }],
      purpose: "hint",
      responseFormat: { type: "json" },
    });

    expect(res.parsed).toEqual({ hint: "Use list slice [:]" });
  });

  it("forwards openaiConfig, anthropicConfig and default timeout in options", async () => {
    invoke.mockResolvedValueOnce({
      text: "OpenAI response",
      provider: "openai_compat_http",
      latency_ms: 300,
    });

    const provider = createTauriAIProvider("openai_compat_http", {
      openaiConfig: {
        base_url: "http://localhost:11434/v1",
        model: "qwen2.5-coder:7b",
        api_key_env: "OPENAI_API_KEY",
      },
      timeoutSeconds: 45,
    });

    await provider.complete({
      messages: [{ role: "user", content: "hello" }],
      purpose: "hint",
    });

    expect(invoke).toHaveBeenCalled();
    const [command, payload] = invoke.mock.calls[0] as [
      string,
      { request: Record<string, unknown> },
    ];
    expect(command).toBe("ai_complete");
    expect(payload.request.provider).toBe("openai_compat_http");
    expect(payload.request.timeout_seconds).toBe(45);
    expect(payload.request.openai_config).toEqual({
      base_url: "http://localhost:11434/v1",
      model: "qwen2.5-coder:7b",
      api_key_env: "OPENAI_API_KEY",
    });
  });

  it("maps host timeout error to ProviderTimeoutError", async () => {
    invoke.mockRejectedValueOnce("ProviderTimeout: request exceeded 30s timeout");

    const provider = createTauriAIProvider("claude_code_cli");
    await expect(
      provider.complete({
        messages: [{ role: "user", content: "hi" }],
        purpose: "hint",
        timeoutSeconds: 30,
      }),
    ).rejects.toBeInstanceOf(domain.ProviderTimeoutError);
  });

  it("maps host refusal error to ProviderRefusedError", async () => {
    invoke.mockRejectedValueOnce("ProviderRefused: subscription payment required");

    const provider = createTauriAIProvider("claude_code_cli");
    await expect(
      provider.complete({
        messages: [{ role: "user", content: "hi" }],
        purpose: "hint",
      }),
    ).rejects.toBeInstanceOf(domain.ProviderRefusedError);
  });

  it("check returns availability and version from host", async () => {
    invoke.mockResolvedValueOnce({
      available: true,
      version: "2.1.325",
    });

    const provider = createTauriAIProvider("claude_code_cli");
    const status = await provider.check();
    expect(status.available).toBe(true);
    expect(status.version).toBe("2.1.325");
  });
});

const ADAPTERS = [
  "claude_code_cli",
  "antigravity_cli",
  "codex_cli",
  "opencode_cli",
  "openai_compat_http",
  "anthropic_http",
] as const;

describe.each(ADAPTERS)("AIProvider contract: %s", (name) => {
  it("exposes non-empty name and boolean capabilities", () => {
    const provider = createTauriAIProvider(name);
    expect(provider.name).toBe(name);
    expect(typeof provider.capabilities.streaming).toBe("boolean");
    expect(typeof provider.capabilities.jsonOutput).toBe("boolean");
  });

  it("complete returns valid text, provider name, and non-negative latencyMs", async () => {
    invoke.mockResolvedValueOnce({
      text: "Advice here",
      provider: name,
      latency_ms: 150,
    });
    const provider = createTauriAIProvider(name);
    const res = await provider.complete({
      messages: [{ role: "user", content: "hi" }],
      purpose: "hint",
    });
    expect(res.text).toBe("Advice here");
    expect(res.provider).toBe(name);
    expect(res.latencyMs).toBe(150);
  });

  it("supports json response format when capability is present", async () => {
    invoke.mockResolvedValueOnce({
      text: '{"hint":"test"}',
      provider: name,
      latency_ms: 100,
    });
    const provider = createTauriAIProvider(name);
    const res = await provider.complete({
      messages: [{ role: "user", content: "json hint" }],
      purpose: "hint",
      responseFormat: { type: "json" },
    });
    expect(res.parsed).toEqual({ hint: "test" });
  });

  it("check returns availability status", async () => {
    invoke.mockResolvedValueOnce({ available: true, version: "1.0.0" });
    const provider = createTauriAIProvider(name);
    const status = await provider.check();
    expect(status.available).toBe(true);
    expect(status.version).toBe("1.0.0");
  });
});
