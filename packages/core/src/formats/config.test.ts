import { describe, expect, it } from "vitest";
import { parseConfigFile } from "./config";

describe("parseConfigFile (config.toml)", () => {
  it("fills every default from an empty file", () => {
    const r = parseConfigFile("");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual({
        format_version: 1,
        logging: { level: "info" },
        targets: { linux: {} },
        library: { roots: [] },
      });
    }
  });

  it("reads the library roots, and rejects an empty root or a non-list", () => {
    const ok = parseConfigFile('[library]\nroots = ["~/questify/courses", "D:/courses"]');
    expect(ok.ok && ok.value.library.roots).toEqual(["~/questify/courses", "D:/courses"]);
    expect(parseConfigFile('[library]\nroots = [""]').ok).toBe(false);
    expect(parseConfigFile('[library]\nroots = "~/courses"').ok).toBe(false);
  });

  it("reads explicit choices, including the Linux distro", () => {
    const r = parseConfigFile(
      [
        "format_version = 1",
        "[logging]",
        'level = "debug"',
        "[targets.linux]",
        'distro = "Ubuntu-22.04"',
      ].join("\n"),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.logging.level).toBe("debug");
      expect(r.value.targets.linux.distro).toBe("Ubuntu-22.04");
    }
  });

  it("explains invalid TOML in plain words", () => {
    const r = parseConfigFile("[logging\nlevel = ");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/not valid TOML/i);
  });

  it("rejects an unknown level, unknown keys, and a distro that looks like a path", () => {
    expect(parseConfigFile('[logging]\nlevel = "loud"').ok).toBe(false);
    expect(parseConfigFile("colour = 1").ok).toBe(false);
    expect(parseConfigFile('[targets.linux]\ndistro = "../evil"').ok).toBe(false);
    expect(parseConfigFile('[targets.linux]\ndistro = "a b"').ok).toBe(false);
  });

  it("refuses a newer format version", () => {
    const r = parseConfigFile("format_version = 2");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join("\n")).toMatch(/format_version/);
  });

  it("names the offending key", () => {
    const r = parseConfigFile('[logging]\nlevel = "loud"');
    if (r.ok) throw new Error("expected failure");
    expect(r.errors.join("\n")).toContain("logging.level");
  });
});
