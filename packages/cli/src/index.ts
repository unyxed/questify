/**
 * questify CLI: a Node adapter over @questify/core.
 *   pnpm questify validate PATH [--check]
 */
import { runCli } from "./cli";

// pnpm runs scripts inside this package; INIT_CWD is the folder the owner typed the command in.
const cwd = process.env["INIT_CWD"] ?? process.cwd();

process.exitCode = await runCli(
  process.argv.slice(2),
  {
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
  },
  cwd,
);
