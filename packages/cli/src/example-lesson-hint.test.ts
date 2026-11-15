/**
 * M5.3 Done when: a tier-2 hint is produced for the example lesson.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, formats, testing } from "@questify/core";
import { describe, expect, it } from "vitest";

const courseDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../examples/courses/hello-lists",
);
const read = (...parts: string[]) => readFileSync(path.join(courseDir, ...parts), "utf8");

describe("M5.3: Hint generation for example lesson", () => {
  it("produces a tier-2 hint for the example lesson using the allowlisted prompt and AI provider", async () => {
    // 1. Load the real example lesson files
    const lessonParse = formats.parseLessonFile(read("lessons", "01-grow", "lesson.toml"));
    if (!lessonParse.ok) throw new Error(lessonParse.errors.join("\n"));
    const lesson = lessonParse.value;
    const readme = read("lessons", "01-grow", "README.md");
    const starterCode = read("lessons", "01-grow", "starter", "grow.py");

    // 2. Build allowlisted prompt for Tier 2
    const req = app.buildHintRequest({
      courseId: "hello-lists",
      lessonTitle: lesson.title,
      concept: lesson.concept,
      readme,
      files: { "grow.py": starterCode },
      tier: 2,
    });

    // Verify context allowlist guarantees: no solutions or hidden tests
    expect(req.system).toContain("Tier 2 (Pointer)");
    const userMessage = req.messages.find((m) => m.role === "user")?.content ?? "";
    expect(userMessage).toContain("Return a new list");
    expect(userMessage).toContain("grow.py");
    expect(userMessage).not.toContain("def test_grow_hidden");
    expect(userMessage).not.toContain("items.copy()"); // solution code not present in prompt

    // 3. Claude Code adapter output fixture matching host JSON output
    const claudeResult =
      "To avoid modifying the input list, make a shallow copy first using `items.copy()` or slicing `items[:]`, then append to the copy.";

    const aiProvider = testing.createFakeAIProvider({
      name: "claude_code_cli",
      answer: {
        text: claudeResult,
        provider: "claude_code_cli",
        latencyMs: 740,
        usage: { promptTokens: 320, completionTokens: 45 },
      },
    });

    // 4. Run through HintService
    const store = testing.createInMemoryEventStore();
    const clock = testing.createFixedClock("2026-11-15T12:00:00.000Z");
    const logger = testing.createRecordingLogger();
    const progress = new app.Progress({
      log: new app.EventLog({ store, clock, logger }),
      clock,
      dayOf: () => "2026-11-15",
      logger,
    });
    const hintService = new app.HintService({ progress, provider: aiProvider });

    const ref = {
      course: "hello-lists",
      lesson: {
        folder: "01-grow",
        lesson,
        readme,
        files: {
          starter: ["grow.py"],
          solution: ["grow.py"],
          tests: ["test_grow.py"],
          testsHidden: ["test_grow_hidden.py"],
          broken: [],
        },
        hasTraceability: false,
        traceability: null,
        problems: [],
      },
    };

    // Unlock Tier 1 first (strictly enforced tier order)
    const t1 = await hintService.unlockHint(ref, "1", 1, {
      files: { "grow.py": starterCode },
    });
    expect(t1.tier).toBe(1);

    // Unlock Tier 2 through AI provider (without authored tier 2 hint on lesson to trigger AI generation)
    const lessonWithoutAuthoredT2 = {
      ...lesson,
      hints: lesson.hints.filter((h) => h.tier !== 2),
    };

    const refWithoutT2 = {
      ...ref,
      lesson: {
        ...ref.lesson,
        lesson: lessonWithoutAuthoredT2,
      },
    };

    const t2 = await hintService.unlockHint(refWithoutT2, "1", 2, {
      files: { "grow.py": starterCode },
    });

    // Verify the produced Tier-2 hint
    expect(t2.tier).toBe(2);
    expect(t2.text).toBe(claudeResult);
    expect(t2.outcome.nominalCost).toBe(15);
    expect(t2.outcome.unlockedTiers).toEqual([1, 2]);

    // Verify events recorded in the event log
    const events = await store.read();
    const deliveredEvents = events.filter((e) => e.type === "HintDelivered");
    expect(deliveredEvents.length).toBe(2);
    const t2Event = deliveredEvents.find((e) => (e.payload as { tier: number }).tier === 2);
    expect(t2Event).toBeDefined();
    expect((t2Event?.payload as { source: string }).source).toBe("ai");
    expect((t2Event?.payload as { text: string }).text).toBe(claudeResult);
  });
});
