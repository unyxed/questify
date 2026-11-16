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
        ai: { provider: "none", timeout_seconds: 60 },
      });
    }
  });

  it("reads the library roots, and rejects an empty root or a non-list", () => {
    const ok = parseConfigFile('[library]\nroots = ["~/questify/courses", "D:/courses"]');
    expect(ok.ok && ok.value.library.roots).toEqual(["~/questify/courses", "D:/courses"]);
    expect(parseConfigFile('[library]\nroots = [""]').ok).toBe(false);
    expect(parseConfigFile('[library]\nroots = "~/courses"').ok).toBe(false);
  });

  it("reads explicit choices, including the Linux distro and per-course overrides", () => {
    const r = parseConfigFile(
      [
        "format_version = 1",
        "[logging]",
        'level = "debug"',
        "[targets.linux]",
        'distro = "Ubuntu-22.04"',
        "[targets.linux.courses]",
        'rust-course = "Debian"',
      ].join("\n"),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.logging.level).toBe("debug");
      expect(r.value.targets.linux.distro).toBe("Ubuntu-22.04");
      expect(r.value.targets.linux.courses).toEqual({ "rust-course": "Debian" });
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
    expect(parseConfigFile('[targets.linux.courses]\n"rust-course" = "../evil"').ok).toBe(false);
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

  it("parses valid AI provider configurations", () => {
    const r1 = parseConfigFile('[ai]\nprovider = "claude_code_cli"\ntimeout_seconds = 45');
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.value.ai.provider).toBe("claude_code_cli");
      expect(r1.value.ai.timeout_seconds).toBe(45);
    }

    const r2 = parseConfigFile(
      [
        "[ai]",
        'provider = "openai_compat_http"',
        "[ai.openai_compat_http]",
        'base_url = "http://localhost:11434/v1"',
        'model = "deepseek-coder"',
        'api_key_env = "MY_KEY"',
      ].join("\n"),
    );
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.value.ai.provider).toBe("openai_compat_http");
      expect(r2.value.ai.openai_compat_http?.model).toBe("deepseek-coder");
      expect(r2.value.ai.openai_compat_http?.api_key_env).toBe("MY_KEY");
    }

    const r3 = parseConfigFile('[ai]\nprovider = "antigravity_cli"');
    expect(r3.ok).toBe(true);
    if (r3.ok) {
      expect(r3.value.ai.provider).toBe("antigravity_cli");
    }
  });

  it("rejects unknown AI providers or invalid timeouts", () => {
    expect(parseConfigFile('[ai]\nprovider = "skynet"').ok).toBe(false);
    expect(parseConfigFile("[ai]\ntimeout_seconds = 0").ok).toBe(false);
    expect(parseConfigFile("[ai]\ntimeout_seconds = 99999").ok).toBe(false);
  });
});
