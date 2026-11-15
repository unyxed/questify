import { domain, type ports } from "@questify/core";
import { invoke } from "@tauri-apps/api/core";

interface HostOpenAiConfig {
  base_url?: string | undefined;
  model?: string | undefined;
  api_key_env?: string | undefined;
}

interface HostAnthropicConfig {
  model?: string | undefined;
  api_key_env?: string | undefined;
}

interface HostAiRequest {
  provider: string;
  system?: string;
  messages: readonly { role: string; content: string }[];
  purpose: string;
  max_output_tokens?: number;
  timeout_seconds?: number;
  response_format?: string;
  openai_config?: HostOpenAiConfig;
  anthropic_config?: HostAnthropicConfig;
}

interface HostAiResponse {
  text: string;
  provider: string;
  latency_ms: number;
  prompt_tokens?: number;
  completion_tokens?: number;
}

interface HostProviderStatus {
  available: boolean;
  message?: string;
  version?: string;
}

let aiCounter = 0;

export interface TauriAIProviderOptions {
  readonly openaiConfig?:
    | {
        readonly base_url?: string | undefined;
        readonly model?: string | undefined;
        readonly api_key_env?: string | undefined;
      }
    | undefined;
  readonly anthropicConfig?:
    | {
        readonly model?: string | undefined;
        readonly api_key_env?: string | undefined;
      }
    | undefined;
  readonly timeoutSeconds?: number | undefined;
}

/**
 * Creates an AIProvider backed by the Rust host (Tauri command).
 * Executes CLI subprocesses (claude_code_cli, antigravity_cli, codex_cli, opencode_cli)
 * or HTTP adapters (openai_compat_http, anthropic_http) safely.
 */
export function createTauriAIProvider(
  providerName: string,
  options?: TauriAIProviderOptions,
): ports.AIProvider {
  return {
    name: providerName,
    capabilities: {
      streaming: false,
      jsonOutput: true,
    },

    async complete(req: ports.AIRequest): Promise<ports.AIResponse> {
      aiCounter += 1;
      const reqId = `ai-${String(Date.now())}-${String(aiCounter)}`;

      const hostRequest: HostAiRequest = {
        provider: providerName,
        messages: req.messages,
        purpose: req.purpose,
        ...(req.system !== undefined ? { system: req.system } : {}),
        ...(req.maxOutputTokens !== undefined ? { max_output_tokens: req.maxOutputTokens } : {}),
        ...(req.timeoutSeconds !== undefined
          ? { timeout_seconds: req.timeoutSeconds }
          : options?.timeoutSeconds !== undefined
            ? { timeout_seconds: options.timeoutSeconds }
            : {}),
        ...(req.responseFormat !== undefined ? { response_format: req.responseFormat.type } : {}),
        ...(options?.openaiConfig !== undefined ? { openai_config: options.openaiConfig } : {}),
        ...(options?.anthropicConfig !== undefined
          ? { anthropic_config: options.anthropicConfig }
          : {}),
      };

      try {
        const raw = await invoke<HostAiResponse>("ai_complete", {
          request: hostRequest,
          reqId,
        });

        let parsed: unknown = undefined;
        if (req.responseFormat?.type === "json") {
          try {
            parsed = JSON.parse(raw.text);
          } catch {
            // keep undefined if not valid json
          }
        }

        return {
          text: raw.text,
          provider: raw.provider || providerName,
          latencyMs: raw.latency_ms,
          ...(parsed !== undefined ? { parsed } : {}),
          ...(raw.prompt_tokens !== undefined || raw.completion_tokens !== undefined
            ? {
                usage: {
                  ...(raw.prompt_tokens !== undefined ? { promptTokens: raw.prompt_tokens } : {}),
                  ...(raw.completion_tokens !== undefined
                    ? { completionTokens: raw.completion_tokens }
                    : {}),
                },
              }
            : {}),
        };
      } catch (err: unknown) {
        const errStr =
          typeof err === "string" ? err : err instanceof Error ? err.message : "AI provider failed";
        if (errStr.includes("ProviderTimeout")) {
          throw new domain.ProviderTimeoutError(providerName, req.timeoutSeconds ?? 60);
        }
        if (errStr.includes("ProviderRefused")) {
          throw new domain.ProviderRefusedError(
            providerName,
            errStr.replace("ProviderRefused:", "").trim(),
          );
        }
        if (errStr.includes("ProviderBadOutput")) {
          throw new domain.ProviderBadOutputError(providerName, errStr);
        }
        throw new domain.ProviderUnavailableError(providerName, errStr);
      }
    },

    async check(): Promise<ports.ProviderStatus> {
      try {
        const res = await invoke<HostProviderStatus>("ai_check", { provider: providerName });
        return {
          available: res.available,
          ...(res.message !== undefined ? { message: res.message } : {}),
          ...(res.version !== undefined ? { version: res.version } : {}),
        };
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : typeof err === "string" ? err : "check failed";
        return {
          available: false,
          message,
        };
      }
    },
  };
}
