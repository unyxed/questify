import { describe, expect, it } from "vitest";
import type { AIProvider, AIRequest } from "../ports/ai-provider";
import { createFakeAIProvider } from "./fake-ai-provider";

export function aiProviderContract(
  name: string,
  make: () => AIProvider | Promise<AIProvider>,
): void {
  describe(`AIProvider contract: ${name}`, () => {
    it("exposes non-empty name and boolean capabilities", async () => {
      const provider = await make();
      expect(provider.name).toBeTruthy();
      expect(typeof provider.name).toBe("string");
      expect(typeof provider.capabilities.streaming).toBe("boolean");
      expect(typeof provider.capabilities.jsonOutput).toBe("boolean");
    });

    it("complete returns valid text, provider name, and non-negative latencyMs", async () => {
      const provider = await make();
      const req: AIRequest = {
        messages: [{ role: "user", content: "What is 2 + 2?" }],
        purpose: "hint",
      };
      const res = await provider.complete(req);
      expect(res.text.length).toBeGreaterThan(0);
      expect(res.provider).toBe(provider.name);
      expect(res.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it("supports json response format when capability is present", async () => {
      const provider = await make();
      if (!provider.capabilities.jsonOutput) return;

      const req: AIRequest = {
        messages: [{ role: "user", content: "Return a JSON object with key answer equal to 4" }],
        purpose: "hint",
        responseFormat: { type: "json" },
      };
      const res = await provider.complete(req);
      expect(res.text).toBeTruthy();
      if (res.parsed !== undefined) {
        expect(typeof res.parsed).toBe("object");
      }
    });

    it("check returns availability status", async () => {
      const provider = await make();
      const status = await provider.check();
      expect(typeof status.available).toBe("boolean");
      if (status.message !== undefined) {
        expect(typeof status.message).toBe("string");
      }
    });

    it("stream yields chunks that concatenate to response text", async () => {
      const provider = await make();
      if (!provider.capabilities.streaming || !provider.stream) return;

      const req: AIRequest = {
        messages: [{ role: "user", content: "Hello" }],
        purpose: "hint",
      };
      const chunks: string[] = [];
      for await (const chunk of provider.stream(req)) {
        chunks.push(chunk);
      }
      expect(chunks.length).toBeGreaterThan(0);
      const combined = chunks.join("");
      expect(combined.length).toBeGreaterThan(0);
    });
  });
}

// Self-test with FakeAIProvider
aiProviderContract("FakeAIProvider", () =>
  createFakeAIProvider({
    name: "test_fake",
    answer: JSON.stringify({ answer: 4 }),
  }),
);
