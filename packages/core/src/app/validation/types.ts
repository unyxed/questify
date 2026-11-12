export type Severity = "error" | "warning";

/** One thing wrong (or suspicious) in a course, in plain words, with where to find it. */
export interface Finding {
  /** Rule id from the spec tables: L001-L014 (lessons), C001-C008 (course), K001 (skills.toml). */
  readonly rule: string;
  readonly severity: Severity;
  /** Path inside the course folder, with `/` separators. */
  readonly file: string;
  /** Field inside the file (`hints.0.tier`), or null when the whole file is the problem. */
  readonly field: string | null;
  readonly message: string;
}

export interface ValidationReport {
  readonly course: string;
  readonly lessons: number;
  readonly findings: readonly Finding[];
  readonly errors: number;
  readonly warnings: number;
}
