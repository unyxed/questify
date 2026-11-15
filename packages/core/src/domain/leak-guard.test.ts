import { describe, expect, it } from "vitest";
import {
  checkHintLeak,
  countCodeBlockLines,
  extractCodeBlocks,
  jaccardSimilarity,
  longestSharedTokenRun,
  normalizeCodeTokens,
} from "./leak-guard";

describe("leak-guard: code block line limits", () => {
  it("extracts fenced code blocks from markdown", () => {
    const text = [
      "Here is an idea:",
      "```python",
      "items_copy = items[:]",
      "items_copy.append(x)",
      "```",
      "And another note.",
    ].join("\n");

    const blocks = extractCodeBlocks(text);
    expect(blocks.length).toBe(1);
    expect(countCodeBlockLines(blocks[0] ?? "")).toBe(2);
  });

  it("tier 1 rejects any fenced code block", () => {
    const hint = "Try this: ```\nx = 1\n```";
    const res = checkHintLeak({
      tier: 1,
      hintText: hint,
      solutionCode: "def grow(items, x):\n  return items + [x]",
    });
    expect(res.passed).toBe(false);
    expect(res.reason).toContain("Tier 1 does not permit code blocks");
  });

  it("tier 1 passes text without code blocks", () => {
    const hint = "What happens to the list you were given if you change it in place?";
    const res = checkHintLeak({
      tier: 1,
      hintText: hint,
      solutionCode: "def grow(items, x):\n  return items + [x]",
    });
    expect(res.passed).toBe(true);
  });

  it("tier 2 allows at most 3 lines of code in any block", () => {
    const validHint = [
      "Use list copy:",
      "```python",
      "result = items.copy()",
      "result.append(x)",
      "```",
    ].join("\n");
    expect(
      checkHintLeak({
        tier: 2,
        hintText: validHint,
        solutionCode: "def grow(items, x):\n  return items + [x]",
      }).passed,
    ).toBe(true);

    const excessiveHint = [
      "Here is the code:",
      "```python",
      "result = items.copy()",
      "result.append(x)",
      "# another line",
      "return result",
      "```",
    ].join("\n");
    const check = checkHintLeak({
      tier: 2,
      hintText: excessiveHint,
      solutionCode: "def grow(items, x):\n  return items + [x]",
    });
    expect(check.passed).toBe(false);
    expect(check.reason).toContain("exceeds 3-line limit for Tier 2");
  });
});

describe("leak-guard: token normalization & similarity", () => {
  const solution = `
def grow(items: list, x: int) -> list:
    # Make a copy so original is untouched
    new_items = items.copy()
    new_items.append(x)
    return new_items
`;

  it("normalizes comments, whitespace, and identifiers to placeholders", () => {
    const tokens = normalizeCodeTokens(solution);
    expect(tokens).not.toContain("Make a copy");
    expect(tokens).toContain("def");
    expect(tokens).toContain("return");
    // Identifiers mapped to $ID
    expect(tokens.filter((t) => t === "$ID").length).toBeGreaterThan(0);
  });

  it("computes Jaccard similarity across 5-gram token shingles", () => {
    const a = ["def", "$ID", "(", "$ID", ")", ":", "return", "$ID"];
    const b = ["def", "$ID", "(", "$ID", ")", ":", "return", "$ID"];
    expect(jaccardSimilarity(a, b, 5)).toBe(1.0);

    const c = ["while", "$ID", ":", "print", "(", "$ID", ")", ";"];
    expect(jaccardSimilarity(a, c, 5)).toBe(0.0);
  });

  it("detects longest shared token run", () => {
    const a = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n"];
    const b = ["x", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "z"];
    expect(longestSharedTokenRun(a, b)).toBe(12);
  });

  it("rejects a fixture hint containing the reference solution (M5.4 Done when)", () => {
    const leakedHint = `
You should write:
\`\`\`python
def grow(items, x):
    new_items = items.copy()
    new_items.append(x)
    return new_items
\`\`\`
`;
    // For Tier 2, code block limit also catches 4 lines
    const resT2 = checkHintLeak({
      tier: 2,
      hintText: leakedHint,
      solutionCode: solution,
    });
    expect(resT2.passed).toBe(false);

    // For Tier 3, similarity / shared run catches the solution match
    const resT3 = checkHintLeak({
      tier: 3,
      hintText: leakedHint,
      solutionCode: solution,
    });
    expect(resT3.passed).toBe(false);
    expect(resT3.reason).toMatch(/similarity|shared run/i);
  });

  it("rejects a leaked solution even when identifiers are renamed", () => {
    const renamedLeakedHint = `
\`\`\`python
def append_element(arr, val):
    copy_arr = arr.copy()
    copy_arr.append(val)
    return copy_arr
\`\`\`
`;
    const res = checkHintLeak({
      tier: 2,
      hintText: renamedLeakedHint,
      solutionCode: solution,
    });
    expect(res.passed).toBe(false);
  });

  it("tier 3 allows outline and partial code up to threshold 0.50", () => {
    const partialOutline = `
Step 1: create a duplicate of the list using copy().
Step 2: append the new item.
Step 3: return the duplicate.
`;
    const res = checkHintLeak({
      tier: 3,
      hintText: partialOutline,
      solutionCode: solution,
    });
    expect(res.passed).toBe(true);
  });
});
