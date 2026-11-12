/** A small, fully valid course as a file map (`"<course>/<path>": text`) for tests and stories. */
export type Files = Record<string, string>;

export const SAMPLE_COURSE = "demo";

const courseToml = `
format_version = 1
id = "demo"
title = "Demo"
version = "0.1.0"
language = "python"
summary = "A sample course."

[run]
target = "host"

[[sources]]
id = "python-docs"
title = "The Python Tutorial"
kind = "docs"
location = "https://docs.python.org/3/tutorial/"
license = "PSF"
provenance = "human"

[[chapters]]
id = "basics"
title = "Basics"
lessons = ["01-grow", "02-shrink"]
`;

const skillsToml = `
format_version = 1

[[skills]]
id = "demo.one"
title = "One"
domain = "demo"
target_xp = 60

[[skills]]
id = "demo.two"
title = "Two"
domain = "demo"
parents = ["demo.one"]
target_xp = 90
`;

export function lessonToml(id: string): string {
  return `
format_version = 1
id = "${id}"
title = "Lesson ${id}"
kind = "code"
concept = "One idea"
difficulty = 2
estimated_minutes = 10
xp = 20
xp_rationale = "One idea, tiny function."

[provenance]
teaching = "human"
practice = "ai-written"

[[sources]]
ref = "python-docs"
location = "5.1"

[run]
preset = "python-pytest"
edit = ["a.py"]

[[hints]]
tier = 1
text = "What happens to the original?"

[[hints]]
tier = 2
text = "Make a copy first."

[[hints]]
tier = 3
text = "Copy, change the copy, return it."

[[skills]]
id = "demo.one"
share = 0.6

[[skills]]
id = "demo.two"
share = 0.4
`;
}

const traceabilityToml = `
format_version = 1

[[behaviors]]
id = "B1"
text = "Does the thing."
source = "python-docs: 5.1"
tests = ["test_a"]
`;

function lessonFiles(folder: string, id: string): Files {
  const base = `${SAMPLE_COURSE}/lessons/${folder}`;
  return {
    [`${base}/lesson.toml`]: lessonToml(id),
    [`${base}/README.md`]: "# Lesson\n\nDo the thing.\n",
    [`${base}/starter/a.py`]: "x = 1\n",
    [`${base}/solution/a.py`]: "x = 2\n",
    [`${base}/tests/test_a.py`]: "def test_a(): pass\n",
    [`${base}/tests_hidden/test_h.py`]: "def test_h(): pass\n",
    [`${base}/broken/lazy/a.py`]: "x = 0\n",
    [`${base}/traceability.toml`]: traceabilityToml,
  };
}

/** A valid course "demo" with two lessons that passes every structural rule with no findings. */
export function sampleCourseFiles(): Files {
  return {
    [`${SAMPLE_COURSE}/course.toml`]: courseToml,
    [`${SAMPLE_COURSE}/skills.toml`]: skillsToml,
    ...lessonFiles("01-grow", "grow"),
    ...lessonFiles("02-shrink", "shrink"),
  };
}
