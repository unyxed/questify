import { describe, expect, it } from "vitest";
import { parseLessonFile } from "./lesson";

const base = `
format_version = 1
id = "grow"
title = "Return a new list"
kind = "code"
concept = "Copying vs mutating a list"
difficulty = 2
estimated_minutes = 10
xp = 20
xp_rationale = "One new idea, tiny function."

[provenance]
teaching = "ai-written"
practice = "ai-written"

[run]
preset = "python-pytest"
command = ["python", "-m", "pytest", "-q", "--junitxml={results}"]
edit = ["grow.py"]
`;

/** Replaces `from` with `to` in the base lesson (and fails loudly if `from` is not there). */
function mod(from: string, to: string, text = base): string {
  if (!text.includes(from)) throw new Error(`fixture does not contain: ${from}`);
  return text.replace(from, to);
}

function errorsOf(text: string): string {
  const r = parseLessonFile(text);
  if (r.ok) throw new Error("expected the lesson to be rejected");
  return r.errors.join("\n");
}

describe("parseLessonFile: valid lessons", () => {
  it("accepts the smallest code lesson and fills defaults", () => {
    const r = parseLessonFile(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.kind).toBe("code");
    expect(r.value.run?.timeout_seconds).toBe(20);
    expect(r.value.hints).toEqual([]);
    expect(r.value.skills).toEqual([]);
    expect(r.value.steps).toEqual([]);
    expect(r.value.sources).toEqual([]);
  });

  it("accepts a quiz lesson that has no [run] table", () => {
    const quiz = base.slice(0, base.indexOf("[run]")).replace('kind = "code"', 'kind = "quiz"');
    expect(parseLessonFile(quiz).ok).toBe(true);
  });

  it("accepts a full lesson: sources, run target, hints, skills and every step type", () => {
    const full = `${mod('edit = ["grow.py"]', 'edit = ["grow.py"]\ntimeout_seconds = 60\ntarget = "linux"')}
[[sources]]
ref = "python-docs"
location = "5.1 More on Lists"

[[hints]]
tier = 1
text = "What happens to the original?"

[[hints]]
tier = 3
text = "Copy first."

[[skills]]
id = "python.lists.copying"
share = 0.7

[[skills]]
id = "systems.memory.pointer-aliasing"
share = 0.3

[[steps]]
type = "video"
location = "video.mp4"
start = 200.0
end = 540.0
note = "Watch the segment on list copying."

[[steps]]
type = "url"
location = "https://docs.python.org/3/tutorial/datastructures.html"

[[steps]]
type = "file"
location = "notes/lists.md"

[[steps]]
type = "text"
note = "Lists are mutable: methods like append change them in place."
`;
    const r = parseLessonFile(full);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.run?.target).toBe("linux");
    expect(r.value.run?.timeout_seconds).toBe(60);
    expect(r.value.hints.map((h) => h.tier)).toEqual([1, 3]);
    expect(r.value.steps.map((s) => s.type)).toEqual(["video", "url", "file", "text"]);
  });
});

describe("parseLessonFile: rejected lessons name the problem", () => {
  const cases: [string, string, string][] = [
    ["a missing title", mod('title = "Return a new list"\n', ""), "title"],
    ["difficulty 0", mod("difficulty = 2", "difficulty = 0"), "difficulty"],
    ["difficulty 6", mod("difficulty = 2", "difficulty = 6"), "difficulty"],
    ["a fractional difficulty", mod("difficulty = 2", "difficulty = 2.5"), "difficulty"],
    ["an unknown kind", mod('kind = "code"', 'kind = "read"'), "kind"],
    ["an id that is not a slug", mod('id = "grow"', 'id = "Bad Id"'), "id"],
    ["zero xp", mod("xp = 20", "xp = 0"), "xp"],
    [
      "an empty xp rationale",
      mod('xp_rationale = "One new idea, tiny function."', 'xp_rationale = ""'),
      "xp_rationale",
    ],
    ["zero minutes", mod("estimated_minutes = 10", "estimated_minutes = 0"), "estimated_minutes"],
    [
      "a bad provenance value",
      mod('teaching = "ai-written"', 'teaching = "robot"'),
      "provenance.teaching",
    ],
    [
      "an execution target that is not host or linux",
      mod('edit = ["grow.py"]', 'edit = ["grow.py"]\ntarget = "wsl"'),
      "run.target",
    ],
    [
      "a zero timeout",
      mod('edit = ["grow.py"]', 'edit = ["grow.py"]\ntimeout_seconds = 0'),
      "run.timeout_seconds",
    ],
    [
      "a timeout over 120 seconds",
      mod('edit = ["grow.py"]', 'edit = ["grow.py"]\ntimeout_seconds = 121'),
      "run.timeout_seconds",
    ],
    ["an empty edit list", mod('edit = ["grow.py"]', "edit = []"), "run.edit"],
    ["an unknown key", mod("[provenance]", 'colour = "red"\n\n[provenance]'), "colour"],
    ["format_version 2", mod("format_version = 1", "format_version = 2"), "format_version"],
    ["hint tier 4", `${base}\n[[hints]]\ntier = 4\ntext = "x"\n`, "hints.0.tier"],
    ["hint tier 0", `${base}\n[[hints]]\ntier = 0\ntext = "x"\n`, "hints.0.tier"],
    ["an empty hint", `${base}\n[[hints]]\ntier = 1\ntext = ""\n`, "hints.0.text"],
    ["a skill share of 0", `${base}\n[[skills]]\nid = "a.b"\nshare = 0\n`, "skills.0.share"],
    ["a skill share above 1", `${base}\n[[skills]]\nid = "a.b"\nshare = 1.5\n`, "skills.0.share"],
    [
      "an uppercase skill id",
      `${base}\n[[skills]]\nid = "Python.Lists"\nshare = 1\n`,
      "skills.0.id",
    ],
    ["a source without a ref", `${base}\n[[sources]]\nlocation = "x"\n`, "sources.0.ref"],
    [
      "a step of unknown type",
      `${base}\n[[steps]]\ntype = "audio"\nlocation = "x"\n`,
      "steps.0.type",
    ],
    [
      "a video step with end before start",
      `${base}\n[[steps]]\ntype = "video"\nlocation = "v.mp4"\nstart = 50.0\nend = 10.0\n`,
      "steps.0",
    ],
    [
      "a video step with only a start",
      `${base}\n[[steps]]\ntype = "video"\nlocation = "v.mp4"\nstart = 5.0\n`,
      "steps.0",
    ],
    ["a url step without a location", `${base}\n[[steps]]\ntype = "url"\n`, "steps.0.location"],
    ["a text step without text", `${base}\n[[steps]]\ntype = "text"\n`, "steps.0.note"],
  ];

  // Each message starts with the field path and a colon, so "id" cannot match "invalid".
  it.each(cases)("%s", (_name, text, where) => {
    const needle = where === "colour" ? where : `\n${where}:`;
    expect(`\n${errorsOf(text)}`).toContain(needle);
  });

  it("rejects extra keys inside a step (a text step has no location)", () => {
    const text = `${base}\n[[steps]]\ntype = "text"\nnote = "hi"\nlocation = "x.md"\n`;
    expect(errorsOf(text)).toContain("location");
  });

  it("explains invalid TOML in plain words", () => {
    expect(errorsOf('title = "unterminated')).toMatch(/not valid TOML/i);
  });
});
