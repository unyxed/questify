import { describe, expect, it } from "vitest";
import { parseChaptersFile } from "./chapters";

const base = `
format_version = 1
video = "video.mp4"
duration = 3600.0

[[chapters]]
id = "ch01"
title = "Why pointers exist"
start = 0.0
end = 312.4
concept = "A pointer is an address that lets code refer to data without copying it."
summary = "Why we need addresses."
key_terms = ["pointer", "address", "dereference"]
difficulty = 2
estimated_practice_minutes = 12
quest = "Implement swap(a, b) using pointers."
`;

function errorsOf(text: string): string {
  const r = parseChaptersFile(text);
  if (r.ok) throw new Error("expected chapters.toml to be rejected");
  return r.errors.join("\n");
}

describe("parseChaptersFile", () => {
  it("accepts the documented example", () => {
    const r = parseChaptersFile(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.chapters[0]).toMatchObject({ id: "ch01", start: 0, end: 312.4, difficulty: 2 });
    expect(r.value.chapters[0]?.key_terms).toEqual(["pointer", "address", "dereference"]);
  });

  it("defaults the optional summary and key terms", () => {
    const text = base.replace(/summary = .*\n/, "").replace(/key_terms = .*\n/, "");
    const r = parseChaptersFile(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.chapters[0]?.summary).toBe("");
      expect(r.value.chapters[0]?.key_terms).toEqual([]);
    }
  });

  it.each([
    [
      "a chapter that ends before it starts",
      base.replace("end = 312.4", "end = -1.0"),
      "chapters.0",
    ],
    ["a chapter with zero length", base.replace("end = 312.4", "end = 0.0"), "chapters.0"],
    [
      "a negative start",
      base.replace("start = 0.0", "start = -2.0").replace("end = 312.4", "end = 10.0"),
      "chapters.0.start",
    ],
    ["difficulty 7", base.replace("difficulty = 2", "difficulty = 7"), "chapters.0.difficulty"],
    ["an id that is not a slug", base.replace('"ch01"', '"Ch 01"'), "chapters.0.id"],
    ["a missing quest", base.replace(/quest = .*\n/, ""), "chapters.0.quest"],
    ["a zero duration", base.replace("duration = 3600.0", "duration = 0.0"), "duration"],
    ["a missing video name", base.replace('video = "video.mp4"\n', ""), "video"],
    [
      "format_version 2",
      base.replace("format_version = 1", "format_version = 2"),
      "format_version",
    ],
    ["an unknown key", base.replace("quest =", 'colour = "red"\nquest ='), "colour"],
  ])("rejects %s", (_name, text, where) => {
    expect(errorsOf(text)).toContain(where);
  });
});
