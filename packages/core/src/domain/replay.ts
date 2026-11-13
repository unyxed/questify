/**
 * Folds events, oldest first, into a state. Every progress view (XP, level, streak, heatmap, lesson
 * status) is a `replay` with its own reducer, so the same log always gives the same answer.
 */
export function replay<E, S>(events: Iterable<E>, initial: S, step: (state: S, event: E) => S): S {
  let state = initial;
  for (const event of events) state = step(state, event);
  return state;
}
