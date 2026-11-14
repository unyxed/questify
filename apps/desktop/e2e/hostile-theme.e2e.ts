import { expect, test } from "@playwright/test";
import { launchApp, type RunningApp } from "./support/launch";
import { makeRoot, writeUserSpace, type Layout } from "./support/root";

let layout: Layout;
let app: RunningApp;

const SETTINGS = {
  format_version: 1,
  theme: "dark",
  themes: { light: "default-light", dark: "hostile" },
  layout: "study",
  reduceMotion: "system",
  editor: { vim: false, animatedCaret: true },
};

const THEME = {
  format_version: 2,
  name: "Hostile",
  scheme: "dark",
  colors: {
    bg: "#0e0f12",
    surface: "#16181d",
    line: "#262a31",
    text: "#e6e7ea",
    muted: "#8a909c",
    accent: "#5b8cff",
    focus: "#7aa2ff",
    success: "#4cc38a",
    warn: "#e0b04c",
    danger: "#ef6b6b",
  },
  font: { ui: "system-ui, sans-serif", mono: "ui-monospace, monospace" },
  radius: { sm: 4, md: 8 },
  art: { portrait: { file: "portrait.png", alt: "A portrait that is not an image" } },
};

test.beforeAll(async () => {
  layout = makeRoot();
  writeUserSpace(layout, "settings.json", JSON.stringify(SETTINGS, null, 2));
  writeUserSpace(layout, "themes/hostile/theme.json", JSON.stringify(THEME, null, 2));
  // Over the 2 MB cap and not an image: the name says PNG, the bytes are text.
  writeUserSpace(
    layout,
    "themes/hostile/assets/portrait.png",
    Buffer.alloc(2_500_000, "not a png "),
  );
  app = await launchApp(layout.root);
});

test.afterAll(async () => {
  await app.close();
});

test("a hostile portrait is refused: the app stays usable and an issue names the file", async () => {
  const { page } = app;
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const notices = page.getByRole("region", { name: "Notifications" });
  await expect(notices).toContainText("portrait.png");
  await expect(page.locator('[data-slot-file="portrait.png"]')).toHaveCount(0);
  await expect(page.locator(".home-portrait")).toHaveCount(0);
  // Still usable: the rest of the app answers.
  await page
    .getByRole("navigation", { name: "Screens" })
    .getByRole("button", { name: "Stats" })
    .click();
  await expect(page.getByRole("region", { name: "Stats" })).toBeVisible();
});
