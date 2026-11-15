import { domain } from "@questify/core";
import { Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { RewardSequence, type RewardSequenceState } from "../../motion/reward-sequence";
import type { Scheduler } from "../../motion/scheduler";
import { XpRing } from "../xp-ring/xp-ring";
import "./reward-sequence-card.css";

export interface RewardSequenceCardProps {
  readonly plan: domain.RewardSequencePlan;
  readonly scheduler: Scheduler;
  readonly reduceMotion?: boolean | undefined;
  readonly density?: number | undefined;
  readonly onLevelUp?: ((level: number) => void) | undefined;
  readonly onComplete?: (() => void) | undefined;
}

export function RewardSequenceCard(props: RewardSequenceCardProps) {
  const { plan, scheduler, reduceMotion, density, onLevelUp, onComplete } = props;

  const isReduced =
    reduceMotion ??
    (typeof document !== "undefined" &&
      document.documentElement.dataset["reduceMotion"] === "true");

  const [sequenceState, setSequenceState] = useState<RewardSequenceState>(() => {
    const initialFraction = plan.segments[0]
      ? plan.segments[0].startFraction
      : domain.levelFractionAt(plan.xpBefore);
    const initialLevel = plan.segments[0] ? plan.segments[0].level : plan.levelBefore;
    return {
      currentXp: plan.xpBefore,
      displayedXp: plan.xpBefore,
      xpDelta: 0,
      fraction: initialFraction,
      level: initialLevel,
      isLevelUp: false,
      fanfareActive: false,
      particles: [],
      isDone: false,
      isSkipped: false,
    };
  });

  const sequence = useMemo(() => {
    return new RewardSequence({
      plan,
      scheduler,
      reduceMotion: isReduced,
      density,
      onUpdate: (state) => {
        setSequenceState(state);
      },
      onLevelUp,
      onComplete,
    });
  }, [plan, scheduler, isReduced, density, onLevelUp, onComplete]);

  useEffect(() => {
    sequence.start();
    return () => {
      sequence.stop();
    };
  }, [sequence]);

  const handleSkip = () => {
    if (!sequenceState.isDone) {
      sequence.skip();
    }
  };

  useEffect(() => {
    if (sequenceState.isDone) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " " || event.key === "Escape") {
        event.preventDefault();
        sequence.skip();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [sequence, sequenceState.isDone]);

  const showFanfare = sequenceState.fanfareActive || sequenceState.isLevelUp;

  return (
    <div
      className="reward-card"
      data-done={sequenceState.isDone ? "true" : "false"}
      data-fanfare={showFanfare ? "true" : "false"}
      onClick={handleSkip}
      role="region"
      aria-label="Reward sequence"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleSkip();
        }
      }}
    >
      <div className="reward-card-header">
        <h3 className="reward-title">Lesson Complete</h3>
        {!sequenceState.isDone ? (
          <span className="reward-skip-hint">Click or press Space to skip</span>
        ) : null}
      </div>

      <div className="reward-body">
        <div className="reward-ring-container">
          <XpRing fraction={sequenceState.fraction} size={48} strokeWidth={4} />
          <span className="reward-ring-level">Lv {sequenceState.level}</span>
        </div>

        <div className="reward-metrics">
          <span className="reward-xp-gain">+{sequenceState.xpDelta} XP</span>
          <span className="reward-xp-total">{sequenceState.displayedXp} XP total</span>
        </div>
      </div>

      {showFanfare ? (
        <div className="reward-fanfare" role="status">
          <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
          <span>LEVEL UP! Reached Level {sequenceState.level}</span>
        </div>
      ) : null}

      {sequenceState.particles.length > 0 ? (
        <div className="reward-confetti-canvas" aria-hidden="true">
          {sequenceState.particles.map((p) => (
            <span
              key={p.id}
              className="reward-particle"
              style={{
                left: `calc(50% + ${String(p.x)}px)`,
                top: `calc(50% + ${String(p.y)}px)`,
                width: `${String(p.size)}px`,
                height: `${String(p.size)}px`,
                backgroundColor: p.color,
                opacity: p.opacity,
                transform: `rotate(${String(p.rotation)}deg)`,
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
