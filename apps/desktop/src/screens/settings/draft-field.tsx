import { useRef, useState } from "react";

export interface DraftFieldProps {
  readonly id: string;
  readonly label: string;
  /** Accessible name; the visible label is also linked through `id`. */
  readonly ariaLabel: string;
  /** The saved value, read once when the field mounts. */
  readonly value: string;
  /**
   * Called with the final text on blur or Enter, and only when it changed. A rejected promise
   * leaves the text pending so Enter retries it (the caller shows the reason).
   */
  readonly onCommit: (value: string) => Promise<unknown> | undefined;
  readonly mono?: boolean | undefined;
}

/**
 * A text field that writes on blur or Enter instead of on every keystroke. Every write rewrites
 * config.toml and reloads the shell, and writes fired per character can land out of order (the
 * field, and sometimes characters, end up garbled).
 *
 * The draft is seeded once from `value` and not synced afterwards: while this screen is open it is
 * the only writer, and the fields unmount when the provider changes.
 */
export function DraftField(props: DraftFieldProps) {
  const [draft, setDraft] = useState(props.value);
  // Guard against a double commit when Enter is followed by the blur it triggers.
  const committed = useRef(props.value);

  const commit = () => {
    if (draft === committed.current) return;
    const value = draft;
    const previous = committed.current;
    committed.current = value;
    const result = props.onCommit(value);
    if (result instanceof Promise) {
      // A rejected write (an invalid URL, a read-only config) must not look saved.
      result.catch(() => {
        if (committed.current === value) committed.current = previous;
      });
    }
  };

  return (
    <div className="settings-field">
      <label htmlFor={props.id} className="settings-field-label">
        {props.label}
      </label>
      <input
        id={props.id}
        aria-label={props.ariaLabel}
        className={props.mono ? "settings-input settings-input-mono" : "settings-input"}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          commit();
          e.currentTarget.blur();
        }}
      />
    </div>
  );
}
