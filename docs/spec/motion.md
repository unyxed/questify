# Motion

Status: spec. Animation matters, but it serves feedback: reward, progress, unlock, focus.

## Principles

- Motion communicates state. Every reward has anticipation, hit, and settle; repeats get shorter.
- Idle means still: no running loops when nothing changes (canvas redraws on demand).
- Always skippable: reduce-motion (setting and OS preference) swaps motion for instant state changes.
- Degrades gracefully: a frame-time monitor lowers effect density, then frame rate, then disables particles.

## Layers

- **DOM motion** (panes, modals, lists, number counters): the `motion` library with a shared set of springs and easings defined as tokens (`fast`, `base`, `slow`, `spring-soft`, `spring-snappy`).
- **Canvas motion** (map, tree, pet, effects): PixiJS ticker. One scheduler for all canvases, started when something is animating and stopped when not.
- **Choreography**: a small timeline helper (sequence, parallel, delay, callbacks) used by reward sequences so XP count-up, bar fill, level banner, and particles line up.
- Time is injected (`Clock`) so tests can step animations deterministically.

## Catalog

`countUp`, `ringFill`, `flash`, `pulse`, `shimmer`, `burst` (particles, confetti), `typewriter`, `reveal` (wipe/dissolve), `edgeTrail` (light travelling along a graph edge), `cameraGlide`, `shake`, `unlockReveal`, `tierUp`, `levelUp`.

## Where it is used

XP gain (count-up, ring fill, floating +xp), level-up (banner, burst, pet reaction), streak flame, test results (cascading check/cross), skill tier-up and edge light-up (`skill-tree.md`), map node completion pulse and critical-path flow (`roadmap-format.md`), unlock reveals, pet animations (`pet-and-animation.md`), view transitions (short, directional).

## Adaptive degradation

p95 frame time over 30 frames above 20 ms: turn liquid glass off first (ADR 0015; it falls back to flat solid surfaces), then reduce particle count, then cap at 30 fps, then disable particles. Choice persists per machine, so a wrong choice from a slow first run (a cold start, a background build) sticks; Settings > Motion & Effects shows the current tier and can reset it (command bar `motion.reset`). Video playback suspends non-essential effects.

## Testing

- Deterministic: fake clock, assert values at fixed times.
- Property: tweens end exactly at target; timelines fire each callback once; stopping leaves no timers.
- Visual tests at keyframes for key effects.
- Perf test: map with 500 nodes and an active effect stays within budget in a headless benchmark.
