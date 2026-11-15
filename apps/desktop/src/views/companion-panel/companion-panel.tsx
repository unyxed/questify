import { PetCanvas } from "../../canvas/pet/pet-canvas";
import { usePetState, useServices } from "../../shell/context";
import "./companion-panel.css";

export interface CompanionPanelProps {
  readonly onPoke?: (() => void) | undefined;
}

function getNightGreeting(hour: number): string {
  if (hour >= 21 || hour < 5) {
    return "Quiet night, sharp mind. The stars are out — Nyx's favorite hour!";
  }
  if (hour < 12) {
    return "Morning! Ready to level up your craft today?";
  }
  if (hour < 18) {
    return "Deep focus time. One test at a time, we've got this!";
  }
  return "Evening approaches. Time to wrap up today's quest chain.";
}

export function CompanionPanel(props: CompanionPanelProps) {
  const { onPoke } = props;
  const { petStore } = useServices();
  const pet = usePetState();

  const currentHour = new Date().getHours();
  const isNight = currentHour >= 21 || currentHour < 5;
  const defaultSpeech = getNightGreeting(currentHour);
  const speechText = pet.speech ?? defaultSpeech;

  const handlePoke = () => {
    petStore.poke();
    onPoke?.();
  };

  return (
    <div
      className="companion-panel"
      onClick={handlePoke}
      role="button"
      tabIndex={0}
      aria-label="Nyx companion. Click to interact."
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handlePoke();
        }
      }}
    >
      <div className="companion-avatar-box">
        <PetCanvas state={pet.state} scale={1.8} particles={pet.particles} />
      </div>

      <div className="companion-speech-area">
        <div className="companion-header">
          <span className="companion-name">Nyx</span>
          <span className="companion-role">{isNight ? "Night Companion" : "AI Companion"}</span>
          {pet.state !== "idle" ? <span className="companion-poke-hint">({pet.state})</span> : null}
        </div>

        <p className="companion-speech">
          <em>"{speechText}"</em>
        </p>

        <span className="companion-poke-hint">Click Nyx to interact</span>
      </div>
    </div>
  );
}
