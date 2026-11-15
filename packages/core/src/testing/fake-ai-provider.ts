import { ProviderUnavailableError } from "../domain/errors";
import type {
  AIProvider,
  AIRequest,
  AIResponse,
  ProviderCapabilities,
  ProviderStatus,
} from "../ports/ai-provider";

export type FakeAIAnswer =
  | string
  | Partial<AIResponse>
  | ((req: AIRequest) => string | Partial<AIResponse> | Promise<string | Partial<AIResponse>>);

export interface FakeAIProviderOptions {
  readonly name?: string;
  readonly capabilities?: Partial<ProviderCapabilities>;
  readonly available?: boolean;
  readonly statusMessage?: string;
  readonly answer?: FakeAIAnswer;
}

export interface FakeAIProvider extends AIProvider {
  /** Every request received, in order. */
  readonly requests: readonly AIRequest[];
  setAnswer(answer: FakeAIAnswer): void;
  setAvailable(available: boolean, message?: string): void;
}

/**
 * An in-memory AIProvider fake for tests and stories (M5.2).
 * Records requests and replies with deterministic canned or scripted answers.
 */
export function createFakeAIProvider(options: FakeAIProviderOptions = {}): FakeAIProvider {
  const name = options.name ?? "fake_provider";
  const capabilities: ProviderCapabilities = {
    streaming: options.capabilities?.streaming ?? true,
    jsonOutput: options.capabilities?.jsonOutput ?? true,
    ...(options.capabilities?.maxContextHint !== undefined
      ? { maxContextHint: options.capabilities.maxContextHint }
      : {}),
  };

  const requests: AIRequest[] = [];
  let currentAnswer: FakeAIAnswer = options.answer ?? "Default hint from FakeAIProvider.";
  let isAvailable = options.available ?? true;
  let statusMessage = options.statusMessage;

  return {
    name,
    capabilities,
    requests,

    setAnswer(answer: FakeAIAnswer) {
      currentAnswer = answer;
    },

    setAvailable(available: boolean, message?: string) {
      isAvailable = available;
      statusMessage = message;
    },

    async complete(req: AIRequest): Promise<AIResponse> {
      requests.push(req);

      if (!isAvailable) {
        throw new ProviderUnavailableError(name, statusMessage ?? "provider is offline");
      }

      let res: string | Partial<AIResponse>;
      if (typeof currentAnswer === "function") {
        res = await currentAnswer(req);
      } else {
        res = currentAnswer;
      }

      const text = typeof res === "string" ? res : (res.text ?? "");
      let parsed = typeof res === "string" ? undefined : res.parsed;
      if (parsed === undefined && req.responseFormat?.type === "json") {
        try {
          parsed = JSON.parse(text);
        } catch {
          // not valid JSON
        }
      }

      return {
        text,
        provider: typeof res === "string" ? name : (res.provider ?? name),
        latencyMs: typeof res === "string" ? 1 : (res.latencyMs ?? 1),
        ...(parsed !== undefined ? { parsed } : {}),
        ...(typeof res !== "string" && res.usage !== undefined ? { usage: res.usage } : {}),
      };
    },

    async *stream(req: AIRequest): AsyncIterable<string> {
      const response = await this.complete(req);
      // Yield lines or chunks for streaming tests
      const parts = response.text.split(" ");
      for (let i = 0; i < parts.length; i++) {
        const part = parts[i] ?? "";
        yield i === parts.length - 1 ? part : `${part} `;
      }
    },

    check(): Promise<ProviderStatus> {
      return Promise.resolve({
        available: isAvailable,
        ...(statusMessage !== undefined ? { message: statusMessage } : {}),
      });
    },
  };
}
