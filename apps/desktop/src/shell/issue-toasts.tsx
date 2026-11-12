import { AlertTriangle, CircleAlert, X } from "lucide-react";
import { useState } from "react";
import { useServices, useShellState, useToasts } from "./context";

interface Row {
  readonly key: string;
  readonly severity: "error" | "warning" | "info";
  readonly title: string;
  readonly message: string;
  readonly dismiss: () => void;
}

/**
 * Plain-language problems: config files that failed validation (the last good version keeps
 * running) and one-off messages. Config rows come back if the problem text changes.
 */
export function IssueToasts() {
  const { issues } = useShellState();
  const { toasts: store } = useServices();
  const toasts = useToasts();
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  const rows: Row[] = [
    ...issues
      .map((issue) => ({ issue, key: `${issue.file}|${issue.message}` }))
      .filter(({ key }) => !dismissed.has(key))
      .map(({ issue, key }) => ({
        key,
        severity: issue.severity,
        title: issue.file,
        message:
          issue.severity === "error"
            ? `${issue.message}. Keeping the last working version.`
            : issue.message,
        dismiss: () => {
          setDismissed(new Set([...dismissed, key]));
        },
      })),
    ...toasts.map((t) => ({
      key: `toast-${String(t.id)}`,
      severity: t.severity,
      title: t.title,
      message: t.message,
      dismiss: () => {
        store.dismiss(t.id);
      },
    })),
  ];

  if (rows.length === 0) return null;
  return (
    <div className="toasts" role="region" aria-label="Notifications">
      {rows.map((row) => (
        <div key={row.key} className="toast" data-severity={row.severity} role="status">
          {row.severity === "error" ? (
            <CircleAlert size={16} strokeWidth={1.7} aria-hidden="true" />
          ) : (
            <AlertTriangle size={16} strokeWidth={1.7} aria-hidden="true" />
          )}
          <div className="toast-text">
            <strong>{row.title}</strong>
            <span>{row.message}</span>
          </div>
          <button type="button" aria-label="Dismiss" onClick={row.dismiss}>
            <X size={14} strokeWidth={1.7} />
          </button>
        </div>
      ))}
    </div>
  );
}
