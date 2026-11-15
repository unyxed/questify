import { describe, expect, it } from "vitest";
import { ProviderUnavailableError } from "../domain/errors";
import type { AIRequest } from "../ports/ai-provider";
import { createFakeAIProvider } from "./fake-ai-provider";

const SAMPLE_REQ: AIRequest = {
  purpose: "hint",
  messages: [{ role: "user", content: "Help me solve this test failure." }],
};

describe("FakeAIProvider", () => {
  it("records requests and answers with default string", async () => {
    const fake = createFakeAIProvider();
    expect(fake.requests).toHaveLength(0);

    const res = await fake.complete(SAMPLE_REQ);
    expect(res.text).toBe("Default hint from FakeAIProvider.");
    expect(res.provider).toBe("fake_provider");
    expect(res.latencyMs).toBeGreaterThan(0);
    expect(fake.requests).toEqual([SAMPLE_REQ]);
  });

  it("supports custom scripted answers based on request", async () => {
    const fake = createFakeAIProvider({
      answer: (req) => `Echo: ${req.messages[0]?.content ?? ""}`,
    });

    const res = await fake.complete(SAMPLE_REQ);
    expect(res.text).toBe("Echo: Help me solve this test failure.");
  });

  it("throws ProviderUnavailableError when unavailable", async () => {
    const fake = createFakeAIProvider({ available: false, statusMessage: "Ollama not running" });

    await expect(fake.complete(SAMPLE_REQ)).rejects.toThrow(ProviderUnavailableError);

    const status = await fake.check();
    expect(status.available).toBe(false);
    expect(status.message).toBe("Ollama not running");
  });

  it("streams response chunks", async () => {
    const fake = createFakeAIProvider({ answer: "Hello world from stream" });
    const chunks: string[] = [];

    if (fake.stream) {
      for await (const chunk of fake.stream(SAMPLE_REQ)) {
        chunks.push(chunk);
      }
    }

    expect(chunks.join("")).toBe("Hello world from stream");
  });
});
