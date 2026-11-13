import { describe, expect, it } from "vitest";
import { parseSettingsFile } from "./settings";

describe("parseSettingsFile", () => {
  it("fills every default from an empty object", () => {
    const r = parseSettingsFile("{}");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual({
        format_version: 1,
        theme: "system",
        themes: { light: "default-light", dark: "default-dark" },
        layout: "study",
        reduceMotion: "system",
        glass: "auto",
        editor: { vim: false, animatedCaret: true },
      });
    }
  });

  it("reads the glass setting and refuses other values", () => {
    expect(parseSettingsFile(JSON.stringify({ glass: "off" })).ok).toBe(true);
    expect(parseSettingsFile(JSON.stringify({ glass: "on" })).ok).toBe(false);
  });

  it("keeps explicit choices", () => {
    const r = parseSettingsFile(JSON.stringify({ theme: "light", reduceMotion: "on" }));
    expect(r.ok && r.value.theme).toBe("light");
    expect(r.ok && r.value.reduceMotion).toBe("on");
  });

  it("reads the editor settings, filling the ones left out", () => {
    const r = parseSettingsFile(JSON.stringify({ editor: { vim: true } }));
    expect(r.ok && r.value.editor).toEqual({ vim: true, animatedCaret: true });
    expect(parseSettingsFile(JSON.stringify({ editor: { vim: "yes" } })).ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ editor: { bogus: 1 } })).ok).toBe(false);
  });

  it("rejects values outside the allowed set and unknown keys", () => {
    expect(parseSettingsFile(JSON.stringify({ theme: "sepia" })).ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ colour: "red" })).ok).toBe(false);
  });

  it("rejects path-like theme and layout names (they are file names, not paths)", () => {
    expect(parseSettingsFile(JSON.stringify({ layout: "../escape" })).ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ themes: { light: "a/b", dark: "x" } })).ok).toBe(
      false,
    );
  });
});
