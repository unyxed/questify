import { expect, test } from "@playwright/test";
import { runCommand } from "./support/flows";
import { launchApp, type RunningApp } from "./support/launch";
import { makeRoot, readLogs, type Layout } from "./support/root";

let layout: Layout;
let app: RunningApp;

test.beforeAll(async () => {
  layout = makeRoot();
  app = await launchApp(layout.root);
});

test.afterAll(async () => {
  await app.close();
});

test("command bar: liquid glass toggles data-glass, and back", async () => {
  const { page } = app;
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-glass", "off");
  await runCommand(page, "Theme: liquid glass");
  await expect(root).toHaveAttribute("data-glass", "on");
  await runCommand(page, "Theme: default look");
  await expect(root).toHaveAttribute("data-glass", "off");
});

test("command bar: the studio theme shows a portrait loaded through the CSP and asset command", async () => {
  const { page } = app;
  // The studio theme is a dark theme; pin dark mode so the result does not depend on the OS scheme.
  await runCommand(page, "Theme: dark");
  await runCommand(page, "Theme: studio (portrait)");
  const portrait = page.locator('.home-portrait [data-slot-file="portrait.png"] img');
  await expect(portrait).toBeVisible();
  await expect(portrait).toHaveAttribute("src", /^blob:/);
  const loaded = await portrait.evaluate((img: HTMLImageElement) => ({
    width: img.naturalWidth,
    complete: img.complete,
  }));
  expect(loaded.complete).toBe(true);
  expect(loaded.width).toBeGreaterThan(0);
  await expect(page.getByRole("region", { name: "Notifications" })).toHaveCount(0);
  expect(readLogs(layout)).not.toMatch(/\bERROR\b/);
});

test.fixme("command bar: the studio theme applies in light mode too", async () => {
  // Bug: "Theme: studio (portrait)" only sets themes.dark = studio-dark. With the mode on light
  // (or on system with a light OS) the command succeeds but nothing changes and no portrait shows.
  const { page } = app;
  await runCommand(page, "Theme: light");
  await runCommand(page, "Theme: studio (portrait)");
  await expect(page.locator('.home-portrait [data-slot-file="portrait.png"] img')).toBeVisible();
});
