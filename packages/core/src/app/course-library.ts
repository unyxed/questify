import {
  CourseLoadError,
  CourseNotFoundError,
  LessonLoadError,
  RepoAccessError,
  type Problem,
} from "../domain/errors";
import { isSafeRepoPath } from "../domain/repo-path";
import { parseCourseFile, type Course } from "../formats/course";
import { parseLessonFile, type Lesson } from "../formats/lesson";
import type { ParseResult } from "../formats/parse";
import { parseSkillsFile, type SkillsFile } from "../formats/skills";
import { parseTraceabilityFile, type Traceability } from "../formats/traceability";
import type { CourseRepo } from "../ports/course-repo";
import type { ExecutionTarget } from "../ports/workspace";

export interface LessonFiles {
  readonly starter: readonly string[];
  readonly solution: readonly string[];
  readonly tests: readonly string[];
  readonly testsHidden: readonly string[];
  /** Names of the `broken/<name>/` folders. */
  readonly broken: readonly string[];
}

export interface LoadedLesson {
  /** Folder name inside `lessons/`, e.g. `01-grow`. */
  readonly folder: string;
  /** Null when lesson.toml is missing, unreadable or invalid; see `problems`. */
  readonly lesson: Lesson | null;
  readonly readme: string | null;
  readonly files: LessonFiles;
  readonly hasTraceability: boolean;
  /** The parsed traceability.toml; null when absent or invalid (see `problems`). */
  readonly traceability: Traceability | null;
  readonly problems: readonly Problem[];
}

export interface LoadedCourse {
  readonly folder: string;
  readonly course: Course;
  readonly skills: SkillsFile | null;
  /** In folder-name order. Broken lessons are included with `lesson: null`. */
  readonly lessons: readonly LoadedLesson[];
  /** Every problem found in the course, including those of its lessons. */
  readonly problems: readonly Problem[];
}

export interface CourseListing {
  readonly folder: string;
  /** Null when course.toml is missing, unreadable or invalid; see `problems`. */
  readonly course: Course | null;
  readonly lessonCount: number;
  readonly problems: readonly Problem[];
}

export interface CourseLibraryDeps {
  readonly repo: CourseRepo;
}

const NOT_FOUND = "file not found";
const EMPTY_FILES: LessonFiles = {
  starter: [],
  solution: [],
  tests: [],
  testsHidden: [],
  broken: [],
};

function problemsOf(file: string, result: ParseResult<unknown>): Problem[] {
  if (result.ok) return [];
  return result.issues.map((i) => ({ file, field: i.field, message: i.message }));
}

/**
 * Runs one repo read. If the adapter refuses it (file too large, not UTF-8 text, unsafe path) the
 * refusal becomes a Problem for that file and the read yields `fallback`; any other error is a real
 * failure (for example the host is gone) and propagates.
 */
async function guarded<T>(
  file: string,
  problems: Problem[],
  fallback: T,
  read: () => Promise<T>,
): Promise<T> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof RepoAccessError) {
      problems.push({ file, field: null, message: error.message });
      return fallback;
    }
    throw error;
  }
}

/**
 * Reads courses and lessons through the CourseRepo port and the format schemas. Collects problems
 * instead of stopping at the first bad file, so one broken or unreadable file never hides the rest
 * of a course (or the rest of the library).
 */
export class CourseLibrary {
  readonly #repo: CourseRepo;

  constructor(deps: CourseLibraryDeps) {
    this.#repo = deps.repo;
  }

  /** One entry per folder in the library: ok, or broken with plain-language problems. */
  async listCourses(): Promise<readonly CourseListing[]> {
    const folders = await this.#repo.listCourseFolders();
    return Promise.all(folders.map((folder) => this.#listing(folder)));
  }

  /** Loads a whole course. Throws CourseNotFoundError, or CourseLoadError if course.toml is bad. */
  async loadCourse(folder: string): Promise<LoadedCourse> {
    if (!(await this.#repo.listCourseFolders()).includes(folder)) {
      throw new CourseNotFoundError(folder);
    }
    const { course, problems: courseProblems } = await this.#readCourse(folder);
    if (course === null) throw new CourseLoadError(folder, courseProblems);

    const problems: Problem[] = [];
    let skills: SkillsFile | null = null;
    const skillsText = await guarded("skills.toml", problems, null, () =>
      this.#repo.readText(folder, "skills.toml"),
    );
    if (skillsText !== null) {
      const parsed = parseSkillsFile(skillsText);
      if (parsed.ok) skills = parsed.value;
      else problems.push(...problemsOf("skills.toml", parsed));
    }

    const lessonFolders = await guarded<readonly string[]>("lessons", problems, [], () =>
      this.#repo.listDirs(folder, "lessons"),
    );
    const lessons = await Promise.all(lessonFolders.map((name) => this.#readLesson(folder, name)));
    for (const lesson of lessons) problems.push(...lesson.problems);
    return { folder, course, skills, lessons, problems };
  }

  /** Loads one lesson strictly: throws LessonLoadError (file, field, message) if it is malformed. */
  async loadLesson(courseFolder: string, lessonFolder: string): Promise<LoadedLesson> {
    const loaded = await this.#readLesson(courseFolder, lessonFolder);
    if (loaded.lesson === null) throw new LessonLoadError(loaded.problems);
    return loaded;
  }

  /** The `version` from course.toml, or null if the course cannot be read (see `listCourses` for why). */
  async courseVersion(folder: string): Promise<string | null> {
    return (await this.#readCourse(folder)).course?.version ?? null;
  }

  /** The course's default execution target (`[run] target`), or null if the course cannot be read. */
  async courseRunTarget(folder: string): Promise<ExecutionTarget | null> {
    return (await this.#readCourse(folder)).course?.run?.target ?? null;
  }

  async #listing(folder: string): Promise<CourseListing> {
    const { course, problems } = await this.#readCourse(folder);
    const lessonCount =
      course === null
        ? 0
        : (
            await guarded<readonly string[]>("lessons", [], [], () =>
              this.#repo.listDirs(folder, "lessons"),
            )
          ).length;
    return { folder, course, lessonCount, problems };
  }

  async #readCourse(folder: string): Promise<{ course: Course | null; problems: Problem[] }> {
    const problems: Problem[] = [];
    const text = await guarded("course.toml", problems, null, () =>
      this.#repo.readText(folder, "course.toml"),
    );
    if (problems.length > 0) return { course: null, problems };
    if (text === null) {
      return { course: null, problems: [{ file: "course.toml", field: null, message: NOT_FOUND }] };
    }
    const parsed = parseCourseFile(text);
    return parsed.ok
      ? { course: parsed.value, problems: [] }
      : { course: null, problems: problemsOf("course.toml", parsed) };
  }

  async #readLesson(course: string, folder: string): Promise<LoadedLesson> {
    const base = `lessons/${folder}`;
    if (!isSafeRepoPath(base)) {
      return {
        folder,
        lesson: null,
        readme: null,
        files: EMPTY_FILES,
        hasTraceability: false,
        traceability: null,
        problems: [{ file: base, field: null, message: `"${folder}" is not a valid folder name` }],
      };
    }

    const problems: Problem[] = [];
    const text = await guarded(`${base}/lesson.toml`, problems, null, () =>
      this.#repo.readText(course, `${base}/lesson.toml`),
    );
    const lessonUnreadable = problems.length > 0;
    const [readme, starter, solution, tests, testsHidden, broken, trace] = await Promise.all([
      guarded(`${base}/README.md`, problems, null, () =>
        this.#repo.readText(course, `${base}/README.md`),
      ),
      this.#files(course, base, "starter", problems),
      this.#files(course, base, "solution", problems),
      this.#files(course, base, "tests", problems),
      this.#files(course, base, "tests_hidden", problems),
      guarded<readonly string[]>(`${base}/broken`, problems, [], () =>
        this.#repo.listDirs(course, `${base}/broken`),
      ),
      guarded(`${base}/traceability.toml`, problems, null, () =>
        this.#repo.readText(course, `${base}/traceability.toml`),
      ),
    ]);

    let traceability: Traceability | null = null;
    if (trace !== null) {
      const parsedTrace = parseTraceabilityFile(trace);
      if (parsedTrace.ok) traceability = parsedTrace.value;
      else problems.push(...problemsOf(`${base}/traceability.toml`, parsedTrace));
    }
    let lesson: Lesson | null = null;
    if (text === null) {
      if (!lessonUnreadable) {
        problems.push({ file: `${base}/lesson.toml`, field: null, message: NOT_FOUND });
      }
    } else {
      const parsed = parseLessonFile(text);
      if (parsed.ok) lesson = parsed.value;
      else problems.push(...problemsOf(`${base}/lesson.toml`, parsed));
    }
    return {
      folder,
      lesson,
      readme,
      files: { starter, solution, tests, testsHidden, broken },
      hasTraceability: trace !== null,
      traceability,
      problems,
    };
  }

  #files(
    course: string,
    base: string,
    dir: string,
    problems: Problem[],
  ): Promise<readonly string[]> {
    return guarded<readonly string[]>(`${base}/${dir}`, problems, [], () =>
      this.#repo.listFiles(course, `${base}/${dir}`),
    );
  }
}
