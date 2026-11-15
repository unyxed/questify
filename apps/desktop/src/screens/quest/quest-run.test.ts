import { describe, expect, it } from "vitest";
import { QuestRun } from "./quest-run";
import { FAIL_XML, PASS_XML, makeKit } from "./quest-test-kit";

function setup(answer?: Parameters<typeof makeKit>[0]) {
  const kit = makeKit(answer);
  const order: string[] = [];
  const run = new QuestRun({
    session: kit.session,
    ref: kit.ref,
    saveAll: () => {
      order.push("saved");
      return Promise.resolve([]);
    },
  });
  return { kit, run, order };
}

const settle = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

describe("QuestRun", () => {
  it("saves first, then runs, and ends with the report", async () => {
    const { run, order, kit } = setup();
    const seen: string[] = [];
    run.subscribe(() => seen.push(run.state.kind));
    await run.start("run");
    expect(order).toEqual(["saved"]);
    expect(seen).toEqual(["running", "done"]);
    expect(run.state).toMatchObject({ kind: "done", run: "run" });
    expect(kit.runner.requests).toHaveLength(1);
  });

  it("reports failing tests as a normal report, not an error", async () => {
    const { run } = setup(() => ({ junitXml: FAIL_XML, exitCode: 1 }));
    await run.start("submit");
    const state = run.state;
    expect(state.kind).toBe("done");
    if (state.kind === "done") expect(state.report.status).toBe("failed");
  });

  it("ignores a second start while one is running", async () => {
    let release: () => void = () => undefined;
    const { run, kit } = setup(
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve({ junitXml: PASS_XML });
          };
        }),
    );
    const first = run.start("run");
    await settle();
    await run.start("submit"); // ignored
    release();
    await first;
    expect(kit.runner.requests).toHaveLength(1);
    expect(run.state).toMatchObject({ kind: "done", run: "run" });
  });

  it("cancel stops a run in flight and leaves a cancelled state, not a failure", async () => {
    const { run } = setup(() => new Promise(() => undefined));
    const started = run.start("run");
    await settle();
    expect(run.state.kind).toBe("running");
    run.cancel();
    await started;
    expect(run.state).toEqual({ kind: "cancelled", run: "run" });
  });

  it("a lesson that cannot run becomes a failed state with the reason", async () => {
    const kit = makeKit();
    const noRun = { course: "c", lesson: { ...kit.ref.lesson, lesson: { id: "l" } as never } };
    const run = new QuestRun({
      session: kit.session,
      ref: noRun,
      saveAll: () => Promise.resolve([]),
    });
    await run.start("run");
    expect(run.state).toMatchObject({
      kind: "failed",
      message: expect.stringContaining("no tests") as unknown,
    });
  });

  it("cancel with nothing running is harmless, and a new run can follow", async () => {
    const { run } = setup();
    run.cancel();
    expect(run.state.kind).toBe("idle");
    await run.start("run");
    await run.start("run");
    expect(run.state.kind).toBe("done");
  });

  it("does not run while a file conflicts with an outside edit, and says which", async () => {
    const kit = makeKit();
    const run = new QuestRun({
      session: kit.session,
      ref: kit.ref,
      saveAll: () => Promise.resolve(["x.py"]),
    });
    await run.start("run");
    expect(kit.runner.requests).toHaveLength(0);
    expect(run.state).toMatchObject({
      kind: "failed",
      message: expect.stringContaining("Resolve the conflict in x.py") as unknown,
    });
  });

  it("dispatches reaction events to pet store: passing submit makes the pet celebrate (M7.3)", async () => {
    const kit = makeKit(() => ({ junitXml: PASS_XML, exitCode: 0 }));
    const events: unknown[] = [];
    const run = new QuestRun({
      session: kit.session,
      ref: kit.ref,
      saveAll: () => Promise.resolve([]),
      onEvent: (event) => events.push(event),
    });

    await run.start("submit");

    expect(events).toEqual([
      { type: "tests_running", running: true },
      { type: "run_finished", kind: "submit", outcome: "passed" },
    ]);
  });

  it("dispatches reaction events to pet store: passing run makes the pet happy, failing makes pet oops (M7.3)", async () => {
    const passKit = makeKit(() => ({ junitXml: PASS_XML, exitCode: 0 }));
    const passEvents: unknown[] = [];
    const passRun = new QuestRun({
      session: passKit.session,
      ref: passKit.ref,
      saveAll: () => Promise.resolve([]),
      onEvent: (event) => passEvents.push(event),
    });
    await passRun.start("run");
    expect(passEvents).toContainEqual({
      type: "run_finished",
      kind: "run",
      outcome: "passed",
    });

    const failKit = makeKit(() => ({ junitXml: FAIL_XML, exitCode: 1 }));
    const failEvents: unknown[] = [];
    const failRun = new QuestRun({
      session: failKit.session,
      ref: failKit.ref,
      saveAll: () => Promise.resolve([]),
      onEvent: (event) => failEvents.push(event),
    });
    await failRun.start("submit");
    expect(failEvents).toContainEqual({
      type: "run_finished",
      kind: "submit",
      outcome: "failed",
    });
  });
});
