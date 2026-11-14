import { appendFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface Started {
  readonly pid: number;
  readonly root: string;
  readonly exe: string;
}

/** One id per `pnpm e2e` run; workers inherit it from the process that loaded the config. */
export function runId(): string {
  process.env["QUESTIFY_E2E_RUN"] ??= `${String(process.pid)}-${Date.now().toString(36)}`;
  return process.env["QUESTIFY_E2E_RUN"];
}

function registryFile(): string {
  return join(tmpdir(), `questify-e2e-${runId()}.jsonl`);
}

/** Records an app process this run started, so global teardown can clean up after a crash. */
export function recordStarted(entry: Started): void {
  appendFileSync(registryFile(), `${JSON.stringify(entry)}\n`);
}

export function readStarted(): Started[] {
  const file = registryFile();
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as Started);
}

export function clearRegistry(): void {
  rmSync(registryFile(), { force: true });
}
