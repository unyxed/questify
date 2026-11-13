/** The current instant. Injected so `core` never reads the system clock (and tests can fix it). */
export interface Clock {
  now(): Date;
}
