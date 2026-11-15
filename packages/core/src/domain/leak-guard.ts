import type { HintTier } from "./hints";

export const LEAK_SIMILARITY_THRESHOLD_DEFAULT = 0.35;
export const LEAK_SIMILARITY_THRESHOLD_TIER_3 = 0.5;
export const LEAK_MAX_SHARED_TOKENS = 12;
export const LEAK_MAX_CODE_LINES_TIER_2 = 3;

export interface LeakGuardOptions {
  readonly similarityThresholdTier1And2?: number;
  readonly similarityThresholdTier3?: number;
  readonly maxSharedTokens?: number;
  readonly maxLinesTier2?: number;
}

export interface LeakCheckResult {
  readonly passed: boolean;
  readonly reason?: string;
}

const KEYWORDS = new Set([
  "def",
  "class",
  "return",
  "if",
  "elif",
  "else",
  "while",
  "for",
  "in",
  "try",
  "except",
  "finally",
  "with",
  "as",
  "import",
  "from",
  "pass",
  "break",
  "continue",
  "lambda",
  "yield",
  "async",
  "await",
  "assert",
  "raise",
  "const",
  "let",
  "var",
  "function",
  "fn",
  "pub",
  "struct",
  "enum",
  "match",
  "case",
  "type",
  "interface",
  "export",
  "import",
  "null",
  "undefined",
  "true",
  "false",
  "None",
  "True",
  "False",
]);

/**
 * Extracts the contents of fenced code blocks from markdown (``` or ~~~).
 */
export function extractCodeBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const regex = /(?:```|~~~)(?:[a-zA-Z0-9_-]*)\r?\n([\s\S]*?)(?:```|~~~)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    if (match[1] !== undefined) {
      blocks.push(match[1]);
    }
  }
  return blocks;
}

/**
 * Counts non-empty lines in a code block.
 */
export function countCodeBlockLines(block: string): number {
  return block
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0).length;
}

/**
 * Normalizes code text into normalized token shingles (docs/spec/hints.md):
 * - Strips comments
 * - Tokenizes words, numbers, and symbols
 * - Normalizes identifiers to `$ID` while keeping language keywords
 * - Normalizes numbers and strings to `$LIT`
 */
export function normalizeCodeTokens(text: string): string[] {
  // Strip multiline comments / docstrings
  let cleaned = text.replace(/("""[\s\S]*?"""|'''[\s\S]*?'''|\/\*[\s\S]*?\*\/)/g, " ");
  // Strip single line comments (# and //)
  cleaned = cleaned.replace(/(#|\/\/).*$/gm, " ");

  const tokenRegex =
    /[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|"[^"]*"|'[^']*'|[!=<>]=?|&&|\|\||[{}()[\].,:;+\-*/%&|^~]/g;
  const rawTokens = cleaned.match(tokenRegex) || [];
  const normalized: string[] = [];

  for (const t of rawTokens) {
    if (KEYWORDS.has(t)) {
      normalized.push(t);
    } else if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(t)) {
      normalized.push("$ID");
    } else if (/^\d/.test(t) || t.startsWith('"') || t.startsWith("'")) {
      normalized.push("$LIT");
    } else {
      normalized.push(t);
    }
  }

  return normalized;
}

/**
 * Computes Jaccard similarity between two token sequences using N-gram shingles.
 */
export function jaccardSimilarity(tokensA: string[], tokensB: string[], n = 5): number {
  if (tokensA.length < n || tokensB.length < n) {
    // If either sequence has fewer than n tokens, check if identical
    if (tokensA.length === 0 || tokensB.length === 0) return 0;
    if (tokensA.join(" ") === tokensB.join(" ")) return 1.0;
    return 0;
  }

  const shinglesA = new Set<string>();
  for (let i = 0; i <= tokensA.length - n; i++) {
    shinglesA.add(tokensA.slice(i, i + n).join(" "));
  }

  const shinglesB = new Set<string>();
  for (let i = 0; i <= tokensB.length - n; i++) {
    shinglesB.add(tokensB.slice(i, i + n).join(" "));
  }

  let intersection = 0;
  for (const s of shinglesA) {
    if (shinglesB.has(s)) {
      intersection += 1;
    }
  }

  const union = shinglesA.size + shinglesB.size - intersection;
  if (union === 0) return 0;
  return Number((intersection / union).toFixed(3));
}

/**
 * Computes the length of the longest contiguous sequence of matching tokens.
 */
export function longestSharedTokenRun(tokensA: string[], tokensB: string[]): number {
  const m = tokensA.length;
  const n = tokensB.length;
  if (m === 0 || n === 0) return 0;

  // Use two rows for DP to save memory: O(min(m, n))
  let prev = new Array<number>(n + 1).fill(0);
  let curr = new Array<number>(n + 1).fill(0);
  let maxLen = 0;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (tokensA[i - 1] === tokensB[j - 1]) {
        const val = (prev[j - 1] ?? 0) + 1;
        curr[j] = val;
        if (val > maxLen) {
          maxLen = val;
        }
      } else {
        curr[j] = 0;
      }
    }
    const temp = prev;
    prev = curr;
    curr = temp;
    curr.fill(0);
  }

  return maxLen;
}

export interface CheckHintLeakParams {
  readonly tier: HintTier;
  readonly hintText: string;
  readonly solutionCode?: string | null | undefined;
  readonly options?: LeakGuardOptions | undefined;
}

/**
 * Evaluates a candidate hint against the leak guard rules (docs/spec/hints.md).
 * Checks code block limits and token similarity against the reference solution.
 */
export function checkHintLeak(params: CheckHintLeakParams): LeakCheckResult {
  const { tier, hintText, solutionCode, options } = params;

  // 1. Line limits on code blocks
  const blocks = extractCodeBlocks(hintText);
  if (tier === 1 && blocks.length > 0) {
    return {
      passed: false,
      reason:
        "Tier 1 does not permit code blocks (Nudge must be a guiding question or observation only)",
    };
  }

  const maxLinesTier2 = options?.maxLinesTier2 ?? LEAK_MAX_CODE_LINES_TIER_2;
  if (tier === 2) {
    for (const b of blocks) {
      const lines = countCodeBlockLines(b);
      if (lines > maxLinesTier2) {
        return {
          passed: false,
          reason: `Code block has ${String(lines)} lines, which exceeds 3-line limit for Tier 2`,
        };
      }
    }
  }

  // 2. Token similarity against solution (if solution is provided)
  if (!solutionCode || solutionCode.trim().length === 0) {
    return { passed: true };
  }

  const hintTokens = normalizeCodeTokens(hintText);
  const solutionTokens = normalizeCodeTokens(solutionCode);

  const maxShared = options?.maxSharedTokens ?? LEAK_MAX_SHARED_TOKENS;
  const sharedRun = longestSharedTokenRun(hintTokens, solutionTokens);
  if (sharedRun > maxShared) {
    return {
      passed: false,
      reason: `Shared run of ${String(sharedRun)} tokens with reference solution exceeds ${String(maxShared)}-token limit`,
    };
  }

  const threshold =
    tier === 3
      ? (options?.similarityThresholdTier3 ?? LEAK_SIMILARITY_THRESHOLD_TIER_3)
      : (options?.similarityThresholdTier1And2 ?? LEAK_SIMILARITY_THRESHOLD_DEFAULT);

  const similarity = jaccardSimilarity(hintTokens, solutionTokens, 5);
  if (similarity > threshold) {
    return {
      passed: false,
      reason: `Similarity with reference solution (${similarity.toFixed(2)}) exceeds threshold ${threshold.toFixed(2)}`,
    };
  }

  return { passed: true };
}
