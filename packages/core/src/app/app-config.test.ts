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
