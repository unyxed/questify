import { beforeEach, describe, expect, it } from "vitest";
import {
  createInMemoryConfigStore,
  type InMemoryConfigStore,
} from "../testing/in-memory-config-store";
import { AppConfig } from "./app-config";

const DEFAULT_TEXT = '# questify config\nformat_version = 1\n[logging]\nlevel = "info"\n';

let store: InMemoryConfigStore;
let config: AppConfig;

beforeEach(() => {
  store = createInMemoryConfigStore();
  config = new AppConfig({ store, defaultText: DEFAULT_TEXT });
});

describe("AppConfig.load", () => {
  it("writes the commented default on first run and loads it without issues", async () => {
    await config.load();
    expect(store.text).toBe(DEFAULT_TEXT);
    expect(config.state.ready).toBe(true);
    expect(config.state.config.logging.level).toBe("info");
    expect(config.state.issues).toEqual([]);
  });

  it("never overwrites the user's file", async () => {
    store.text = '[logging]\nlevel = "debug"\n';
    await config.load();
    expect(store.text).toBe('[logging]\nlevel = "debug"\n');
    expect(config.state.config.logging.level).toBe("debug");
  });

  it("uses defaults and reports a plain-language issue when the file is broken", async () => {
    store.text = "[logging\nlevel =";
    await config.load();
    expect(config.state.config.logging.level).toBe("info");
    expect(config.state.issues).toHaveLength(1);
    expect(config.state.issues[0]).toMatchObject({ file: "config.toml", severity: "error" });
    expect(config.state.issues[0]?.message).toMatch(/TOML/);
  });

  it("reports which key is wrong when the file parses but does not validate", async () => {
    store.text = '[logging]\nlevel = "loud"\n';
    await config.load();
    expect(config.state.config.logging.level).toBe("info");
    expect(config.state.issues[0]?.message).toContain("logging.level");
  });

  it("notifies subscribers when loading finishes", async () => {
    let calls = 0;
    config.subscribe(() => (calls += 1));
    await config.load();
    expect(calls).toBe(1);
  });

  it("updateAI updates provider, writes to store, and notifies subscribers", async () => {
    await config.load();
    let notified = 0;
    config.subscribe(() => (notified += 1));

    await config.updateAI({ provider: "antigravity_cli", timeout_seconds: 45 });
    expect(config.state.config.ai.provider).toBe("antigravity_cli");
    expect(config.state.config.ai.timeout_seconds).toBe(45);
    expect(store.text).toContain("antigravity_cli");
    expect(notified).toBe(1);
  });
});

describe("AppConfig targets (ADR 0013)", () => {
  it("setLinuxDistro sets, changes and clears the default distro", async () => {
    await config.load();
    await config.setLinuxDistro("Ubuntu-22.04");
    expect(config.state.config.targets.linux.distro).toBe("Ubuntu-22.04");
    expect(store.text).toContain("Ubuntu-22.04");
    await config.setLinuxDistro("Debian");
    expect(config.state.config.targets.linux.distro).toBe("Debian");
    await config.setLinuxDistro(undefined);
    expect(config.state.config.targets.linux.distro).toBeUndefined();
  });

  it("setCourseDistro writes per-course overrides and clears the table when the last one goes", async () => {
    await config.load();
    await config.setCourseDistro("rust-course", "Debian");
    expect(config.state.config.targets.linux.courses).toEqual({ "rust-course": "Debian" });
    expect(store.text).toContain("[targets.linux.courses]");
    await config.setCourseDistro("rust-course", "Arch");
    expect(config.state.config.targets.linux.courses).toEqual({ "rust-course": "Arch" });
    await config.setCourseDistro("rust-course", undefined);
    expect(config.state.config.targets.linux.courses).toBeUndefined();
    expect(store.text).not.toContain("[targets.linux.courses]");
  });

  it("refuses a distro name that is not a distro name", async () => {
    await config.load();
    await expect(config.setLinuxDistro("../evil")).rejects.toThrow(/Invalid config/);
    await expect(config.setCourseDistro("c", "a b")).rejects.toThrow(/Invalid config/);
    // The file was never written with the bad value.
    expect(store.text).toBe(DEFAULT_TEXT);
  });
});
