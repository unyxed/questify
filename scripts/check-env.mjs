// questify check:env: checks the build prerequisites on this machine and says how to fix gaps.
// Dependency-free on purpose (it must run before `pnpm install`). No shell is used.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { platform } from "node:os";

const root = new URL("..", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));

/** @returns {string | null} stdout of a command, or null if it cannot run. */
function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", windowsHide: true });
  return r.error || r.status !== 0 ? null : `${r.stdout}${r.stderr}`.trim();
}

/** @param {string} v */
const major = (v) => Number.parseInt(v.replace(/^[^\d]*/, ""), 10);

let failed = false;
function report(level, name, detail, fix) {
  const tag = level === "ok" ? "ok  " : level === "warn" ? "warn" : "FAIL";
  process.stdout.write(`[${tag}] ${name}: ${detail}\n`);
  if (fix && level !== "ok") {
    process.stdout.write(`       ${level === "fail" ? "fix" : "note"}: ${fix}\n`);
  }
  if (level === "fail") failed = true;
}

// Node
const wantNode = major(pkg.engines.node.replace(">=", ""));
const haveNode = major(process.version);
if (haveNode >= wantNode) {
  report("ok", "node", process.version);
} else {
  report(
    "fail",
    "node",
    `${process.version}, need >= ${wantNode}`,
    "install Node from https://nodejs.org (see .node-version)",
  );
}

// pnpm (pinned by "packageManager")
const wantPnpm = String(pkg.packageManager).replace("pnpm@", "");
// Under `pnpm run`, the version is in the user agent. Standalone, spawn the fixed literal
// command `pnpm --version`; on Windows pnpm is a .cmd shim, which needs a shell. No user input.
const agent = /^pnpm\/(\S+)/.exec(process.env.npm_config_user_agent ?? "");
const pnpm = agent
  ? agent[1]
  : (() => {
      const r = spawnSync("pnpm --version", {
        encoding: "utf8",
        shell: platform() === "win32",
        windowsHide: true,
      });
      return r.error || r.status !== 0 ? null : r.stdout.trim();
    })();
if (pnpm === null) report("fail", "pnpm", "not found", `npm install -g pnpm@${wantPnpm}`);
else if (major(pnpm) < major(wantPnpm))
  report("fail", "pnpm", `${pnpm}, need >= ${major(wantPnpm)}`, `npm install -g pnpm@${wantPnpm}`);
else report("ok", "pnpm", pnpm);

// Rust (rust-toolchain.toml selects the channel; rustup installs it on first use)
const cargo = run("cargo", ["--version"]);
if (cargo === null) {
  report("fail", "rust", "cargo not found", "install rustup from https://rustup.rs");
} else {
  report("ok", "rust", cargo);
}

// Platform build requirements for Tauri
if (platform() === "win32") {
  const vswhere = `${process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)"}\\Microsoft Visual Studio\\Installer\\vswhere.exe`;
  const msvc = run(vswhere, [
    "-products",
    "*",
    "-latest",
    "-property",
    "installationPath",
    "-requires",
    "Microsoft.VisualStudio.Component.VC.Tools.x86.x64",
  ]);
  if (msvc) {
    report("ok", "msvc build tools", msvc);
  } else {
    report(
      "fail",
      "msvc build tools",
      "not found",
      "install 'Build Tools for Visual Studio' with the C++ workload",
    );
  }
} else if (platform() === "linux") {
  report(
    "warn",
    "linux libs",
    "not checked",
    "Tauri needs webkit2gtk and build essentials; see https://tauri.app/start/prerequisites/",
  );
}

// Optional tools
for (const [name, cmd, args, why] of [
  ["ffmpeg", "ffmpeg", ["-version"], "video import (will ship with the app later)"],
  ["zed", "zed", ["--version"], "'Open in Zed' for large projects"],
]) {
  if (run(cmd, args) === null) {
    report("warn", `${name} (optional)`, "not found", why);
  } else {
    report("ok", `${name} (optional)`, "found");
  }
}
if (platform() === "win32") {
  if (run("wsl.exe", ["--status"]) === null) {
    report(
      "warn",
      "wsl (optional)",
      "not available",
      "needed only for lessons that run on the Linux target",
    );
  } else {
    report("ok", "wsl (optional)", "available");
  }
}

process.stdout.write(
  failed ? "\nSome required prerequisites are missing.\n" : "\nAll required prerequisites found.\n",
);
process.exit(failed ? 1 : 0);
