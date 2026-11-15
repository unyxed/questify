import { Flame } from "lucide-react";
import type { ReactNode } from "react";
import { PetCanvas } from "../canvas/pet/pet-canvas";
import { homeNumbers } from "../screens/home/home-model";
import { XpRing as Ring } from "../views/xp-ring/xp-ring";
import { usePetState, useProgress, useServices, useShellState } from "./context";

const isMac = typeof navigator !== "undefined" && /mac/i.test(navigator.userAgent);

function XpRing() {
  const n = homeNumbers(useProgress());
  return (
    <div className="dock-item" title="XP">
      <Ring fraction={n.levelFraction} />
      <span className="dock-value">{n.xp} XP</span>
    </div>
  );
}

function LevelItem() {
  const n = homeNumbers(useProgress());
  return (
    <Item title="Level">
      <span className="dock-value">Lv {n.level}</span>
    </Item>
  );
}

function StreakItem() {
  const n = homeNumbers(useProgress());
  return (
    <Item title="Streak">
      <Flame size={16} strokeWidth={1.6} aria-hidden="true" />
      <span className="dock-value">
        {n.streak} {n.streak === 1 ? "day" : "days"}
      </span>
    </Item>
  );
}

function Item(props: { title: string; children: ReactNode }) {
  return (
    <div className="dock-item" title={props.title}>
      {props.children}
    </div>
  );
}

function PetWidget() {
  const { petStore } = useServices();
  const pet = usePetState();

  return (
    <div className="dock-item dock-pet-item" title="Companion Pet">
      {pet.speech && (
        <div className="dock-pet-speech" role="status" aria-live="polite">
          <span className="dock-pet-speech-arrow" aria-hidden="true" />
          <span className="dock-pet-speech-text">{pet.speech}</span>
        </div>
      )}
      <button
        type="button"
        className="dock-pet-button"
        onClick={() => {
          petStore.poke();
        }}
        title="Your companion pet (click to poke)"
        aria-label={`Companion Pet: ${pet.state}${pet.speech ? `. Saying: ${pet.speech}` : ""}`}
      >
        <PetCanvas scale={2} state={pet.state} particles={pet.particles} />
      </button>
    </div>
  );
}

/** Bottom HUD with live progress numbers; the layout decides what shows. */
function Widget({ id }: { id: string }) {
  switch (id) {
    case "xpRing":
      return <XpRing />;
    case "level":
      return <LevelItem />;
    case "streak":
      return <StreakItem />;
    case "quest":
      return (
        <Item title="Today's quest">
          <span className="dock-muted">No quest yet</span>
        </Item>
      );
    case "pet":
      return <PetWidget />;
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
