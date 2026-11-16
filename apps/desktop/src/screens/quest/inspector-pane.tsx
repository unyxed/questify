import { type app, domain } from "@questify/core";
import { Lightbulb, Eye, ShieldAlert, Sparkles, Check, X, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PetCanvas } from "../../canvas";
import { useProgress, useServices } from "../../shell/context";
import type { QuestRun } from "./quest-run";

const TIER_DESCRIPTIONS: Record<number, string> = {
  1: "A guiding observation or question. No code.",
  2: "Names the concept or function to use, with at most 3 lines of code.",
  3: "Step-by-step approach outline with partial code.",
};

export function InspectorPane(props: {
  questRef: app.QuestRef;
  courseVersion: string | null;
  run?: QuestRun | null;
}) {
  const { questRef, courseVersion, run } = props;
  const { hintService, lessonSession, toasts, petStore } = useServices();
  // Subscribes to live progress updates
  const progressSnapshot = useProgress();

  const [confirmingHint, setConfirmingHint] = useState(false);
  const [confirmingReveal, setConfirmingReveal] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  /** One hint purchase or reveal at a time; see `handleUnlock`. */
  const spending = useRef(false);
  const [localRevealed, setLocalRevealed] = useState(false);
  const [solutionTexts, setSolutionTexts] = useState<Record<string, string>>({});
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);

  const status = hintService.getStatus(questRef);
  const { lessonKind, unlockedHints, tutorQA, nextTier, nextPreview, canRequestNext, revealed } =
    status;
  const isRevealed = revealed || localRevealed;
  const lessonId = questRef.lesson.lesson?.id;
  const lessonProgress = lessonId
    ? domain.lessonStatus(progressSnapshot, questRef.course, lessonId)
    : null;
  const isCompleted = lessonProgress?.status === "completed";

  const questionPreview = domain.previewHintCost({
    tier: 1,
    currentXp: progressSnapshot.xp,
    spentToday: status.spentToday,
  });

  useEffect(() => {
    if (!isRevealed) return;
    const files = questRef.lesson.files.solution;
    let alive = true;
    Promise.all(
      files.map(async (file) => {
        const text = await lessonSession.readSolutionFile(questRef, file);
        return [file, text ?? ""] as const;
      }),
    )
      .then((entries) => {
        if (alive) {
          setSolutionTexts(Object.fromEntries(entries));
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [isRevealed, questRef, lessonSession]);

  const handleUnlock = async () => {
    // Enter on the focused confirm button fires its click *and* the window keydown handler, so
    // without this the hint (and its XP penalty) was recorded twice. State cannot guard it: both
    // calls run before React applies `setUnlocking`.
    if (spending.current) return;
    if (nextTier === null || !canRequestNext.allowed || unlocking) return;
    spending.current = true;
    setUnlocking(true);
    try {
      const result = await hintService.unlockHint(questRef, courseVersion ?? "1.0", nextTier);
      setConfirmingHint(false);
      toasts.push({
        severity: "info",
        title: `Hint Unlocked: Tier ${String(result.tier)}`,
        message:
          result.outcome.actualPenalty === 0
            ? "Unlocked for 0 XP (protected by level floor)."
            : `Unlocked for ${String(result.outcome.actualPenalty)} XP.`,
      });
    } catch (error) {
      toasts.push({
        severity: "error",
        title: "Could not unlock hint",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      spending.current = false;
      setUnlocking(false);
    }
  };

  const handleReveal = async () => {
    if (spending.current) return;
    spending.current = true;
    try {
      const outcome = await hintService.revealSolution(questRef, courseVersion ?? "1.0");
      setConfirmingReveal(false);
      setLocalRevealed(true);
      if (outcome.forfeited) {
        toasts.push({
          severity: "warning",
          title: "Solution Revealed",
          message: "Reference solution revealed. Lesson completion XP is forfeited.",
        });
      } else {
        toasts.push({
          severity: "info",
          title: "Solution Revealed",
          message: "Reference solution revealed for review.",
        });
      }
    } catch (error) {
      toasts.push({
        severity: "error",
        title: "Could not reveal solution",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      spending.current = false;
    }
  };

  const handleAskQuestion = async () => {
    const trimmed = question.trim();
    if (!trimmed || asking) return;
    setAsking(true);
    petStore.dispatch({ type: "ai_busy", busy: true });
    try {
      const editableFiles = questRef.lesson.lesson?.run?.edit ?? questRef.lesson.files.starter;
      const fileEntries = await Promise.all(
        editableFiles.map(async (file) => {
          try {
            const text = await lessonSession.readFile(questRef, file);
            return [file, text ?? ""] as const;
          } catch {
            return [file, ""] as const;
          }
        }),
      );
      const files = Object.fromEntries(fileEntries);

      const solutionEntries = await Promise.all(
        questRef.lesson.files.solution.map(async (file) => {
          try {
            return await lessonSession.readSolutionFile(questRef, file);
          } catch {
            return null;
          }
        }),
      );
      const solutionCode = solutionEntries.filter((s): s is string => s !== null).join("\n\n");

      const lastTestReport = run?.state.kind === "done" ? run.state.report : undefined;

      const res = await hintService.askQuestion(questRef, courseVersion ?? "1.0", trimmed, {
        files,
        solutionCode,
        lastTestReport,
      });

      setQuestion("");
      toasts.push({
        severity: "info",
        title: "Nyx Answered",
        message:
          res.actualPenalty === 0
            ? "Answer provided for 0 XP (protected by level floor)."
            : `Answer provided for ${String(res.actualPenalty)} XP.`,
      });
    } catch (error) {
      toasts.push({
        severity: "error",
        title: "Could not get answer",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      setAsking(false);
      petStore.dispatch({ type: "ai_busy", busy: false });
    }
  };

  // Global 'h' shortcut opens the hint modal. Registered once per permission change: re-adding a
  // window listener on every render was pure churn.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(".cm-editor, input, textarea, [role='dialog'], [cmdk-root]") != null) {
        return;
      }

      if (e.key === "h" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (canRequestNext.allowed) {
          e.preventDefault();
          setConfirmingHint(true);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [canRequestNext.allowed]);

  // Keys for the open confirmation modal. Registered only while one is open; the handlers it calls
  // come from a ref so this does not re-register on every render.
  const actions = useRef({ unlock: handleUnlock, reveal: handleReveal });

  useEffect(() => {
    actions.current = { unlock: handleUnlock, reveal: handleReveal };
  });

  useEffect(() => {
    if (!confirmingHint && !confirmingReveal) return undefined;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setConfirmingHint(false);
        setConfirmingReveal(false);
        return;
      }
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (confirmingHint) void actions.current.unlock();
      if (confirmingReveal) void actions.current.reveal();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmingHint, confirmingReveal]);

  return (
    <section className="view inspector-view" aria-label="Inspector">
      <h2 className="view-title">Inspector</h2>
      <p className="view-blurb">Hints, guidance, and solution controls for this quest.</p>

      {/* Unlocked Hints List (Free to re-read) */}
      <div className="inspector-section">
        <h3 className="section-title">
          <Lightbulb size={14} aria-hidden="true" />
          Hints ({String(unlockedHints.length)})
        </h3>
        {unlockedHints.length === 0 ? (
          <p className="hint-empty">No hints unlocked yet.</p>
        ) : (
          <ul className="unlocked-hints-list">
            {unlockedHints.map((h) => (
              <li key={h.tier} className="unlocked-hint-item">
                <div className="hint-header">
                  <span className="hint-tier-tag">
                    Tier {String(h.tier)}: {h.name}
                  </span>
                  <span className="hint-free-badge">Unlocked</span>
                </div>
                <div className="hint-body">{h.text}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Next Hint Unlock Card */}
      {lessonKind === "project" ? (
        <div className="hint-blocked-notice">
          <ShieldAlert size={14} aria-hidden="true" />
          <span>Project lessons disable hints. Solve this challenge on your own!</span>
        </div>
      ) : nextTier !== null ? (
        <div className="next-hint-card">
          <div className="next-hint-header">
            <h4>
              Next: Tier {String(nextTier)} ({nextPreview ? String(nextPreview.tier) : ""})
            </h4>
            {nextPreview && (
              <span className="hint-cost-pill">
                {nextPreview.actualPenalty === 0
                  ? "0 XP (Free)"
                  : `${String(nextPreview.actualPenalty)} XP`}
              </span>
            )}
          </div>
          <p className="hint-desc">{TIER_DESCRIPTIONS[nextTier] ?? ""}</p>
          {nextPreview?.atLevelFloor && (
            <p className="hint-notice level-floor">
              <ShieldAlert size={12} aria-hidden="true" />
              Protected by level floor: penalty stops at your current level.
            </p>
          )}
          {nextPreview?.atDailyCap && (
            <p className="hint-notice daily-cap">
              <ShieldAlert size={12} aria-hidden="true" />
              Daily 100 XP hint penalty cap reached.
            </p>
          )}

          {canRequestNext.allowed ? (
            <button
              type="button"
              className="hint-unlock-button"
              disabled={unlocking}
              onClick={() => {
                setConfirmingHint(true);
              }}
            >
              <Sparkles size={14} aria-hidden="true" />
              Unlock Hint <kbd>h</kbd>
            </button>
          ) : (
            <p className="hint-unavailable">{canRequestNext.reason}</p>
          )}
        </div>
      ) : (
        <div className="all-hints-unlocked">
          <Check size={14} aria-hidden="true" />
          <span>All hints have been unlocked for this quest.</span>
        </div>
      )}

      {/* Tutor Q&A History */}
      {tutorQA.length > 0 && (
        <div className="inspector-section tutor-qa-section">
          <h3 className="section-title">
            <MessageSquare size={14} aria-hidden="true" />
            Tutor Conversation ({String(tutorQA.length)})
          </h3>
          <div className="tutor-qa-list">
            {tutorQA.map((item, index) => (
              <div key={index} className="tutor-qa-item">
                <div className="tutor-qa-question">
                  <strong>You:</strong> {item.question}
                </div>
                <div className="tutor-qa-answer">
                  <div className="tutor-qa-author">
                    <PetCanvas scale={1} state="happy" ariaLabel="Nyx" />
                    <strong>Nyx:</strong>
                  </div>
                  <div className="tutor-qa-text">{item.answer}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ask Tutor Section */}
      {lessonKind !== "project" && (
        <div className="inspector-section ask-tutor-section">
          <div className="nyx-tutor-card">
            <div className="nyx-tutor-avatar">
              <PetCanvas
                scale={2}
                state={asking ? "thinking" : isRevealed ? "oops" : "focus"}
                ariaLabel="Nyx the Octopus AI Guide"
              />
            </div>
            <div className="nyx-tutor-info">
              <div className="nyx-tutor-name">
                <span>Nyx</span>
                <span className="nyx-tutor-tag">AI Companion & Guide</span>
              </div>
              <span className="nyx-tutor-role">
                {asking
                  ? "Thinking and consulting the deep for your answer..."
                  : "Ask questions, diagnose errors, or explore concepts."}
              </span>
            </div>
          </div>
          <form
            className="ask-tutor-form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleAskQuestion();
            }}
          >
            <textarea
              className="ask-tutor-input"
              placeholder="Ask Nyx about this quest, concepts, or errors..."
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleAskQuestion();
                }
              }}
              disabled={asking}
              rows={3}
              aria-label="Ask the tutor a question"
            />
            <div className="ask-tutor-footer">
              <span className="ask-cost-note">
                {hintService.provider === null
                  ? "AI provider not configured (select one in Settings)"
                  : questionPreview.actualPenalty === 0
                    ? "Cost: 0 XP (Protected by level floor)"
                    : questionPreview.atDailyCap
                      ? "Cost: 0 XP (Daily cap reached)"
                      : "Cost: 5 XP"}
              </span>
              <button
                type="button"
                className="ask-tutor-button"
                disabled={asking || !question.trim() || hintService.provider === null}
                onClick={() => {
                  void handleAskQuestion();
                }}
              >
                <Sparkles size={13} aria-hidden="true" />
                {asking ? "Thinking..." : "Ask Nyx"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Solution Reveal Section */}
      <div className="inspector-section solution-section">
        <h3 className="section-title">
          <Eye size={14} aria-hidden="true" />
          Reference Solution
        </h3>
        {isRevealed ? (
          <div className="solution-revealed-card">
            {isCompleted ? (
              <p className="solution-warning">
                Reference solution revealed for completed quest review.
              </p>
            ) : (
              <p className="solution-warning">
                Solution revealed. This quest will award 0 XP upon completion.
              </p>
            )}
            <div className="solution-code-files">
              {Object.entries(solutionTexts).map(([file, code]) => (
                <div key={file} className="solution-file">
                  <div className="solution-file-name">{file}</div>
                  <pre className="solution-code">
                    <code>{code}</code>
                  </pre>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="solution-hidden-card">
            <p className="solution-blurb">
              Stuck? You can reveal the reference solution. Doing so forfeits the lesson XP award,
              but your streak and completion progress will still count.
            </p>
            <button
              type="button"
              className="reveal-solution-button"
              onClick={() => {
                setConfirmingReveal(true);
              }}
            >
              Reveal Solution
            </button>
          </div>
        )}
      </div>

      {/* Hint Confirmation Modal */}
      {confirmingHint && nextPreview && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => {
            setConfirmingHint(false);
          }}
        >
          <div
            className="pane hint-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="hint-modal-title"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <div className="modal-header">
              <h3 id="hint-modal-title">Unlock Tier {String(nextTier)} Hint?</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => {
                  setConfirmingHint(false);
                }}
                aria-label="Close dialog"
              >
                <X size={14} />
              </button>
            </div>
            <p className="modal-desc">
              {nextTier !== null ? (TIER_DESCRIPTIONS[nextTier] ?? "") : ""}
            </p>
            <div className="modal-cost-breakdown">
              <span>Cost:</span>
              <strong>
                {nextPreview.actualPenalty === 0
                  ? "0 XP (Protected by level floor)"
                  : `${String(nextPreview.actualPenalty)} XP`}
              </strong>
            </div>
            {nextPreview.atLevelFloor && (
              <p className="hint-notice level-floor">
                Your XP will not drop below your current level threshold.
              </p>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => {
                  setConfirmingHint(false);
                }}
              >
                Cancel <kbd>Esc</kbd>
              </button>
              <button
                type="button"
                className="modal-confirm"
                disabled={unlocking}
                onClick={() => {
                  void handleUnlock();
                }}
              >
                Unlock Hint <kbd>Enter</kbd>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Solution Reveal Confirmation Modal */}
      {confirmingReveal && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => {
            setConfirmingReveal(false);
          }}
        >
          <div
            className="pane hint-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reveal-modal-title"
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            <div className="modal-header">
              <h3 id="reveal-modal-title">Reveal Reference Solution?</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => {
                  setConfirmingReveal(false);
                }}
                aria-label="Close dialog"
              >
                <X size={14} />
              </button>
            </div>
            <p className="modal-desc danger-note">
              Revealing the solution will forfeit 100% of the XP award for this lesson. Your streak
              and progress completion will still count.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => {
                  setConfirmingReveal(false);
                }}
              >
                Cancel <kbd>Esc</kbd>
              </button>
              <button
                type="button"
                className="modal-confirm danger"
                onClick={() => {
                  void handleReveal();
                }}
              >
                Confirm Reveal <kbd>Enter</kbd>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
