import { useState } from "react";
import { useShellState } from "./context";
import { RAIL } from "./registry";

/** Left rail: icon buttons for the screens named in the layout. Navigation arrives with the screens. */
export function Rail() {
  const { layout } = useShellState();
  const [active, setActive] = useState("home");
  return (
    <nav className="rail" aria-label="Screens">
      {layout.rail.map((id) => {
        const meta = RAIL[id];
        if (!meta) return null;
        const Icon = meta.icon;
        return (
          <button
            key={id}
            type="button"
            className="rail-item"
            aria-label={meta.label}
            aria-current={active === id ? "page" : undefined}
            title={meta.label}
            onClick={() => {
              setActive(id);
            }}
          >
            <Icon size={19} strokeWidth={1.6} />
          </button>
        );
      })}
    </nav>
  );
}
