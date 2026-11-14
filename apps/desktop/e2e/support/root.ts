import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(here, "..", "..", "..", "..");
export const EXE = join(REPO, "src-tauri", "target", "debug", "questify.exe");
/** Prefix of every throwaway root; teardown only ever touches folders that start with it. */
export const ROOT_PREFIX = "questify-e2e-";

export interface Layout {
  readonly root: string;
  readonly courses: string;
  readonly userSpace: string;
  readonly logs: string;
  readonly webview: string;
}

export function layoutOf(root: string): Layout {
  return {
    root,
    courses: join(root, "home", "questify", "courses"),
    userSpace: join(root, "config", "questify-app"),
    logs: join(root, "logs"),
    webview: join(root, "webview"),
  };
}

/** A fresh isolated root whose library is a copy of examples/courses/hello-lists. */
export function makeRoot(): Layout {
  const root = mkdtempSync(join(tmpdir(), ROOT_PREFIX));
  const layout = layoutOf(root);
  mkdirSync(layout.courses, { recursive: true });
  cpSync(join(REPO, "examples", "courses", "hello-lists"), join(layout.courses, "hello-lists"), {
    recursive: true,
  });
  return layout;
}

export function removeRoot(root: string): void {
  if (!root.includes(ROOT_PREFIX)) throw new Error(`refusing to delete ${root}`);
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** All text in the host log files of a root. */
export function readLogs(layout: Layout): string {
  try {
    return readdirSync(layout.logs)
      .map((f) => readFileSync(join(layout.logs, f), "utf8"))
      .join("\n");
  } catch {
    return "";
  }
}

/** Writes a file under the user space (themes, settings) before the app starts. */
export function writeUserSpace(layout: Layout, rel: string, data: string | Uint8Array): void {
  const file = join(layout.userSpace, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
}
