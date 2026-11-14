import { app, domain, formats, testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import { known } from "../shell/registry";
import { shippedConfigToml, shippedDefaults } from "./defaults";

describe("shipped config.toml", () => {
  it("parses, and means the same as an empty file (all defaults)", () => {
    const shipped = formats.parseConfigFile(shippedConfigToml);
    expect(shipped.ok).toBe(true);
    expect(formats.parseConfigFile("")).toEqual(shipped);
  });
});

describe("shipped default files", () => {
  it("settings parse and equal the schema defaults", () => {
    const r = formats.parseSettingsFile(shippedDefaults.settings);
    expect(r.ok).toBe(true);
    expect(formats.parseSettingsFile("{}")).toEqual(r);
  });

  it.each(Object.entries(shippedDefaults.themes))(
    "theme %s parses and meets AA contrast untouched",
    (_name, text) => {
      const r = formats.parseThemeFile(text);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      const out = domain.clampThemeContrast(r.value.colors);
      expect(out.warnings).toEqual([]);
      expect(out.colors).toEqual(r.value.colors);
    },
  );

  it("ships one light and one dark theme, matching the names in settings", () => {
    const settings = formats.parseSettingsFile(shippedDefaults.settings);
    if (!settings.ok) throw new Error("settings invalid");
    const scheme = (name: string) => {
      const r = formats.parseThemeFile(shippedDefaults.themes[name] ?? "");
      return r.ok ? r.value.scheme : undefined;
    };
    expect(scheme(settings.value.themes.light)).toBe("light");
    expect(scheme(settings.value.themes.dark)).toBe("dark");
  });

  it.each(Object.entries(shippedDefaults.layouts))(
    "layout %s parses and only uses ids the shell knows",
    (_name, text) => {
      const r = formats.parseLayoutFile(text);
      expect(r.ok).toBe(true);
      if (r.ok) expect(formats.layoutIssues(r.value, known)).toEqual([]);
    },
  );

  it("includes the layout named in settings", () => {
    const settings = formats.parseSettingsFile(shippedDefaults.settings);
    if (!settings.ok) throw new Error("settings invalid");
    expect(Object.keys(shippedDefaults.layouts)).toContain(settings.value.layout);
  });
});

describe("the shipped folder theme", () => {
  it("installs as a folder on first run and shows its portrait with no issues", async () => {
    const space = testing.createInMemoryUserSpace();
    space.files.set("settings/settings", JSON.stringify({ themes: { dark: "studio-dark" } }));
    const shell = new app.ShellConfig({ userSpace: space, defaults: shippedDefaults, known });
    await shell.start("dark");
    expect(shell.state.issues).toEqual([]);
    expect(shell.state.theme.name).toBe("studio-dark");
    const portrait = shell.state.art.portrait;
    expect(portrait?.alt).not.toBe("");
    expect(portrait?.bytes.length).toBeGreaterThan(0);
    expect(portrait?.bytes.length).toBeLessThan(8 * 1024);
  });

  it("a theme the user already has is not replaced", async () => {
    const space = testing.createInMemoryUserSpace();
    space.files.set("theme/studio-dark", "mine");
    await space.ensureDefaults([
      {
        kind: "theme",
        name: "studio-dark",
        content: "shipped",
        assets: [{ file: "a.png", base64: "AAAA" }],
      },
    ]);
    expect(space.files.get("theme/studio-dark")).toBe("mine");
    expect(space.assets.size).toBe(0);
  });
});
