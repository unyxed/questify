import type { domain } from "@questify/core";
import { Heart, Sparkles, Target } from "lucide-react";
import "./rpg-vitals.css";

export interface RpgVitalsProps {
  readonly vitals: domain.RpgVitals;
}

export function RpgVitals(props: RpgVitalsProps) {
  const { vitals } = props;

  const items = [
    {
      kind: "hp",
      label: "Energy",
      value: vitals.hp,
      Icon: Heart,
    },
    {
      kind: "focus",
      label: "Focus",
      value: vitals.focus,
      Icon: Target,
    },
    {
      kind: "motivation",
      label: "Motivation",
      value: vitals.motivation,
      Icon: Sparkles,
    },
  ] as const;

  return (
    <div className="rpg-vitals" aria-label="Player Vitals">
      {items.map((item) => (
        <div key={item.kind} className="rpg-vital-item">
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
