import type { CancelSignal } from "../ports/test-runner";

export interface CancelSource {
  readonly signal: CancelSignal;
  cancel(): void;
}

/** A cancel signal without the DOM (core has no `AbortController`). For tests and stories. */
export function createCancelSource(): CancelSource {
  let aborted = false;
  const listeners: (() => void)[] = [];
  const signal: CancelSignal = {
    get aborted() {
      return aborted;
    },
    addEventListener(_type, listener) {
      listeners.push(listener);
    },
  };
  return {
    signal,
    cancel() {
      aborted = true;
      listeners.splice(0).forEach((l) => {
        l();
      });
    },
  };
}
