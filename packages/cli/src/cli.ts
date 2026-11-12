import { stat } from "node:fs/promises";
import path from "node:path";
import { app } from "@questify/core";
import { createNodeCourseRepo } from "./node-course-repo";

export interface CliIo {
  out(line: string): void;
  err(line: string): void;
}

const USAGE = [
  "usage: questify validate PATH [--check]",
  "",
  "  PATH   a course folder, a lesson folder, or a folder that contains courses",
  "  --check  also run the self-check (needs the test runner; not available yet: exits 2)",
  "  -h, --help  show this help",
  "",
  "exit codes: 0 ok, 1 problems found, 2 usage or file error",
  "(run through `pnpm questify`, pnpm turns every failure into exit code 1; call",
  " `pnpm --filter @questify/cli exec tsx src/index.ts` for the exact code.",
  " A relative PATH is resolved from the folder you typed the command in, when that is",
  " the repo root; from other folders pass an absolute path.)",
];

async function isDir(p: string): Promise<boolean> {
  return stat(p).then(
    (s) => s.isDirectory(),
    () => false,
  );
}
async function isFile(p: string): Promise<boolean> {
  return stat(p).then(
    (s) => s.isFile(),
    () => false,
  );
}

interface Target {
  /** Folder that contains the course folders. */
  readonly root: string;
  /** Course folders to validate (names inside `root`). */
  readonly courses: readonly string[];
  /** When validating one lesson: show only the findings of that lesson folder. */
  readonly lessonFolder: string | null;
}

/** Works out what PATH is: a lesson folder, a course folder, or a library root. */
async function resolveTarget(input: string, cwd: string): Promise<Target | null> {
  const abs = path.resolve(cwd, input);
  if (!(await isDir(abs))) return null;
  if (await isFile(path.join(abs, "course.toml"))) {
    return { root: path.dirname(abs), courses: [path.basename(abs)], lessonFolder: null };
  }
  const courseDir = path.dirname(path.dirname(abs));
  if (
    (await isFile(path.join(abs, "lesson.toml"))) &&
    path.basename(path.dirname(abs)) === "lessons" &&
    (await isFile(path.join(courseDir, "course.toml")))
  ) {
    return {
      root: path.dirname(courseDir),
      courses: [path.basename(courseDir)],
      lessonFolder: path.basename(abs),
    };
  }
  // A library root: only the folders that contain a course.toml are courses.
  const repo = createNodeCourseRepo([abs]);
  const courses: string[] = [];
  for (const folder of await repo.listCourseFolders()) {
    if (await isFile(path.join(abs, folder, "course.toml"))) courses.push(folder);
  }
  return { root: abs, courses, lessonFolder: null };
}

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? "" : "s"}`;
}

function printReport(
  report: app.ValidationReport,
  lessonFolder: string | null,
  io: CliIo,
): boolean {
  const findings = report.findings.filter(
    (f) =>
      lessonFolder === null ||
      f.file.startsWith(`lessons/${lessonFolder}/`) ||
      f.file === `lessons/${lessonFolder}`,
  );
  for (const f of findings) {
    const where = f.field === null ? "" : ` (${f.field})`;
    io.out(`  ${f.severity} ${f.rule} ${f.file}${where}: ${f.message}`);
  }
  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.length - errors;
  const counts = [
    plural(report.lessons, "lesson"),
    ...(errors > 0 ? [plural(errors, "error")] : []),
    ...(warnings > 0 ? [plural(warnings, "warning")] : []),
  ].join(", ");
  io.out(`${errors > 0 ? "FAIL" : "OK"} ${report.course}: ${counts}`);
  return errors === 0;
}

/** The `questify` command line. Returns the exit code: 0 ok, 1 problems found, 2 usage or IO error. */
export async function runCli(
  args: readonly string[],
  io: CliIo,
  cwd: string = process.cwd(),
): Promise<number> {
  const [command, ...rest] = args;
  if (command === "-h" || command === "--help" || rest.includes("--help") || rest.includes("-h")) {
    USAGE.forEach((l) => {
      io.out(l);
    });
    return 0;
  }
  if (command !== "validate") {
    if (command !== undefined) io.err(`unknown command "${command}"`);
    USAGE.forEach((l) => {
      io.err(l);
    });
    return 2;
  }
  const check = rest.includes("--check");
  const paths = rest.filter((a) => !a.startsWith("--"));
  const unknown = rest.filter((a) => a.startsWith("--") && a !== "--check");
  if (paths.length !== 1 || unknown.length > 0 || paths[0] === undefined) {
    USAGE.forEach((l) => {
      io.err(l);
    });
    return 2;
  }

  if (check) {
    // A green result for a check that did not run would be a lie, so --check stops here.
    io.err(
      "--check (self-check: starter fails, solution passes) needs the test runner, which arrives in roadmap M2.3. Run without --check for the structural rules.",
    );
    return 2;
  }

  const target = await resolveTarget(paths[0], cwd);
  if (target === null) {
    io.err(`not a folder: ${paths[0]}`);
    return 2;
  }
  if (target.courses.length === 0) {
    io.err(`no courses found in ${paths[0]} (a course folder contains a course.toml)`);
    return 2;
  }

  const library = new app.CourseLibrary({ repo: createNodeCourseRepo([target.root]) });
  let ok = true;
  for (const folder of target.courses) {
    const report = await app.validateCourse(library, folder);
    ok = printReport(report, target.lessonFolder, io) && ok;
  }
  return ok ? 0 : 1;
}
