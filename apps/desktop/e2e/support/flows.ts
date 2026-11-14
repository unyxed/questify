import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "./root";

export const LESSON_TITLE = "Return a new list";
const SOLUTION = join(
  REPO,
  "examples",
  "courses",
  "hello-lists",
  "lessons",
  "01-grow",
  "solution",
  "grow.py",
);

/** The numbers Home shows, as plain text, for before/after comparisons. */
export interface HomeNumbers {
  readonly ring: string;
  readonly streak: string;
  readonly heatmap: string;
}

export function home(page: Page) {
  return page.getByRole("region", { name: "Home" });
}

export async function goTo(page: Page, screen: string): Promise<void> {
  await page
    .getByRole("navigation", { name: "Screens" })
    .getByRole("button", { name: screen })
    .click();
}

export async function readHome(page: Page): Promise<HomeNumbers> {
  const region = home(page);
  await expect(region.getByLabel(/ XP, level /)).toBeVisible();
  const ring = (await region.getByLabel(/ XP, level /).getAttribute("aria-label")) ?? "";
  const streak = (
    await region
      .locator("dt", { hasText: "Streak" })
      .locator("xpath=following-sibling::dd[1]")
      .innerText()
  ).trim();
  const heatmap =
    (await region.getByRole("img", { name: /lessons? completed/ }).getAttribute("aria-label")) ??
    "";
  return { ring, streak, heatmap };
}

/** Opens the Command bar (Ctrl+K), runs the command whose title matches, and waits for it to close. */
export async function runCommand(page: Page, title: string): Promise<void> {
  await page.keyboard.press("Control+K");
  const bar = page.getByRole("dialog", { name: "Command bar" });
  await bar.getByPlaceholder("Type a command…").fill(title);
  await bar.getByRole("option", { name: title, exact: true }).click();
  await expect(bar).toBeHidden();
}

/** Home -> Start -> the quest screen with the editor loaded. */
export async function openFirstLesson(page: Page): Promise<void> {
  await home(page)
    .getByRole("button", { name: /^(Start|Continue)/ })
    .click();
  await expect(page.getByRole("heading", { name: LESSON_TITLE, level: 1 }).first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Code editor" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Run/ })).toBeEnabled();
}

/** Replaces the editor text with the lesson's reference solution (as typed input, not a file write). */
export async function typeSolution(page: Page): Promise<void> {
  const editor = page.getByRole("textbox", { name: "Code editor" });
  await editor.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.insertText(readFileSync(SOLUTION, "utf8"));
  await expect(editor).toContainText("return [*items, x]");
}
