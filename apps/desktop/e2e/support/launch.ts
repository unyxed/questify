import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { chromium, type Browser, type Page } from "@playwright/test";
import { killTree, processesMentioning } from "./process-tree";
import { recordStarted } from "./registry";
import { EXE, layoutOf } from "./root";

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

async function waitForCdp(port: number, isAlive: () => boolean): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (!isAlive()) throw new Error("questify.exe exited before the debugging port opened");
    try {
      const response = await fetch(`http://127.0.0.1:${String(port)}/json/version`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("the WebView2 debugging port did not open in 60 s");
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
    stdio: "ignore",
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
  child.once("exit", () => {
    exited = true;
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
    await waitForCdp(port, () => !exited);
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
