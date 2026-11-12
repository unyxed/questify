import { describe, expect, it } from "vitest";
import { isSafeCourseFolder, isSafeRepoPath, utf8Length } from "./repo-path";

describe("isSafeRepoPath", () => {
  it.each([
    "",
    "course.toml",
    "lessons/01-grow/lesson.toml",
    "a/b.c/d-e_f",
    ".gitignore",
    "console.log", // starts like CON but is not a device name
    "com10",
    "lessons/nullable",
    "😀".repeat(200), // 200 characters, however they are counted
  ])("accepts %j", (p) => {
    expect(isSafeRepoPath(p)).toBe(true);
  });

  it.each([
    "CON",
    "con",
    "lessons/01/NUL",
    "aux.txt",
    "COM1.log",
    "lpt9",
    "Prn.x.y",
    " nul ", // padded: Windows trims it
  ])("rejects the Windows device name %j", (p) => {
    expect(isSafeRepoPath(p)).toBe(false);
  });

  it.each(["name.", "name ", "lessons/x./y", "lessons/x /y", "a$b", "x\u007f", "x\u0085"])(
    "rejects the aliasing or control form %j",
    (p) => {
      expect(isSafeRepoPath(p)).toBe(false);
    },
  );

  it.each([
    "../x",
    "a/../b",
    "a/./b",
    "/abs",
    "a/",
    "a//b",
    "a\\b",
    "C:/x",
    "c:x",
    "file.txt:stream",
    "a\u0000b",
    "a\nb",
    "x".repeat(300),
  ])("rejects %j", (p) => {
    expect(isSafeRepoPath(p)).toBe(false);
  });
});

describe("isSafeCourseFolder", () => {
  it("accepts one safe segment and rejects separators and empty names", () => {
    expect(isSafeCourseFolder("hello-lists")).toBe(true);
    expect(isSafeCourseFolder("")).toBe(false);
    expect(isSafeCourseFolder("a/b")).toBe(false);
    expect(isSafeCourseFolder("..")).toBe(false);
  });
});

describe("utf8Length", () => {
  it("counts UTF-8 bytes", () => {
    expect(utf8Length("")).toBe(0);
    expect(utf8Length("abc")).toBe(3);
    expect(utf8Length("é")).toBe(2);
    expect(utf8Length("€")).toBe(3);
    expect(utf8Length("😀")).toBe(4);
  });
});
