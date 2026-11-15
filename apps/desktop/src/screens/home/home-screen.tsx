import { domain } from "@questify/core";
import { Flame, Play } from "lucide-react";
import { useEffect } from "react";
import { useProgress, useServices, useShellState } from "../../shell/context";
import { ArtSlot } from "../../views/art-slot/art-slot";
import { CompanionPanel, RadarChart, RpgVitals, XpRing } from "../../views";
import type { LibraryController } from "../library/library-controller";
import { ActivityPanel } from "./activity-panel";
import { homeNumbers, nextQuest } from "./home-model";
import { useLoadedCourses } from "../use-loaded-courses";
import "./home.css";

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Today at a glance: XP ring, level, streak and the quest to continue. The numbers are the event
 * log's projection, so they are the same after a restart. Enter continues, L opens the library
 * (handled by the shell).
 */
export function HomeScreen(props: {
  controller: LibraryController;
  active: boolean;
  onContinue: (course: string, lesson: string) => void;
  onLibrary: () => void;
}) {
  const { controller, active, onContinue, onLibrary } = props;
  const { progress } = useServices();
  const snapshot = useProgress();
  const { art } = useShellState();
  const courses = useLoadedCourses(controller);
  const numbers = homeNumbers(snapshot);
  const quest = courses.state === "ready" ? nextQuest(courses.courses, snapshot) : null;

  // A new day may have started since the app opened; recompute when Home is shown.
  useEffect(() => {
    if (active) progress.refresh();
  }, [active, progress]);

  useEffect(() => {
    if (!active || quest === null) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      onContinue(quest.course, quest.lesson);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [active, quest, onContinue]);

  const rpgStats = domain.deriveRpgStats(snapshot);
  const rpgVitals = domain.deriveRpgVitals(snapshot);

  return (
    <section className="home" aria-label="Home">
      <h1 className="home-title">Today</h1>

      <div className="home-dashboard-grid">
        {/* Left Column: Character Profile & Vitals */}
        <div className="home-col-profile">
          <div className="home-stats">
            {art.portrait ? (
              <div className="home-portrait">
                <ArtSlot slot={art.portrait} />
              </div>
            ) : null}
            <div
              className="home-ring"
              aria-label={`${String(numbers.xp)} XP, level ${String(numbers.level)}`}
            >
              <XpRing fraction={numbers.levelFraction} size={96} strokeWidth={7} />
              <div className="home-ring-text">
                <span className="home-level">Lv {numbers.level}</span>
                <span className="home-xp">{numbers.xp} XP</span>
              </div>
            </div>
            <dl className="home-facts">
              <div>
                <dt>Next level</dt>
                <dd>{numbers.xpToNextLevel} XP to go</dd>
              </div>
              <div>
                <dt>Streak</dt>
                <dd>
                  <Flame size={15} strokeWidth={1.6} aria-hidden="true" /> {numbers.streak}{" "}
                  {numbers.streak === 1 ? "day" : "days"}
                  {numbers.longestStreak > numbers.streak
                    ? ` · best ${String(numbers.longestStreak)}`
                    : ""}
                </dd>
              </div>
              <div>
                <dt>Rest days</dt>
                <dd title="A rest day keeps your streak when you miss a single day">
                  {numbers.restDaysLeft} of {domain.DEFAULT_FREEZE_RULES.freezes} left
                </dd>
              </div>
            </dl>
          </div>

          <div className="home-vitals-card">
            <h2 className="home-card-heading">Vitals</h2>
            <RpgVitals vitals={rpgVitals} />
          </div>
        </div>

        {/* Center Column: Radar Attributes & Nyx Companion */}
        <div className="home-col-center">
          <div className="home-radar-card">
            <h2 className="home-card-heading">Attributes</h2>
            <RadarChart stats={rpgStats} size={250} />
          </div>

          <CompanionPanel />
        </div>

        {/* Right Column: Quest & Heatmap */}
        <div className="home-col-right">
          <div className="home-continue">
            {courses.state === "loading" ? (
              <p className="home-muted">Looking for your quests…</p>
            ) : quest === null ? (
              <>
                <h2>No quest waiting</h2>
                <p className="home-muted">
                  {courses.courses.length === 0
                    ? "Add a course to your library folder to begin."
                    : "Everything in your library is complete. Nicely done."}
                </p>
                <button type="button" onClick={onLibrary}>
                  Open the Library <kbd>L</kbd>
                </button>
              </>
            ) : (
              <>
                <h2>{quest.status === "in_progress" ? "Continue" : "Start your next quest"}</h2>
                <p className="home-quest-title">{quest.title}</p>
                <p className="home-muted">{quest.courseTitle}</p>
                <button
                  type="button"
                  className="home-go"
                  onClick={() => {
                    onContinue(quest.course, quest.lesson);
                  }}
                >
                  <Play size={14} strokeWidth={1.8} aria-hidden="true" />
                  {quest.status === "in_progress" ? "Continue" : "Start"} <kbd>Enter</kbd>
                </button>
              </>
            )}
          </div>

          <ActivityPanel
            activity={snapshot.activity}
            today={progress.today()}
            restDays={snapshot.streak.restDays}
          />
        </div>
      </div>
    </section>
  );
}
