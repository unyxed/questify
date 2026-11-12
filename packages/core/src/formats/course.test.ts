import { describe, expect, it } from "vitest";
import { parseCourseFile } from "./course";

const base = `
format_version = 1
id = "hello-lists"
title = "Hello, lists"
version = "0.1.0"
`;

function errorsOf(text: string): string {
  const r = parseCourseFile(text);
  if (r.ok) throw new Error("expected the course to be rejected");
  return r.errors.join("\n");
}

describe("parseCourseFile: valid courses", () => {
  it("accepts the smallest course and fills defaults", () => {
    const r = parseCourseFile(base);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.requires).toEqual({ tools: [], gpu: false });
    expect(r.value.sources).toEqual([]);
    expect(r.value.chapters).toEqual([]);
    expect(r.value.prerequisites).toEqual({ courses: [] });
    expect(r.value.run).toBeUndefined();
  });

  it("accepts a full course", () => {
    const r = parseCourseFile(`${base}
language = "python"
summary = "A tiny example course."

[requires]
gpu = true
tools = [
  { name = "python", check = ["python", "--version"], min_version = "3.12" },
]

[run]
target = "linux"

[[sources]]
id = "python-docs"
title = "The Python Tutorial"
kind = "docs"
location = "https://docs.python.org/3/tutorial/datastructures.html"
license = "PSF (verify before sharing)"
provenance = "human"
retrieved_on = "2026-11-12"

[[chapters]]
id = "basics"
title = "List basics"
lessons = ["01-grow", "02-shrink"]

[prerequisites]
courses = ["python-basics"]
`);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.run?.target).toBe("linux");
    expect(r.value.requires.tools[0]?.min_version).toBe("3.12");
    expect(r.value.sources[0]?.kind).toBe("docs");
    expect(r.value.chapters[0]?.lessons).toEqual(["01-grow", "02-shrink"]);
  });
});

describe("parseCourseFile: rejected courses name the problem", () => {
  const cases: [string, string, string][] = [
    ["an id that is not a slug", base.replace('id = "hello-lists"', 'id = "Hello Lists"'), "id"],
    ["a missing title", base.replace('title = "Hello, lists"\n', ""), "title"],
    ["a version that is not semver", base.replace('"0.1.0"', '"1.0"'), "version"],
    [
      "format_version 3",
      base.replace("format_version = 1", "format_version = 3"),
      "format_version",
    ],
    ["an unknown key", `${base}\ncolour = "red"\n`, "colour"],
    [
      "a default target that is not host or linux",
      `${base}\n[run]\ntarget = "Ubuntu-22.04"\n`,
      "run.target",
    ],
    [
      "a tool check that is not an argument list",
      `${base}\n[requires]\ntools = [{ name = "python", check = "python --version" }]\n`,
      "requires.tools.0.check",
    ],
    [
      "an empty tool check",
      `${base}\n[requires]\ntools = [{ name = "python", check = [] }]\n`,
      "requires.tools.0.check",
    ],
    [
      "a source of unknown kind",
      `${base}\n[[sources]]\nid = "x"\ntitle = "T"\nkind = "podcast"\nlocation = "l"\nlicense = "MIT"\nprovenance = "human"\n`,
      "sources.0.kind",
    ],
    [
      "a source without a license",
      `${base}\n[[sources]]\nid = "x"\ntitle = "T"\nkind = "docs"\nlocation = "l"\nprovenance = "human"\n`,
      "sources.0.license",
    ],
    [
      "a source retrieved on a non-date",
      `${base}\n[[sources]]\nid = "x"\ntitle = "T"\nkind = "docs"\nlocation = "l"\nlicense = "MIT"\nprovenance = "human"\nretrieved_on = "yesterday"\n`,
      "sources.0.retrieved_on",
    ],
    [
      "a chapter lesson folder that looks like a path",
      `${base}\n[[chapters]]\nid = "c"\ntitle = "C"\nlessons = ["../escape"]\n`,
      "chapters.0.lessons.0",
    ],
    [
      "a chapter with no lessons",
      `${base}\n[[chapters]]\nid = "c"\ntitle = "C"\nlessons = []\n`,
      "chapters.0.lessons",
    ],
    [
      "a prerequisite that is not a slug",
      `${base}\n[prerequisites]\ncourses = ["Not A Slug"]\n`,
      "prerequisites.courses.0",
    ],
  ];

  // Each message starts with the field path and a colon, so "id" cannot match "invalid".
  it.each(cases)("%s", (_name, text, where) => {
    const needle = where === "colour" ? where : `\n${where}:`;
    expect(`\n${errorsOf(text)}`).toContain(needle);
  });

  it("explains an unquoted date in plain words", () => {
    const text = `${base}\n[[sources]]\nid = "x"\ntitle = "T"\nkind = "docs"\nlocation = "l"\nlicense = "MIT"\nprovenance = "human"\nretrieved_on = 2026-11-12\n`;
    expect(errorsOf(text)).toMatch(/in quotes/);
  });

  it("explains invalid TOML in plain words", () => {
    expect(errorsOf("[requires\nx =")).toMatch(/not valid TOML/i);
  });
});
