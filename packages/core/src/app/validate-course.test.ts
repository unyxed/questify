import { describe, expect, it } from "vitest";
import { RepoAccessError } from "../domain/errors";
import type { CourseRepo } from "../ports/course-repo";
import { createInMemoryCourseRepo } from "../testing/in-memory-course-repo";
import { SAMPLE_COURSE, lessonToml, sampleCourseFiles, type Files } from "../testing/sample-course";
import { CourseLibrary } from "./course-library";
import { validateCourse, type ValidationReport } from "./validate-course";

const L1 = `${SAMPLE_COURSE}/lessons/01-grow`;
const L2 = `${SAMPLE_COURSE}/lessons/02-shrink`;
const COURSE = `${SAMPLE_COURSE}/course.toml`;

async function validate(files: Files): Promise<ValidationReport> {
  const library = new CourseLibrary({ repo: createInMemoryCourseRepo(files) });
  return validateCourse(library, SAMPLE_COURSE);
}

/** Copy of the sample with `key` changed by `change` (text in, text out). */
function edit(key: string, change: (text: string) => string, files = sampleCourseFiles()): Files {
  const text = files[key];
  if (text === undefined) throw new Error(`sample has no ${key}`);
  return { ...files, [key]: change(text) };
}
const replace = (key: string, from: string, to: string, files = sampleCourseFiles()): Files =>
  edit(
    key,
    (t) => {
      if (!t.includes(from)) throw new Error(`${key} does not contain: ${from}`);
      return t.replace(from, to);
    },
    files,
  );
function remove(...keys: string[]): Files {
  const files = sampleCourseFiles();
  for (const key of keys) {
    if (!(key in files)) throw new Error(`sample has no ${key}`);
    Reflect.deleteProperty(files, key);
  }
  return files;
}
const set = (key: string, text: string, files = sampleCourseFiles()): Files => ({
  ...files,
  [key]: text,
});

describe("validateCourse: a valid course", () => {
  it("has no findings", async () => {
    const report = await validate(sampleCourseFiles());
    expect(report.findings).toEqual([]);
    expect(report.errors).toBe(0);
    expect(report.warnings).toBe(0);
    expect(report.lessons).toBe(2);
  });

  it("accepts a quiz lesson with only lesson.toml and README.md", async () => {
    let files = replace(`${L1}/lesson.toml`, 'kind = "code"', 'kind = "quiz"');
    files = replace(`${L1}/lesson.toml`, "xp = 20", "xp = 10", files); // a quiz pays half the band
    files = edit(
      `${L1}/lesson.toml`,
      (t) => t.slice(0, t.indexOf("[run]")) + t.slice(t.indexOf("[[hints]]")),
      files,
    );
    for (const k of [
      "starter/a.py",
      "solution/a.py",
      "tests/test_a.py",
      "tests_hidden/test_h.py",
      "broken/lazy/a.py",
      "traceability.toml",
    ]) {
      Reflect.deleteProperty(files, `${L1}/${k}`);
    }
    expect((await validate(files)).findings).toEqual([]);
  });
});

/** [name, broken files, rule, severity] */
const failing: [string, Files, string, "error" | "warning"][] = [
  // --- lesson.toml present and valid
  ["L001 lesson.toml missing", remove(`${L2}/lesson.toml`), "L001", "error"],
  [
    "L001 lesson.toml is not valid TOML",
    set(`${L2}/lesson.toml`, 'title = "oops'),
    "L001",
    "error",
  ],
  [
    "L001 unsupported format_version",
    replace(`${L2}/lesson.toml`, "format_version = 1", "format_version = 2"),
    "L001",
    "error",
  ],
  // --- id
  ["L002 duplicate lesson id", set(`${L2}/lesson.toml`, lessonToml("grow")), "L002", "error"],
  [
    "L002 id is not a slug",
    replace(`${L2}/lesson.toml`, 'id = "shrink"', 'id = "Bad Id"'),
    "L002",
    "error",
  ],
  // --- kind and required files
  [
    "L003 unknown kind",
    replace(`${L1}/lesson.toml`, 'kind = "code"', 'kind = "read"'),
    "L003",
    "error",
  ],
  ["L003 README missing", remove(`${L1}/README.md`), "L003", "error"],
  ["L003 starter missing", remove(`${L1}/starter/a.py`), "L003", "error"],
  ["L003 solution missing", remove(`${L1}/solution/a.py`), "L003", "error"],
  ["L003 tests missing", remove(`${L1}/tests/test_a.py`), "L003", "error"],
  ["L003 traceability.toml missing", remove(`${L1}/traceability.toml`), "L003", "error"],
  // --- difficulty / xp / rationale (the XP band has its own describe block below)
  [
    "L004 difficulty out of range",
    replace(`${L1}/lesson.toml`, "difficulty = 2", "difficulty = 9"),
    "L004",
    "error",
  ],
  ["L004 xp must be positive", replace(`${L1}/lesson.toml`, "xp = 20", "xp = 0"), "L004", "error"],
  [
    "L004 xp_rationale empty",
    replace(`${L1}/lesson.toml`, 'xp_rationale = "One idea, tiny function."', 'xp_rationale = ""'),
    "L004",
    "error",
  ],
  // --- provenance
  [
    "L005 invalid provenance",
    replace(`${L1}/lesson.toml`, 'practice = "ai-written"', 'practice = "robot"'),
    "L005",
    "error",
  ],
  // --- sources
  [
    "L006 source ref not in course.toml",
    replace(`${L1}/lesson.toml`, 'ref = "python-docs"', 'ref = "nope"'),
    "L006",
    "error",
  ],
  // --- run
  [
    "L007 run has neither preset nor command",
    replace(`${L1}/lesson.toml`, 'preset = "python-pytest"\n', ""),
    "L007",
    "error",
  ],
  [
    "L007 code lesson without [run]",
    edit(`${L1}/lesson.toml`, (t) => t.replace(/\[run\][\s\S]*?(?=\[\[hints\]\])/, "")),
    "L007",
    "error",
  ],
  [
    "L008 edit file not in starter",
    replace(`${L1}/lesson.toml`, 'edit = ["a.py"]', 'edit = ["missing.py"]'),
    "L008",
    "error",
  ],
  [
    "L008 edit file not in solution",
    set(
      `${L1}/starter/b.py`,
      "y = 1\n",
      replace(`${L1}/lesson.toml`, 'edit = ["a.py"]', 'edit = ["b.py"]'),
    ),
    "L008",
    "error",
  ],
  // --- hints
  ["L009 duplicate tier", replace(`${L1}/lesson.toml`, "tier = 2", "tier = 1"), "L009", "error"],
  [
    "L009 tiers out of order",
    edit(`${L1}/lesson.toml`, (t) =>
      t
        .replace("tier = 1", "tier = 9")
        .replace("tier = 3", "tier = 1")
        .replace("tier = 9", "tier = 3"),
    ),
    "L009",
    "error",
  ],
  ["L009 tier out of range", replace(`${L1}/lesson.toml`, "tier = 3", "tier = 4"), "L009", "error"],
  [
    "L009 tier 1 text has a long code block",
    replace(
      `${L1}/lesson.toml`,
      'text = "What happens to the original?"',
      'text = "Try:\\n```\\na\\nb\\nc\\nd\\n```"',
    ),
    "L009",
    "error",
  ],
  [
    "L010 project lesson with hints",
    replace(`${L1}/lesson.toml`, 'kind = "code"', 'kind = "project"'),
    "L010",
    "error",
  ],
  // --- steps
  [
    "L011 chapter lesson without a video step",
    replace(`${L1}/lesson.toml`, 'kind = "code"', 'kind = "chapter"'),
    "L011",
    "error",
  ],
  [
    "L011 video step ends before it starts",
    edit(
      `${L1}/lesson.toml`,
      (t) =>
        `${t.replace('kind = "code"', 'kind = "chapter"')}\n[[steps]]\ntype = "video"\nlocation = "v.mp4"\nstart = 50.0\nend = 10.0\n`,
    ),
    "L011",
    "error",
  ],
  // --- skills
  [
    "L012 skill not in skills.toml",
    replace(`${L1}/lesson.toml`, 'id = "demo.one"', 'id = "demo.ghost"'),
    "L012",
    "error",
  ],
  [
    "L012 shares add up to more than 1",
    replace(`${L1}/lesson.toml`, "share = 0.4", "share = 0.9"),
    "L012",
    "error",
  ],
  // --- traceability (structure only; matching real test names arrives with roadmap M10.3)
  [
    "L013 traceability.toml invalid",
    replace(`${L1}/traceability.toml`, "format_version = 1", "format_version = 2"),
    "L013",
    "error",
  ],
  [
    "L013 traceability.toml lists no behaviors",
    set(`${L1}/traceability.toml`, "format_version = 1\n"),
    "L013",
    "error",
  ],
  // --- run target
  [
    "L014 quiz lesson sets a run target",
    edit(`${L1}/lesson.toml`, (t) =>
      t
        .replace('kind = "code"', 'kind = "quiz"')
        .replace('edit = ["a.py"]', 'edit = ["a.py"]\ntarget = "linux"'),
    ),
    "L014",
    "error",
  ],
  [
    "L014 run target is not host or linux",
    replace(`${L1}/lesson.toml`, 'edit = ["a.py"]', 'edit = ["a.py"]\ntarget = "wsl"'),
    "L014",
    "error",
  ],
  // --- course
  [
    "C001 course.toml is invalid",
    replace(COURSE, 'id = "demo"', 'id = "Not A Slug"'),
    "C001",
    "error",
  ],
  [
    "C001 course id differs from its folder",
    replace(COURSE, 'id = "demo"', 'id = "other"'),
    "C001",
    "error",
  ],
  [
    "C002 chapter lists a missing lesson",
    replace(COURSE, '"02-shrink"]', '"02-shrink", "03-ghost"]'),
    "C002",
    "error",
  ],
  [
    "C002 lesson folder not in any chapter",
    set(`${SAMPLE_COURSE}/lessons/03-orphan/lesson.toml`, lessonToml("orphan")),
    "C002",
    "error",
  ],
  [
    "C002 lesson listed twice",
    replace(COURSE, '["01-grow", "02-shrink"]', '["01-grow", "01-grow", "02-shrink"]'),
    "C002",
    "error",
  ],
  [
    "C003 duplicate source ids",
    edit(
      COURSE,
      (t) =>
        `${t}\n[[sources]]\nid = "python-docs"\ntitle = "Again"\nkind = "docs"\nlocation = "x"\nlicense = "MIT"\nprovenance = "human"\n`,
    ),
    "C003",
    "error",
  ],
  [
    "C004 unknown license is a warning",
    replace(COURSE, 'license = "PSF"', 'license = "unknown"'),
    "C004",
    "warning",
  ],
  [
    "C006 tool check is not an argument list",
    edit(
      COURSE,
      (t) => `${t}\n[requires]\ntools = [{ name = "python", check = "python --version" }]\n`,
    ),
    "C006",
    "error",
  ],
  [
    "C007 version is not semver",
    replace(COURSE, 'version = "0.1.0"', 'version = "1.0"'),
    "C007",
    "error",
  ],
  [
    "C008 default target is not host or linux",
    replace(COURSE, 'target = "host"', 'target = "Ubuntu-22.04"'),
    "C008",
    "error",
  ],
  // --- skills file
  [
    "K001 skills.toml is invalid",
    set(`${SAMPLE_COURSE}/skills.toml`, "format_version = 2"),
    "K001",
    "error",
  ],
];

describe("validateCourse: every rule has a failing fixture", () => {
  it.each(failing)("%s", async (_name, files, rule, severity) => {
    const report = await validate(files);
    const hit = report.findings.find((f) => f.rule === rule);
    expect(hit, `no ${rule} finding in: ${JSON.stringify(report.findings)}`).toBeDefined();
    expect(hit?.severity).toBe(severity);
    expect(hit?.file).not.toBe("");
    expect(hit?.message.length).toBeGreaterThan(5);
    expect(severity === "error" ? report.errors : report.warnings).toBeGreaterThan(0);
  });

  it("covers every rule in the spec tables (L001-L014, C001-C008 except C005, K001)", () => {
    const covered = new Set(failing.map((f) => f[2]));
    const all = [
      ...Array.from({ length: 14 }, (_, i) => `L${String(i + 1).padStart(3, "0")}`),
      ...Array.from({ length: 8 }, (_, i) => `C${String(i + 1).padStart(3, "0")}`).filter(
        (r) => r !== "C005",
      ),
      "K001",
    ];
    expect(all.filter((r) => !covered.has(r))).toEqual([]);
  });
});

describe("hint code blocks (L009)", () => {
  /** Replaces the tier 1 hint text; JSON escapes (\n) are valid in a TOML basic string. */
  const hintText = (text: string) =>
    replace(
      `${L1}/lesson.toml`,
      'text = "What happens to the original?"',
      `text = ${JSON.stringify(text)}`,
    );
  const rulesFor = async (files: Files) => (await validate(files)).findings.map((f) => f.rule);
  const fence = (lines: number, mark = "```") =>
    `Try:\n${mark}\n${Array.from({ length: lines }, (_, i) => `line${String(i)}`).join("\n")}\n${mark}`;

  it("allows a block of exactly 3 lines in a tier 1 hint", async () => {
    expect(await rulesFor(hintText(fence(3)))).toEqual([]);
  });

  it("rejects a block of 4 lines", async () => {
    expect(await rulesFor(hintText(fence(4)))).toEqual(["L009"]);
  });

  it("counts a fence that is never closed up to the end of the text", async () => {
    expect(await rulesFor(hintText("Try:\n```\na\nb\nc\nd\ne"))).toEqual(["L009"]);
  });

  it("counts ~~~ fences too", async () => {
    expect(await rulesFor(hintText(fence(5, "~~~")))).toEqual(["L009"]);
  });

  it("allows a long block in a tier 3 hint", async () => {
    const files = replace(
      `${L1}/lesson.toml`,
      'text = "Copy, change the copy, return it."',
      `text = ${JSON.stringify(fence(9))}`,
    );
    expect(await rulesFor(files)).toEqual([]);
  });
});

describe("reading failures do not cause false extra findings", () => {
  const failingList = (dir: string): CourseRepo => {
    const inner = createInMemoryCourseRepo(sampleCourseFiles());
    return {
      ...inner,
      listFiles: (c, d) =>
        d === dir ? Promise.reject(new RepoAccessError("too many files")) : inner.listFiles(c, d),
    };
  };

  it("an unreadable tests_hidden folder is reported once and does not fake a tests/ finding", async () => {
    const repo = failingList("lessons/01-grow/tests_hidden");
    const report = await validateCourse(new CourseLibrary({ repo }), SAMPLE_COURSE);
    expect(report.findings.map((f) => `${f.rule} ${f.file}`)).toEqual([
      "L003 lessons/01-grow/tests_hidden",
    ]);
  });

  it("an unreadable solution folder is one L003, not also a false L008", async () => {
    const repo = failingList("lessons/01-grow/solution");
    const report = await validateCourse(new CourseLibrary({ repo }), SAMPLE_COURSE);
    expect(report.findings.map((f) => f.rule)).toEqual(["L003"]);
  });
});

describe("validateCourse: reporting", () => {
  it("reports file and field for a schema error", async () => {
    const report = await validate(replace(`${L1}/lesson.toml`, "difficulty = 2", "difficulty = 9"));
    expect(report.findings).toContainEqual(
      expect.objectContaining({
        rule: "L004",
        file: "lessons/01-grow/lesson.toml",
        field: "difficulty",
      }),
    );
  });

  it("keeps validating the other lessons when one is broken", async () => {
    const files = replace(`${L2}/lesson.toml`, "difficulty = 2", "difficulty = 9");
    const report = await validate(
      replace(`${L1}/lesson.toml`, 'ref = "python-docs"', 'ref = "nope"', files),
    );
    expect(report.findings.map((f) => f.rule).sort()).toEqual(["L004", "L006"]);
  });

  it("an unknown course folder is a report with one clear finding, not an exception", async () => {
    const library = new CourseLibrary({ repo: createInMemoryCourseRepo(sampleCourseFiles()) });
    const report = await validateCourse(library, "nope");
    expect(report.findings).toEqual([
      expect.objectContaining({ rule: "C001", severity: "error", file: "nope" }),
    ]);
  });
});

describe("validateCourse: L004 XP band", () => {
  const l004 = (report: ValidationReport) => report.findings.filter((f) => f.rule === "L004");
  const withXp = (xp: number, extra: [string, string][] = []) => {
    let files = replace(`${L1}/lesson.toml`, "xp = 20", `xp = ${String(xp)}`);
    for (const [from, to] of extra) files = replace(`${L1}/lesson.toml`, from, to, files);
    return files;
  };

  it("accepts both edges of the band (difficulty 2, 10 min: 15-25)", async () => {
    expect(l004(await validate(withXp(15)))).toEqual([]);
    expect(l004(await validate(withXp(25)))).toEqual([]);
  });

  it("rejects XP just above and just below, naming the allowed range", async () => {
    for (const xp of [14, 26, 500]) {
      const found = l004(await validate(withXp(xp)));
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({
        severity: "error",
        file: "lessons/01-grow/lesson.toml",
        field: "xp",
      });
      expect(found[0]?.message).toContain("15-25");
      expect(found[0]?.message).toContain(`xp ${String(xp)}`);
    }
  });

  it("follows the estimated minutes (30 min allows 45-75, so 20 is too low)", async () => {
    const files = (xp: number) =>
      withXp(xp, [["estimated_minutes = 10", "estimated_minutes = 30"]]);
    expect(l004(await validate(files(60)))).toEqual([]);
    expect(l004(await validate(files(20)))).toHaveLength(1);
  });

  it("follows the difficulty (difficulty 5 needs at least 60 per 10 min)", async () => {
    const files = withXp(20, [["difficulty = 2", "difficulty = 5"]]);
    expect(l004(await validate(files))).toHaveLength(1);
  });

  it("a quiz lesson uses half the band (7.5-12.5 rounds to 8-13)", async () => {
    const quiz = (xp: number) => withXp(xp, [['kind = "code"', 'kind = "quiz"']]);
    expect(l004(await validate(quiz(8)))).toEqual([]);
    expect(l004(await validate(quiz(13)))).toEqual([]);
    expect(l004(await validate(quiz(20)))).toHaveLength(1);
  });

  it("a project lesson may reach 1.5x the top of the band", async () => {
    const project = (xp: number) => withXp(xp, [['kind = "code"', 'kind = "project"']]);
    expect(l004(await validate(project(38)))).toEqual([]); // 25 x 1.5 = 37.5 -> 38 is the top
    expect(l004(await validate(project(39)))).toHaveLength(1);
  });
});

describe("validateCourse: L004 XP band for chapter lessons", () => {
  it("a chapter lesson uses the plain band (15-25 at difficulty 2, 10 min)", async () => {
    // Other chapter rules (L011 needs a video step) may also fire; only L004 is looked at.
    const chapter = (xp: number) =>
      replace(
        `${L1}/lesson.toml`,
        'kind = "code"',
        'kind = "chapter"',
        replace(`${L1}/lesson.toml`, "xp = 20", `xp = ${String(xp)}`),
      );
    const l004 = async (xp: number) =>
      (await validate(chapter(xp))).findings.filter((f) => f.rule === "L004");
    expect(await l004(25)).toEqual([]);
    expect(await l004(26)).toHaveLength(1);
  });
});
