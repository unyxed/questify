// @vitest-environment jsdom
import { domain, testing, type ports } from "@questify/core";
import { cleanup, configure, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { FAIL, PASS, installDomStubs, press, ready, setup } from "./quest-screen.test-kit";

configure({ asyncUtilTimeout: 5000 });
beforeAll(installDomStubs);
afterEach(cleanup);

describe("QuestScreen: progress", () => {
  it("a passing submit shows the award and puts the XP into progress", async () => {
    const { progress } = await setup(() => ({ junitXml: PASS }));
    await ready();
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    // the sample lesson is worth 20 XP: base 20 plus the 20% no-hint bonus
    expect(await screen.findByText("+24 XP")).toBeTruthy();
    expect(progress.snapshot.xp).toBe(24);
  });

  it("a plain run never awards XP", async () => {
    const { progress } = await setup(() => ({ junitXml: PASS }));
    await ready();
    press({ key: "Enter", ctrlKey: true });
    expect(await screen.findByText("All 2 tests passed")).toBeTruthy();
    expect(screen.queryByText(/Lesson complete/)).toBeNull();
    expect(progress.snapshot.xp).toBe(0);
  });

  it("a failing submit awards nothing but is counted as an attempt", async () => {
    const { progress } = await setup(() => ({ junitXml: FAIL, exitCode: 1 }));
    await ready();
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    expect(await screen.findByText("2 of 2 tests failed")).toBeTruthy();
    expect(progress.snapshot.xp).toBe(0);
    expect(domain.lessonStatus(progress.snapshot, "demo", "grow")).toMatchObject({
      attempts: 1,
      failedSubmits: 1,
    });
  });

  it("submitting the same lesson again explains there is no new XP", async () => {
    const { progress } = await setup(() => ({ junitXml: PASS }));
    await ready();
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    expect(await screen.findByText("+24 XP")).toBeTruthy();
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    expect(await screen.findByText(/no new XP/)).toBeTruthy();
    expect(progress.snapshot.xp).toBe(24);
  });

  it("if progress cannot be saved the test results still show, with a clear message", async () => {
    const memory = testing.createInMemoryEventStore();
    const failing: ports.EventStore = {
      read: (after) => memory.read(after),
      append: (event) =>
        event.type === "TestRunFinished"
          ? Promise.reject(new Error("event log: disk full"))
          : memory.append(event),
    };
    await setup(() => ({ junitXml: PASS }), { store: failing });
    await ready();
    press({ key: "Enter", ctrlKey: true, shiftKey: true });
    expect(await screen.findByText("All 2 tests passed")).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toContain("disk full");
  });
});
