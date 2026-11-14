import { clearRegistry, readStarted } from "./support/registry";
import { imagePath, killTree, processesMentioning } from "./support/process-tree";
import { ROOT_PREFIX, removeRoot } from "./support/root";

/**
 * Last line of defence after a crash or timeout: kill only what this run started (the recorded
 * questify.exe pids, checked against the image path, and processes carrying our private folders),
 * assert nothing is left, and delete the throwaway roots.
 */
export default async function globalTeardown(): Promise<void> {
  const survivors: string[] = [];
  for (const entry of readStarted()) {
    if ((await imagePath(entry.pid)) === entry.exe) await killTree(entry.pid);
    for (const stray of await processesMentioning(entry.root)) await killTree(stray.pid);
    for (const left of await processesMentioning(entry.root)) {
      survivors.push(`${left.name}#${String(left.pid)}`);
    }
    if (entry.root.includes(ROOT_PREFIX)) removeRoot(entry.root);
  }
  clearRegistry();
  if (survivors.length > 0) throw new Error(`e2e processes still running: ${survivors.join(", ")}`);
}
