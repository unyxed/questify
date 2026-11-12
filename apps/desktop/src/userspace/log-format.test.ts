import { testing } from "@questify/core";
import { describe, expect, it } from "vitest";
import { createIssueLogger, formatLogLine } from "./log-format";

describe("formatLogLine", () => {
  it("returns the bare message without fields", () => {
    expect(formatLogLine("started")).toBe("started");
    expect(formatLogLine("started", {})).toBe("started");
  });

  it("appends key=value pairs, quoting values that contain spaces or quotes", () => {
    expect(formatLogLine("loaded", { count: 3, ok: true, file: "a b.json", q: 'say "hi"' })).toBe(
      'loaded count=3 ok=true file="a b.json" q="say \\"hi\\""',
    );
  });
});

describe("createIssueLogger", () => {
  const issue = (message: string, severity: "error" | "warning" = "error") => ({
    file: "themes/x.json",
    severity,
    message,
  });

  it("logs each problem once, with the right level", () => {
    const logger = testing.createRecordingLogger();
    const log = createIssueLogger(logger);
    log([issue("bad"), issue("careful", "warning")]);
    log([issue("bad"), issue("careful", "warning")]);
    expect(logger.entries.map((e) => [e.level, e.message])).toEqual([
      ["error", "themes/x.json: bad"],
      ["warn", "themes/x.json: careful"],
    ]);
  });

  it("logs a problem again after it was fixed and came back", () => {
    const logger = testing.createRecordingLogger();
    const log = createIssueLogger(logger);
    log([issue("bad")]);
    log([]);
    log([issue("bad")]);
    expect(logger.entries.map((e) => e.level)).toEqual(["error", "info", "error"]);
  });

  it("notes when a problem is fixed", () => {
    const logger = testing.createRecordingLogger();
    const log = createIssueLogger(logger);
    log([issue("bad")]);
    log([]);
    expect(logger.entries.at(-1)).toMatchObject({
      level: "info",
      message: "themes/x.json: fixed (was: bad)",
    });
  });
});
