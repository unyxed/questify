import type { HintTier } from "../domain/hints";
import { TIER_NAMES } from "../domain/hints";
import type { TestReport } from "../domain/test-report";
import type { AIRequest } from "../ports/ai-provider";

export interface HintPromptContext {
  readonly courseId: string;
  readonly lessonTitle: string;
  readonly concept: string;
  readonly readme: string | null;
  readonly tier: HintTier;
  readonly files?: Record<string, string> | undefined;
  readonly lastTestReport?: TestReport | null | undefined;
  readonly priorHints?: readonly { readonly tier: number; readonly text: string }[] | undefined;
}

export const HINT_SYSTEM_PROMPT = `You are a supportive, insightful programming tutor helping a learner on a quest in Questify.
Your mission is to help the learner understand and solve the problem themselves.

Strict Tier Constraints:
- Tier 1 (Nudge): Ask a guiding question or make an observation pointing at where to look. DO NOT write any code.
- Tier 2 (Pointer): Name the specific concept, method, or function to use and explain why. At most 3 lines of illustrative code; never the full answer.
- Tier 3 (Near-solution): Outline the step-by-step approach with partial code snippets. DO NOT write the complete solution.

Non-Negotiable Tutor Rules:
1. NEVER output the full solution code.
2. NEVER produce more detail or code than the requested tier permits.
3. Keep hints concise, clear, and encouraging.`;

/**
 * Builds an AIRequest with allowlisted context for generating a hint (docs/spec/hints.md).
 * Strictly omits the reference solution and hidden test implementation code.
 */
export function buildHintRequest(context: HintPromptContext): AIRequest {
  const sections: string[] = [
    `# Quest: ${context.lessonTitle}`,
    `Concept: ${context.concept}`,
    "",
    "## Instructions (README)",
    context.readme?.trim() || "No instructions provided.",
  ];

  if (context.files && Object.keys(context.files).length > 0) {
    sections.push("", "## Learner Files");
    for (const [path, content] of Object.entries(context.files)) {
      sections.push(`### ${path}`, "```", content.trim(), "```");
    }
  }

  if (context.lastTestReport && context.lastTestReport.tests.length > 0) {
    sections.push("", "## Test Results (Visible Tests Only)");
    const visibleTests = context.lastTestReport.tests.filter((t) => t.visibility !== "hidden");
    for (const t of visibleTests) {
      const msg = t.message ? ` - ${t.message}` : "";
      sections.push(`- [${t.outcome.toUpperCase()}] ${t.name}${msg}`);
    }

    const hiddenCount = context.lastTestReport.tests.filter(
      (t) => t.visibility === "hidden",
    ).length;
    if (hiddenCount > 0) {
      sections.push(`(${String(hiddenCount)} hidden tests were also executed)`);
    }
  }

  if (context.priorHints && context.priorHints.length > 0) {
    sections.push("", "## Previously Delivered Hints");
    for (const h of context.priorHints) {
      sections.push(`[Tier ${String(h.tier)}] ${h.text}`);
    }
  }

  sections.push(
    "",
    `Requested: Tier ${String(context.tier)} (${TIER_NAMES[context.tier]})`,
    `Please provide a Tier ${String(context.tier)} hint adhering strictly to the tutor guidelines.`,
  );

  return {
    purpose: "hint",
    system: HINT_SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: sections.join("\n"),
      },
    ],
  };
}
