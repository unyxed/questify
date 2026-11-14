import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, win32 } from "node:path";
import { createServer } from "node:net";
import { chromium, type Browser, type Page } from "@playwright/test";
import { killTree, processesMentioning } from "./process-tree";
import { recordStarted } from "./registry";
import { EXE, REPO, layoutOf, readLogs, type Layout } from "./root";

export interface RunningApp {
  readonly page: Page;
  readonly browser: Browser;
  readonly pid: number;
  /** Closes the app and kills its whole process tree; safe to call twice. */
  close(): Promise<void>;
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      server.close(() => {
        resolvePort(port);
      });
    });
  });
}

const CDP_TIMEOUT_MS = Number(process.env["QUESTIFY_E2E_CDP_TIMEOUT_MS"] ?? 45_000);

function run(file: string, args: string[]): string {
  try {
    return execFileSync(file, args, { encoding: "utf8", timeout: 15_000, windowsHide: true });
  } catch (error) {
    return `(failed: ${error instanceof Error ? error.message : String(error)})`;
  }
}

/** Everything useful when the app never opens its debugging port; written to test-results too. */
function diagnose(
  layout: Layout,
  port: number,
  out: string[],
  err: string[],
  state: string,
): string {
  const nl = String.fromCharCode(10);
  const webviewKey = [
    "HKLM",
    "SOFTWARE",
    "WOW6432Node",
    "Microsoft",
    "EdgeUpdate",
    "Clients",
    "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}",
  ].join(win32.sep);
  const grep = (text: string, re: RegExp): string =>
    text
      .split(nl)
      .filter((l) => re.test(l))
      .join(nl);
  const section = (title: string, body: string): string => `--- ${title} ---${nl}${body}`;
  const lines = [
    `process: ${state}`,
    `port: ${String(port)}`,
    `exe: ${EXE}`,
    section("stdout", out.join("")),
    section("stderr", err.join("")),
    section("host logs", readLogs(layout)),
    section("root files", safeList(layout.root)),
    section("webview profile", safeList(layout.webview)),
    section("WebView2 runtime registry", run("reg", ["query", webviewKey, "/v", "pv"])),
    section(
      "EdgeWebView folders",
      safeList(join("C:/Program Files (x86)", "Microsoft", "EdgeWebView", "Application")),
    ),
    section("listening ports", grep(run("netstat", ["-ano", "-p", "TCP"]), /LISTEN/)),
    section(
      "WebView2 command lines",
      run("powershell", [
        "-NoProfile",
        "-Command",
        "Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | ForEach-Object { $_.ProcessId.ToString() + ' ' + $_.CommandLine }",
      ]).slice(0, 6000),
    ),
    section(
      "DevToolsActivePort",
      safeRead(join(layout.webview, "EBWebView", "DevToolsActivePort")),
    ),
    section("webview env", `WEBVIEW2_USER_DATA_FOLDER=${layout.webview}`),
    section("processes", grep(run("tasklist", ["/FO", "CSV", "/NH"]), /questify|webview|msedge/i)),
  ];
  const text = lines.join(nl);
  try {
    const dir = join(REPO, "apps", "desktop", "test-results");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `launch-diagnostics-${String(Date.now())}.txt`), text);
  } catch {
    // Diagnostics are best effort.
  }
  return text;
}

function safeRead(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch (error) {
    return `(unreadable: ${error instanceof Error ? error.message : String(error)})`;
  }
}

function safeList(dir: string): string {
  try {
    return readdirSync(dir).join(String.fromCharCode(10));
  } catch (error) {
    return `(unreadable: ${error instanceof Error ? error.message : String(error)})`;
  }
}

async function waitForCdp(
  port: number,
  isAlive: () => boolean,
  onFail: (why: string) => Error,
): Promise<void> {
  const deadline = Date.now() + CDP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (!isAlive()) throw onFail("questify.exe exited before the debugging port opened");
    try {
      const response = await fetch(`http://127.0.0.1:${String(port)}/json/version`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw onFail(`the WebView2 debugging port did not open in ${String(CDP_TIMEOUT_MS / 1000)} s`);
}

/**
 * Starts the debug-built app against the isolated `root` and attaches Playwright to its WebView2
 * over CDP. The root replaces config, data, logs and home (debug-only host override) and also holds
 * the WebView2 profile, so a running copy of the real app is never touched.
 */
export async function launchApp(root: string): Promise<RunningApp> {
  if (!existsSync(EXE)) throw new Error(`missing ${EXE}; run \`pnpm e2e:build\` first`);
  const layout = layoutOf(root);
  const port = await freePort();
  const child = spawn(EXE, [], {
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: false,
    env: {
      ...process.env,
      QUESTIFY_E2E_HOME: layout.root,
      WEBVIEW2_USER_DATA_FOLDER: layout.webview,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${String(port)}`,
    },
  });
  const pid = child.pid;
  if (pid === undefined) throw new Error("questify.exe did not start");
  recordStarted({ pid, root: layout.root, exe: EXE });
  let exited = false;
  let exitInfo = "running";
  const out: string[] = [];
  const err: string[] = [];
  child.stdout.on("data", (d: Buffer) => out.push(d.toString()));
  child.stderr.on("data", (d: Buffer) => err.push(d.toString()));
  child.once("exit", (code, signal) => {
    exited = true;
    exitInfo = `exited code=${String(code)} signal=${String(signal)}`;
  });

  let browser: Browser | null = null;
  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    await browser?.close().catch(() => undefined);
    await killTree(pid);
    // Browser children that outlived the parent carry our private profile path.
    for (const stray of await processesMentioning(layout.root)) await killTree(stray.pid);
    const left = await processesMentioning(layout.root);
    if (left.length > 0) {
      const names = left.map((p) => `${p.name}#${String(p.pid)}`).join(", ");
      throw new Error(`processes survived teardown: ${names}`);
    }
  };

  try {
    await waitForCdp(
      port,
      () => !exited,
      (why) =>
        new Error(`${why}
${diagnose(layout, port, out, err, exitInfo)}`),
    );
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${String(port)}`);
    const context = browser.contexts()[0];
    if (context === undefined) throw new Error("no WebView2 context to attach to");
    const page = context.pages()[0] ?? (await context.waitForEvent("page"));
    await page.getByRole("region", { name: "Home" }).waitFor();
    return { page, browser, pid, close };
  } catch (error) {
    await close().catch(() => undefined);
    throw error;
  }
}
