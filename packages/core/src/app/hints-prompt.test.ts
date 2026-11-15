import { describe, expect, it } from "vitest";
import { buildHintRequest, HINT_SYSTEM_PROMPT, type HintPromptContext } from "./hints-prompt";

describe("buildHintRequest", () => {
  const context: HintPromptContext = {
    courseId: "demo",
    lessonTitle: "Return a new list",
    concept: "List copying vs mutation",
    readme: "Implement grow(s, x) returning a new list.",
    tier: 1,
    files: {
      "solution.py": "def grow(s, x):\n    s.append(x)\n    return s\n",
    },
    lastTestReport: {
      status: "failed",
      tests: [
        {
          id: "1",
          name: "test_does_not_mutate",
          outcome: "failed",
          visibility: "visible",
          message: "assert [1, 2] is not [1, 2]",
          durationMs: 5,
        },
        {
          id: "2",
          name: "test_hidden_mutation",
          outcome: "failed",
          visibility: "hidden",
          message: "SECRET ASSERTION DETAILS",
          durationMs: 5,
        },
      ],
      stdoutTail: "",
      stderrTail: "",
      durationMs: 12,
      truncated: false,
    },
    priorHints: [],
  };

  it("sets purpose to hint and includes tutor system instructions", () => {
    const req = buildHintRequest(context);
    expect(req.purpose).toBe("hint");
    expect(req.system).toBe(HINT_SYSTEM_PROMPT);
    expect(req.system).toContain("Strict Tier Constraints");
  });

  it("includes allowlisted context (title, concept, readme, files, visible tests)", () => {
    const req = buildHintRequest(context);
    const content = req.messages[0]?.content ?? "";

    expect(content).toContain("Return a new list");
    expect(content).toContain("List copying vs mutation");
    expect(content).toContain("Implement grow(s, x) returning a new list.");
    expect(content).toContain("def grow(s, x):");
    expect(content).toContain("test_does_not_mutate");
    expect(content).toContain("Requested: Tier 1 (Nudge)");
  });

  it("omits hidden test details from user message content", () => {
    const req = buildHintRequest(context);
    const content = req.messages[0]?.content ?? "";

    // The secret message inside the hidden test must NOT be included
    expect(content).not.toContain("SECRET ASSERTION DETAILS");
    // Only mentions that 1 hidden test was executed
    expect(content).toContain("1 hidden tests were also executed");
  });
});
