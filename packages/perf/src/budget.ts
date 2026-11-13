/**
 * Performance budgets. A budget is a ceiling, set several times above the measured baseline so a
 * slow CI runner does not flake, yet low enough to catch an accidental O(n^2) or a bundle that
 * doubles. `PERF_FACTOR` (default 1) scales every time budget for a slower machine. Tighten a
 * budget when the baseline improves; never loosen one just to make a run pass.
 */
export const FACTOR = Number(process.env["PERF_FACTOR"] ?? "1") || 1;

/** Runs `fn` `runs` times (after one warm-up) and returns the median in milliseconds. */
export async function medianMs(fn: () => unknown, runs = 7): Promise<number> {
  await Promise.resolve(fn());
  const samples: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    await Promise.resolve(fn());
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)] ?? 0;
}

/** Prints the measurement (so CI logs keep a history) and returns the scaled budget. */
export function report(name: string, measured: number, budget: number, unit = "ms"): number {
  const scaled = unit === "ms" ? budget * FACTOR : budget;
  process.stdout.write(
    `[perf] ${name}: ${measured.toFixed(1)} ${unit} (budget ${scaled.toFixed(0)} ${unit})\n`,
  );
  return scaled;
}
