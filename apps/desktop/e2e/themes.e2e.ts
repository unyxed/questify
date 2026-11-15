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

test("command bar: switch between light, dark, and system themes", async () => {
  const { page } = app;
  await runCommand(page, "Theme: light");
  await runCommand(page, "Theme: dark");
  await runCommand(page, "Theme: follow system");
  await expect(page.getByRole("region", { name: "Notifications" })).toHaveCount(0);
  expect(readLogs(layout)).not.toMatch(/\bERROR\b/);
});
