import { describe, expect, it } from "vitest";
import { createNodeTestRunner, ENV_WHITELIST } from "./node-test-runner";
import { testRunnerContract } from "./test-runner.contract";

testRunnerContract("Node child-process adapter", createNodeTestRunner);

describe("Node test runner", () => {
  it("never whitelists anything that looks like a secret", () => {
    for (const name of ENV_WHITELIST) expect(name).not.toMatch(/KEY|TOKEN|SECRET|PASSWORD/);
  });
});
