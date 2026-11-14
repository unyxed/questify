import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { goTo, home, openFirstLesson, runCommand, typeSolution } from "./support/flows";
import { launchApp, type RunningApp } from "./support/launch";
import { makeRoot, type Layout } from "./support/root";

// Review screenshots at two window sizes. Output only (git-ignored), never compared to a baseline.
const OUT = join(dirname(fileURLToPath(import.meta.url)), "__screens__");
const SIZES = [
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1000x640", width: 1000, height: 640 },
] as const;

let layout: Layout;
let app: RunningApp;

test.beforeAll(async () => {
  layout = makeRoot();
  app = await launchApp(layout.root);
});

test.afterAll(async () => {
  await app.close();
});

async function resizeWindow(page: Page, width: number, height: number): Promise<void> {
  const session = await page.context().newCDPSession(page);
  try {
    const { windowId } = await session.send("Browser.getWindowForTarget");
    await session.send("Browser.setWindowBounds", { windowId, bounds: { width, height } });
  } finally {
    await session.detach();
  }
  await expect
    .poll(() => page.evaluate(() => [window.innerWidth, window.innerHeight]))
    .toEqual([width, height]);
}

async function shot(page: Page, size: string, name: string): Promise<void> {
  mkdirSync(join(OUT, size), { recursive: true });
  await page.screenshot({ path: join(OUT, size, `${name}.png`) });
}

test("screenshots: Home, Quest, Stats and the glass and studio themes at two window sizes", async () => {
  const { page } = app;
  // Give the screens something to show: one passed quest.
  await openFirstLesson(page);
  await typeSolution(page);
  await page.getByRole("button", { name: /^Submit/ }).click();
  await expect(
    page.getByRole("region", { name: "Tests" }).getByText(/Lesson complete/),
  ).toBeVisible();

  for (const size of SIZES) {
    await resizeWindow(page, size.width, size.height);
    await runCommand(page, "Theme: dark");
    await runCommand(page, "Theme: default look");
    await goTo(page, "Quest");
    await expect(page.getByRole("region", { name: "Tests" })).toBeVisible();
    await shot(page, size.name, "quest");
    await goTo(page, "Home");
    await expect(home(page)).toBeVisible();
    await shot(page, size.name, "home");
    await goTo(page, "Stats");
    await expect(page.getByRole("region", { name: "Courses" })).toContainText("1 of 1 lessons");
    await shot(page, size.name, "stats");

    await runCommand(page, "Theme: liquid glass");
    await expect(page.locator("html")).toHaveAttribute("data-glass", "on");
    await shot(page, size.name, "stats-glass");
    await goTo(page, "Home");
    await shot(page, size.name, "home-glass");

    await runCommand(page, "Theme: studio (portrait)");
    await expect(page.locator('.home-portrait [data-slot-file="portrait.png"] img')).toBeVisible();
    await shot(page, size.name, "home-studio");
    await runCommand(page, "Theme: default look");
  }
});
