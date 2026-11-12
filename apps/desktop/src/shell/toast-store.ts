export interface Toast {
  readonly id: number;
  readonly severity: "error" | "warning" | "info";
  readonly title: string;
  readonly message: string;
}

/** One-off messages (a failed command, a startup problem). Config problems come from ShellConfig. */
export class ToastStore {
  #toasts: readonly Toast[] = [];
  #next = 1;
  readonly #listeners = new Set<() => void>();

  get toasts(): readonly Toast[] {
    return this.#toasts;
  }

  push(toast: Omit<Toast, "id">): void {
    this.#toasts = [...this.#toasts, { ...toast, id: this.#next++ }];
    this.#emit();
  }

  dismiss(id: number): void {
    this.#toasts = this.#toasts.filter((t) => t.id !== id);
    this.#emit();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #emit(): void {
    for (const listener of [...this.#listeners]) listener();
  }
}
