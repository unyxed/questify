import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Kills a process and every descendant (Windows `taskkill /T /F`). Missing processes are fine. */
export async function killTree(pid: number): Promise<void> {
  try {
    await run("taskkill", ["/PID", String(pid), "/T", "/F"], { windowsHide: true });
  } catch {
    // Already gone: nothing to kill.
  }
}

export interface ProcInfo {
  readonly pid: number;
  readonly name: string;
  readonly commandLine: string;
}

/** Running processes whose command line mentions `needle` (our unique temp folder). */
export async function processesMentioning(needle: string): Promise<ProcInfo[]> {
  const script =
    "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:E2E_NEEDLE) } | " +
    "ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; name = $_.Name; commandLine = $_.CommandLine } } | ConvertTo-Json -Compress";
  const { stdout } = await run(
    "powershell",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      windowsHide: true,
      env: { ...process.env, E2E_NEEDLE: needle },
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  const text = stdout.trim();
  if (text === "") return [];
  const parsed: unknown = JSON.parse(text);
  const rows = (Array.isArray(parsed) ? parsed : [parsed]) as ProcInfo[];
  // The probe itself carries the needle only in its environment, never on its command line.
  return rows.filter((p) => p.pid !== process.pid);
}

/** The image path of a live process, or null when it is gone. */
export async function imagePath(pid: number): Promise<string | null> {
  const script = "(Get-Process -Id $env:E2E_PID -ErrorAction SilentlyContinue).Path";
  try {
    const { stdout } = await run(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      {
        windowsHide: true,
        env: { ...process.env, E2E_PID: String(pid) },
      },
    );
    return stdout.trim() === "" ? null : stdout.trim();
  } catch {
    return null;
  }
}
