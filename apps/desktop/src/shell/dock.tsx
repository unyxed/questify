import { Flame, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { useShellState } from "./context";

const isMac = typeof navigator !== "undefined" && /mac/i.test(navigator.userAgent);

function XpRing() {
  const r = 11;
  const c = 2 * Math.PI * r;
  return (
    <div className="dock-item" title="XP">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <circle cx="15" cy="15" r={r} className="ring-track" />
        <circle
          cx="15"
          cy="15"
          r={r}
          className="ring-fill"
          strokeDasharray={c}
          strokeDashoffset={c}
          transform="rotate(-90 15 15)"
        />
      </svg>
      <span className="dock-value">0 XP</span>
    </div>
  );
}

function Item(props: { title: string; children: ReactNode }) {
  return (
    <div className="dock-item" title={props.title}>
      {props.children}
    </div>
  );
}

/** Bottom HUD. Values are placeholders until progress (M3) exists; the layout decides what shows. */
function Widget({ id }: { id: string }) {
  switch (id) {
    case "xpRing":
      return <XpRing />;
    case "level":
      return (
        <Item title="Level">
          <span className="dock-value">Lv 1</span>
        </Item>
      );
    case "streak":
      return (
        <Item title="Streak">
          <Flame size={16} strokeWidth={1.6} aria-hidden="true" />
          <span className="dock-value">0 days</span>
        </Item>
      );
    case "quest":
      return (
        <Item title="Today's quest">
          <span className="dock-muted">No quest yet</span>
        </Item>
      );
    case "pet":
      return (
        <Item title="Pet">
          <Sparkles size={16} strokeWidth={1.6} aria-hidden="true" />
        </Item>
      );
    case "hint":
      return (
        <div className="dock-item dock-hint">
          <kbd>{isMac ? "⌘" : "Ctrl"}</kbd>
          <kbd>K</kbd>
          <span className="dock-muted">commands</span>
        </div>
      );
    default:
      return null;
  }
}

export function Dock() {
  const { layout } = useShellState();
  return (
    <footer className="dock" aria-label="Status">
      {layout.dock.map((id) => (
        <Widget key={id} id={id} />
      ))}
    </footer>
  );
}
