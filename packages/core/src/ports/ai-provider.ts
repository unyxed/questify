/**
 * AIProvider port: interface implemented by AI adapters (Claude Code, Codex, opencode,
 * OpenAI-compatible local models/Ollama, Anthropic API) and by test fakes (docs/spec/ai-providers.md).
 */

export interface Message {
  readonly role: "system" | "user" | "assistant";
  readonly content: string;
}

export type AIPurpose = "hint" | "maker" | "roadmap" | "teach_back" | "review";

export type AIResponseFormat =
  { readonly type: "text" } | { readonly type: "json"; readonly schema?: unknown };

export interface AIRequest {
  readonly system?: string | undefined;
  readonly messages: readonly Message[];
  readonly purpose: AIPurpose;
  readonly maxOutputTokens?: number | undefined;
  readonly timeoutSeconds?: number | undefined;
  readonly responseFormat?: AIResponseFormat | undefined;
}

export interface AIUsage {
  readonly promptTokens?: number | undefined;
  readonly completionTokens?: number | undefined;
  readonly totalTokens?: number | undefined;
}

export interface AIResponse {
  readonly text: string;
  readonly parsed?: unknown;
  readonly usage?: AIUsage | undefined;
  readonly provider: string;
  readonly latencyMs: number;
}

export interface ProviderCapabilities {
  readonly streaming: boolean;
  readonly jsonOutput: boolean;
  readonly maxContextHint?: number | undefined;
}

export interface ProviderStatus {
  readonly available: boolean;
  readonly message?: string | undefined;
  readonly version?: string | undefined;
}

export interface AIProvider {
  readonly name: string;
  readonly capabilities: ProviderCapabilities;
  complete(req: AIRequest): Promise<AIResponse>;
  stream?(req: AIRequest): AsyncIterable<string>;
  check(): Promise<ProviderStatus>;
}
