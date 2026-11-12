import { useShellState } from "./context";
import { RAIL } from "./registry";

/** Left rail: one icon button per screen named in the layout. The active screen is marked. */
export function Rail(props: { active: string; onSelect: (id: string) => void }) {
  const { layout } = useShellState();
  return (
    <nav className="rail" aria-label="Screens">
      {layout.rail.map((id, index) => {
        const meta = RAIL[id];
        if (!meta) return null;
        const Icon = meta.icon;
        return (
          <button
            key={id}
            type="button"
            className="rail-item"
            aria-label={meta.label}
            aria-current={props.active === id ? "page" : undefined}
            title={`${meta.label} (Ctrl+${String(index + 1)})`}
            onClick={() => {
              props.onSelect(id);
            }}
          >
            <Icon size={19} strokeWidth={1.6} />
          </button>
        );
      })}
    </nav>
  );
}
