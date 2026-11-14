import { expect, test } from "@playwright/test";
import {
  LESSON_TITLE,
  goTo,
  home,
  openFirstLesson,
  readHome,
  typeSolution,
  type HomeNumbers,
} from "./support/flows";
import { launchApp, type RunningApp } from "./support/launch";
import { makeRoot, readLogs, type Layout } from "./support/root";

// One learner journey on one throwaway profile: first run, a quest, a restart, the Stats screen.
test.describe.configure({ mode: "serial" });

let layout: Layout;
let app: RunningApp | null = null;
let afterQuest: HomeNumbers;

test.beforeAll(async () => {
  layout = makeRoot();
  app = await launchApp(layout.root);
});

test.afterAll(async () => {
  await app?.close();
});

function running(): RunningApp {
  if (app === null) throw new Error("the app is not running");
  return app;
}

test("first run: Home shows the ring, level 1, streak 0, the Continue card and the heatmap", async () => {
  const { page } = running();
  const region = home(page);
  await expect(region.getByLabel("0 XP, level 1")).toBeVisible();
  await expect(region.getByText("Lv 1")).toBeVisible();
  await expect(
    region.locator("dt", { hasText: "Streak" }).locator("xpath=following-sibling::dd[1]"),
  ).toHaveText("0 days");
  await expect(region.getByRole("heading", { name: "Start your next quest" })).toBeVisible();
  await expect(region.getByText(LESSON_TITLE)).toBeVisible();
  await expect(region.getByRole("button", { name: /^Start/ })).toBeVisible();
  await expect(region.getByRole("img", { name: /No lessons completed/ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Notifications" })).toHaveCount(0);
  expect(readLogs(layout)).not.toMatch(/\bERROR\b/);
});

test("quest: the starter fails, the solution passes, XP and streak change on Home", async () => {
  const { page } = running();
  const before = await readHome(page);
  await openFirstLesson(page);

  await page.getByRole("button", { name: /^Run/ }).click();
  const tests = page.getByRole("region", { name: "Tests" });
  await expect(tests.getByText("3 of 3 tests failed")).toBeVisible();

  await typeSolution(page);
  await page.getByRole("button", { name: /^Submit/ }).click();
  await expect(tests.getByText("All 7 tests passed")).toBeVisible();
  await expect(tests.getByText(/Lesson complete/)).toBeVisible();
  await expect(tests.getByText(/\+\d+ XP/)).toBeVisible();

  await goTo(page, "Home");
  afterQuest = await readHome(page);
  expect(afterQuest.ring).not.toBe(before.ring);
  expect(afterQuest.ring).toMatch(/^[1-9]\d* XP, level \d+$/);
  expect(afterQuest.streak).toBe("1 day");
  expect(afterQuest.heatmap).toBe("1 lesson completed on 1 day in the last 52 weeks");
  expect(readLogs(layout)).not.toMatch(/\bERROR\b/);
});

test("restart: the same numbers come back from the event log", async () => {
  await running().close();
  app = null;
  app = await launchApp(layout.root);
  const after = await readHome(app.page);
  expect(after).toEqual(afterQuest);
  await expect(home(app.page).getByRole("heading", { name: "No quest waiting" })).toBeVisible();
});

test("stats: totals match Home", async () => {
  const { page } = running();
  await goTo(page, "Home");
  const numbers = await readHome(page);
  const [xp, level] = /^(\d+) XP, level (\d+)$/.exec(numbers.ring)?.slice(1) ?? [];
  await goTo(page, "Stats");
  const stats = page.getByRole("region", { name: "Stats" });
  const card = (label: string) =>
    stats.locator("div.stat-card", { has: page.locator("dt", { hasText: label }) });
  await expect(card("Level").locator("dd")).toHaveText(`Lv ${String(level)}`);
  await expect(card("Level")).toContainText(`${String(xp)} XP`);
  await expect(card("Streak").locator("dd")).toHaveText(numbers.streak);
  await expect(card("Lessons completed").locator("dd")).toHaveText("1");
  await expect(card("Submits").locator("dd")).toHaveText("1");
  await expect(stats.getByRole("region", { name: "Courses" })).toContainText("1 of 1 lessons");
});
