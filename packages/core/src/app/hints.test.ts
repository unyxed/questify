import { describe, expect, it } from "vitest";
import { makeDayOf } from "../domain/days";
import { HintRequestError, ProviderUnavailableError } from "../domain/errors";
import { lessonStatus } from "../domain/progress-projection";
import type { Lesson } from "../formats/lesson";
import type { Clock } from "../ports/clock";
import type { Logger } from "../ports/logger";
import { createFakeAIProvider } from "../testing/fake-ai-provider";
import { createInMemoryEventStore } from "../testing/in-memory-event-store";
import type { LoadedLesson } from "./course-library";
import { EventLog } from "./event-log";
import { HintService } from "./hints";
import type { QuestRef } from "./lesson-session";
import { Progress } from "./progress";

const DUMMY_LOGGER: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
};

function makeFixture(
  overrides: {
    initialXp?: number;
    lessonOverrides?: Partial<Lesson>;
  } = {},
) {
  let currentTime = "2026-11-20T12:00:00.000Z";
  const clock: Clock = {
    now: () => new Date(currentTime),
  };
  const store = createInMemoryEventStore();
  const log = new EventLog({ store, clock, logger: DUMMY_LOGGER });
  const dayOf = makeDayOf(() => 0, 4);
  const progress = new Progress({
    log,
    clock,
    dayOf,
    logger: DUMMY_LOGGER,
  });

  const lessonData: Lesson = {
    format_version: 1,
    id: "lesson-1",
    title: "Lesson One",
    kind: "code",
    concept: "Testing hints",
    difficulty: 2,
    estimated_minutes: 10,
    xp: 20,
    xp_rationale: "Quick test",
    provenance: { teaching: "human", practice: "human" },
    sources: [],
    hints: [
      { tier: 1, text: "Look at the input parameter." },
      { tier: 2, text: "Try returning a new array." },
    ],
    skills: [],
    steps: [],
    ...overrides.lessonOverrides,
  };

  const loaded: LoadedLesson = {
    folder: "01-lesson",
    lesson: lessonData,
    readme: "Do the task",
    files: {
      starter: ["solution.ts"],
      solution: ["solution.ts"],
      tests: ["tests.ts"],
      testsHidden: [],
      broken: [],
    },
    hasTraceability: false,
    traceability: null,
    problems: [],
  };

  const questRef: QuestRef = {
    course: "course-a",
    lesson: loaded,
  };

  const service = new HintService(progress);

  return {
    progress,
    service,
    questRef,
    setTime: (t: string) => {
      currentTime = t;
    },
  };
}

const PASS_REPORT = {
  status: "passed" as const,
  tests: [],
  stdoutTail: "",
  stderrTail: "",
  durationMs: 10,
  truncated: false,
};

describe("HintService", () => {
  it("provides initial hint status for a quest with authored hints", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    const status = service.getStatus(questRef);
    expect(status.lessonKind).toBe("code");
    expect(status.unlockedTiers).toEqual([]);
    expect(status.unlockedHints).toEqual([]);
    expect(status.nextTier).toBe(1);
    expect(status.revealed).toBe(false);
    expect(status.canRequestNext).toEqual({ allowed: true });
    expect(status.nextPreview).toMatchObject({
      tier: 1,
      nominalCost: 5,
      actualPenalty: 0, // 0 XP level 1 floor is 0
      atLevelFloor: true,
    });
  });

  it("unlocks tier 1 hint, charges XP, and records events", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    // First give learner 200 XP so they have room above level 1 floor
    await progress.recordRun(
      { courseId: "course-a", lessonId: "starter-quest", courseVersion: "1.0", baseXp: 200 },
      "submit",
      PASS_REPORT,
    );

    const unlock = await service.unlockHint(questRef, "1.0");
    expect(unlock.tier).toBe(1);
    expect(unlock.name).toBe("Nudge");
    expect(unlock.text).toBe("Look at the input parameter.");
    expect(unlock.outcome.actualPenalty).toBe(5);

    const statusAfter = service.getStatus(questRef);
    expect(statusAfter.unlockedTiers).toEqual([1]);
    expect(statusAfter.unlockedHints).toHaveLength(1);
    expect(statusAfter.unlockedHints[0]).toEqual({
      tier: 1,
      name: "Nudge",
      text: "Look at the input parameter.",
      source: "authored",
    });
    expect(statusAfter.nextTier).toBe(2);
    expect(statusAfter.nextPreview?.nominalCost).toBe(15);
  });

  it("unlocks sequential tiers (tier 1 then tier 2)", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    await service.unlockHint(questRef, "1.0", 1);
    const unlock2 = await service.unlockHint(questRef, "1.0", 2);

    expect(unlock2.tier).toBe(2);
    expect(unlock2.name).toBe("Pointer");
    expect(unlock2.text).toBe("Try returning a new array.");

    const status = service.getStatus(questRef);
    expect(status.unlockedTiers).toEqual([1, 2]);
    expect(status.unlockedHints).toHaveLength(2);
    // Since only 2 hints were authored, nextTier 3 cannot be requested
    expect(status.nextTier).toBe(3);
    expect(status.canRequestNext.allowed).toBe(false);
  });

  it("refuses to unlock out of order", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    await expect(service.unlockHint(questRef, "1.0", 2)).rejects.toThrow(HintRequestError);
  });

  it("disallows hints on project lessons", async () => {
    const { progress, service, questRef } = makeFixture({
      lessonOverrides: { kind: "project" },
    });
    await progress.load();

    const status = service.getStatus(questRef);
    expect(status.canRequestNext.allowed).toBe(false);
    expect(status.canRequestNext).toMatchObject({
      allowed: false,
      reason: "Project lessons disable hints",
    });

    await expect(service.unlockHint(questRef, "1.0", 1)).rejects.toThrow(HintRequestError);
  });

  it("reveals solution, updates status, and forfeits XP on pass", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    expect(service.getStatus(questRef).revealed).toBe(false);

    await service.revealSolution(questRef);

    expect(service.getStatus(questRef).revealed).toBe(true);

    // Passing the test after revealing solution awards 0 XP
    const outcome = await progress.recordRun(
      { courseId: questRef.course, lessonId: "lesson-1", courseVersion: "1.0", baseXp: 50 },
      "submit",
      PASS_REPORT,
    );

    expect(outcome.completed).toBe(true);
    expect(outcome.award?.awarded).toBe(0);
    expect(outcome.award?.revealed).toBe(true);
  });

  it("runs hints through the fake AI provider when no authored hint exists for a tier", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    // Unlock authored Tier 1 and Tier 2
    await service.unlockHint(questRef, "1.0", 1);
    await service.unlockHint(questRef, "1.0", 2);

    // Tier 3 has no authored hint; without a provider it cannot be requested
    expect(service.getStatus(questRef).canRequestNext.allowed).toBe(false);

    // Attach fake provider
    const fake = createFakeAIProvider({
      answer: "Step 1: copy with slice(). Step 2: append x. Step 3: return the copy.",
    });
    service.setProvider(fake);

    // Now Tier 3 can be requested
    const statusBefore = service.getStatus(questRef);
    expect(statusBefore.canRequestNext.allowed).toBe(true);
    expect(statusBefore.nextTier).toBe(3);

    // Unlock Tier 3 via the AI provider
    const unlock3 = await service.unlockHint(questRef, "1.0", 3, {
      files: { "solution.ts": "export function grow(s, x) { return s; }" },
      lastTestReport: {
        status: "failed",
        tests: [
          {
            id: "1",
            name: "test_does_not_mutate",
            outcome: "failed",
            visibility: "visible",
            message: "expected different reference",
            durationMs: 5,
          },
        ],
        stdoutTail: "",
        stderrTail: "",
        durationMs: 5,
        truncated: false,
      },
    });

    expect(unlock3.tier).toBe(3);
    expect(unlock3.name).toBe("Near-solution");
    expect(unlock3.text).toBe(
      "Step 1: copy with slice(). Step 2: append x. Step 3: return the copy.",
    );

    // Status now shows 3 unlocked hints, and Tier 3 has source "ai"
    const statusAfter = service.getStatus(questRef);
    expect(statusAfter.unlockedTiers).toEqual([1, 2, 3]);
    expect(statusAfter.unlockedHints).toHaveLength(3);
    expect(statusAfter.unlockedHints[2]).toEqual({
      tier: 3,
      name: "Near-solution",
      text: "Step 1: copy with slice(). Step 2: append x. Step 3: return the copy.",
      source: "ai",
    });

    // Request was sent to provider with allowlisted context
    expect(fake.requests).toHaveLength(1);
    const req = fake.requests[0];
    expect(req?.purpose).toBe("hint");
    expect(req?.messages[0]?.content).toContain("export function grow");
    expect(req?.messages[0]?.content).toContain("test_does_not_mutate");
    // Context allowlist check: solution code must NEVER be present in the AI request
    expect(req?.messages[0]?.content).not.toContain("export const x = 2");
  });

  it("handles AI provider errors when unlocking AI hint", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    await service.unlockHint(questRef, "1.0", 1);
    await service.unlockHint(questRef, "1.0", 2);

    const fake = createFakeAIProvider({
      available: false,
      statusMessage: "Ollama connection refused",
    });
    service.setProvider(fake);

    await expect(service.unlockHint(questRef, "1.0", 3)).rejects.toThrow(ProviderUnavailableError);
  });

  it("leak guard: retries when candidate hint leaks solution, and accepts clean second attempt", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    await service.unlockHint(questRef, "1.0", 1);
    await service.unlockHint(questRef, "1.0", 2);

    const solutionCode =
      "def grow(items, x):\n  new_items = items.copy()\n  new_items.append(x)\n  return new_items";

    // First attempt leaks solution; second attempt gives clean high-level hint
    let callCount = 0;
    const fake = createFakeAIProvider({
      answer: () => {
        callCount += 1;
        if (callCount === 1) {
          return "Here is the exact code:\n```python\ndef grow(items, x):\n  new_items = items.copy()\n  new_items.append(x)\n  return new_items\n```";
        }
        return "Step 1: Duplicate the input array.\nStep 2: Add x to the duplicate.\nStep 3: Return the duplicate.";
      },
    });
    service.setProvider(fake);

    const res = await service.unlockHint(questRef, "1.0", 3, { solutionCode });
    expect(callCount).toBe(2);
    expect(res.tier).toBe(3);
    expect(res.text).toContain("Step 1: Duplicate the input array");
    expect(fake.requests[1]?.messages.some((m) => m.content.includes("CRITICAL LEAK GUARD"))).toBe(
      true,
    );
  });

  it("leak guard: on second rejection falls back to safe nudge without charging XP penalty (M5.4 Done when)", async () => {
    const { progress, service, questRef } = makeFixture();
    await progress.load();

    await service.unlockHint(questRef, "1.0", 1);
    await service.unlockHint(questRef, "1.0", 2);

    const solutionCode =
      "def grow(items, x):\n  new_items = items.copy()\n  new_items.append(x)\n  return new_items";

    // Provider persistently outputs the reference solution
    const fake = createFakeAIProvider({
      answer:
        "```python\ndef grow(items, x):\n  new_items = items.copy()\n  new_items.append(x)\n  return new_items\n```",
    });
    service.setProvider(fake);

    const xpBefore = progress.snapshot.xp;
    const res = await service.unlockHint(questRef, "1.0", 3, { solutionCode });

    // Delivered fallback hint
    expect(res.tier).toBe(3);
    expect(res.text).toContain("requirements step by step");
    expect(res.outcome.nominalCost).toBe(0);
    expect(res.outcome.actualPenalty).toBe(0);
    expect(progress.snapshot.xp).toBe(xpBefore); // Free of charge!

    // Check status reflects fallback
    const status = service.getStatus(questRef);
    expect(status.unlockedHints[2]?.source).toBe("fallback");
  });

  describe("askQuestion", () => {
    it("refuses empty or whitespace question", async () => {
      const { progress, service, questRef } = makeFixture();
      await progress.load();
      service.setProvider(createFakeAIProvider({ answer: "test answer" }));

      await expect(service.askQuestion(questRef, "1.0", "")).rejects.toThrow(HintRequestError);
      await expect(service.askQuestion(questRef, "1.0", "   ")).rejects.toThrow(HintRequestError);
    });

    it("refuses when no AI provider is configured", async () => {
      const { progress, service, questRef } = makeFixture();
      await progress.load();

      await expect(service.askQuestion(questRef, "1.0", "Why did my test fail?")).rejects.toThrow(
        HintRequestError,
      );
    });

    it("refuses on project lessons", async () => {
      const { progress, service, questRef } = makeFixture({
        lessonOverrides: { kind: "project" },
      });
      await progress.load();
      service.setProvider(createFakeAIProvider({ answer: "answer" }));

      await expect(service.askQuestion(questRef, "1.0", "How does this work?")).rejects.toThrow(
        "Project lessons disable hints and tutor questions",
      );
    });

    it("answers question, charges 5 XP, and records question in tutorQA status", async () => {
      const { progress, service, questRef } = makeFixture();
      await progress.load();

      // Give learner 200 XP so they have room above level floor
      await progress.recordRun(
        { courseId: "course-a", lessonId: "starter-quest", courseVersion: "1.0", baseXp: 200 },
        "submit",
        PASS_REPORT,
      );

      const fake = createFakeAIProvider({
        answer: "IndexError happens when accessing an index greater than list length.",
      });
      service.setProvider(fake);

      const res = await service.askQuestion(questRef, "1.0", "What does IndexError mean?");

      expect(res.question).toBe("What does IndexError mean?");
      expect(res.answer).toContain("IndexError happens");
      expect(res.costXp).toBe(5);
      expect(res.actualPenalty).toBe(5);
      expect(res.leakRejected).toBe(false);

      const status = service.getStatus(questRef);
      expect(status.tutorQA).toHaveLength(1);
      expect(status.tutorQA[0]?.question).toBe("What does IndexError mean?");
      expect(status.tutorQA[0]?.answer).toContain("IndexError happens");
      // Tutor questions must NOT unlock Tier 1 or increment hintsUsed
      expect(status.unlockedTiers).toEqual([]);
      expect(status.nextTier).toBe(1);

      const lessonState = lessonStatus(
        progress.snapshot,
        questRef.course,
        questRef.lesson.lesson?.id ?? "",
      );
      expect(lessonState.hintsUsed).toBe(0);
      expect(lessonState.unlockedTiers).toEqual([]);
    });

    it("protects with leak guard: retries and falls back without charge if leak persists", async () => {
      const { progress, service, questRef } = makeFixture();
      await progress.load();
      const solutionCode =
        "def grow(items, x):\n  new_items = items.copy()\n  new_items.append(x)\n  return new_items";
      const fake = createFakeAIProvider({
        answer:
          "```python\ndef grow(items, x):\n  new_items = items.copy()\n  new_items.append(x)\n  return new_items\n```",
      });
      service.setProvider(fake);

      const xpBefore = progress.snapshot.xp;
      const res = await service.askQuestion(questRef, "1.0", "Give me the code", { solutionCode });

      expect(res.leakRejected).toBe(true);
      expect(res.costXp).toBe(0);
      expect(res.actualPenalty).toBe(0);
      expect(progress.snapshot.xp).toBe(xpBefore);
      expect(res.answer).toContain("Focus on the error message");
    });

    it("prevents concurrent in-flight unlock requests for the same tier", async () => {
      const { progress, service, questRef } = makeFixture();
      await progress.load();

      // Slow AI provider that pauses
      let finishComplete!: (val: string) => void;
      const slowProvider = createFakeAIProvider({
        answer: () =>
          new Promise<string>((resolve) => {
            finishComplete = resolve;
          }),
      });
      service.setProvider(slowProvider);

      // Lesson without authored hints so it calls AI provider
      const baseLesson = questRef.lesson.lesson;
      if (!baseLesson) throw new Error("Missing lesson fixture");
      const lessonWithoutAuthored: Lesson = {
        ...baseLesson,
        hints: [],
      };
      const noAuthoredRef: QuestRef = {
        ...questRef,
        lesson: {
          ...questRef.lesson,
          lesson: lessonWithoutAuthored,
        },
      };

      const firstCall = service.unlockHint(noAuthoredRef, "1.0", 1);
      // Second concurrent call should be rejected immediately
      await expect(service.unlockHint(noAuthoredRef, "1.0", 1)).rejects.toThrow(
        /Hint unlock is already in progress/i,
      );

      finishComplete("Here is your hint.");
      await firstCall;
    });

    it("reports forfeited accurately on revealSolution based on completion state", async () => {
      const { progress, service, questRef } = makeFixture();
      await progress.load();
      const currentLesson = questRef.lesson.lesson;
      if (!currentLesson) throw new Error("Missing lesson fixture");

      // Before completion, reveal solution forfeits XP
      const firstReveal = await service.revealSolution(questRef, "1.0");
      expect(firstReveal.forfeited).toBe(true);

      // Now complete the lesson
      await progress.recordRun(
        {
          courseId: questRef.course,
          lessonId: currentLesson.id,
          courseVersion: "1.0",
          baseXp: 20,
        },
        "submit",
        PASS_REPORT,
      );

      // After completion, reveal solution does not forfeit XP
      const secondReveal = await service.revealSolution(questRef, "1.0");
      expect(secondReveal.forfeited).toBe(false);
    });
  });
});
