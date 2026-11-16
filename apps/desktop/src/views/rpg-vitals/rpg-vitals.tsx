import type { domain } from "@questify/core";
import { Heart, Target } from "lucide-react";
import "./rpg-vitals.css";

export interface RpgVitalsProps {
  readonly vitals: domain.RpgVitals;
}

/**
 * Two bars the event log can answer honestly: rest days still available, and the share of completed
 * lessons passed on a clean submit. A fresh profile reads 0% for both instead of a made-up floor.
 */
export function RpgVitals(props: RpgVitalsProps) {
  const { vitals } = props;

  const items = [
    {
      kind: "energy",
      label: "Energy",
      hint: "Rest days left. A rest day keeps your streak when you miss a single day.",
      value: vitals.energy,
      Icon: Heart,
    },
    {
      kind: "focus",
      label: "Focus",
      hint: "Share of completed lessons passed with no failed submit.",
      value: vitals.focus,
      Icon: Target,
    },
  ] as const;

  return (
    <div className="rpg-vitals" aria-label="Player Vitals">
      {items.map((item) => (
        <div key={item.kind} className="rpg-vital-item" title={item.hint}>
          <div className="rpg-vital-header">
            <span className="rpg-vital-label">
              <item.Icon size={12} strokeWidth={2} aria-hidden="true" />
              {item.label}
            </span>
            <span className="rpg-vital-val">{String(item.value)}%</span>
          </div>
          <div className="rpg-vital-track" aria-hidden="true">
            <div
              className="rpg-vital-fill"
              data-kind={item.kind}
              style={{ width: `${String(Math.min(100, Math.max(0, item.value)))}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
