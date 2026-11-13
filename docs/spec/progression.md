# Progression: XP, levels, streaks, heatmap

Everything here is a pure function of the event log (ADR 0004). Numbers are defaults in `packages/core/src/domain/` (progression, M3.2) and may move to config later; changing them is safe because projections are recomputed from events.

## Events (v1)

`LessonOpened`, `ChapterWatched(course_id, lesson_id, from, to)`, `SkillTierReached` (derived), `TestRunFinished(kind, outcome, course_id, lesson_id, failed_count)`, `LessonCompleted(course_id, lesson_id, course_version, award_xp)`, `HintRequested(tier, cost_xp)`, `HintDelivered(tier, source)`, `SolutionRevealed`, `WorkspaceReset`, `NodeMarked(node_id, state)`, `ReviewCompleted`, `TeachBackGraded`, `CourseCreated`. Events are immutable; add fields, never change meaning. This list gives names only: payload fields are camelCase on disk (`courseId`, `lessonId`, `failedCount`, `awardXp`, `costXp`), and the exact shapes live in `spec/event-log.md`.

## XP awards

- First passing `submit` of a lesson awards `base = lesson.xp`.
- Failed submits before the first pass: after 2 failed submits, each further failed submit reduces the award by 10%, to a floor of 50% of base.
- No-hint bonus: +20% of base if the lesson was completed with zero hints and no solution reveal.
- Revealed solution: lesson can still be completed for 0 XP (kept for streak purposes and roadmap progress).
- Re-completing a lesson gives no XP. Review battles (M12) award separate, smaller XP.
- There are no fixed-XP read/watch lessons. A chapter lesson's XP comes from its rubric `xp` (lesson-format.md) and is earned by the practice, never by watching alone. A chapter with no practice may be self-attested for at most 5 XP.
- XP is dynamic: each lesson's base XP is set by the course-making agent from difficulty and time, and validated against bands. `LessonCompleted.award_xp` records the exact amount awarded, so later re-rating never rewrites history.
- Each award is split across skills by lesson `share`; `SkillXPGained(skill_id, xp)` is a derived projection (skill-tree.md).
## Hint penalties

Defined in `spec/hints.md`. In projection: penalty = min(cost, current_xp - level_floor), and the sum of penalties per day is capped.

## Levels

`threshold(L) = 50 * L * (L - 1)` total XP to reach level L:

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 10 |
|---|---|---|---|---|---|---|---|---|---|
| XP | 0 | 100 | 300 | 600 | 1000 | 1500 | 2100 | 2800 | 4500 |

Level = highest L with `threshold(L) <= total_xp`. The level floor means penalties can never drop the level: `level_floor = threshold(level_at_that_moment)`. Level-ups emit a derived `LevelUp` view event for the UI (not stored).

## Active day and streak

- A day is **active** if it has a `LessonCompleted` or `ReviewCompleted` (a chapter completed through practice counts).
- Day boundaries are local time with a rollover hour (default 04:00) so late-night sessions belong to the evening before.
- Streak = the number of active days in the run of consecutive active days that ends today or yesterday; days bridged by a rest day keep the run going but are not counted. While today is still open, a run whose last active day was two days ago stays alive if a rest day would cover yesterday (shown as a pending rest day), so the streak is not reported as lost before the day is over.
- **Rest days**: up to 2 freezes per rolling 30 days bridge a single missed day automatically (the streak continues, the bridged day shows as `rest` on the heatmap). Two or more consecutive missed days break the streak.
- Longest streak is tracked for stats.
- Streak never negative; no penalty beyond losing the count. No guilt messaging.

## Heatmap

Grid of days, columns are weeks (like a contribution graph), default last 26 weeks, adjustable. Intensity per day from completed lessons plus reviews that day: `0 -> level 0`, `1 -> 1`, `2 -> 2`, `3-4 -> 3`, `5+ -> 4`. Rest-day bridges render as a distinct dim marker. Provide `HeatmapModel(days: list[Day])` with date, count, intensity, is_rest.

## Per-lesson status

`new` -> `in_progress` (opened or ran) -> `completed` (passing submit or manual done). Also track `attempts`, `hints_used`, `revealed`.

## Achievements (later; extension point)

Pure rules over events returning unlock events. Not in v1.

## Implementation notes (M3.2)

Pure functions in `packages/core/src/domain/` (`progression.ts`, `days.ts`, `streak.ts`, `progress-projection.ts`); `projectProgress(events, {dayOf, now})` does one pass over the log and returns XP, level, floor and next threshold, streak (current and longest) and per-lesson status. Decisions the sections above leave open:

- **Time zone.** `core` has no clock or zone. The UI edge supplies a UTC-offset function per instant; `makeDayOf(offset, rolloverHour)` turns it into the day function (the offset is asked per instant, so DST needs no special case). Days are `YYYY-MM-DD` strings compared as whole-day numbers, never by subtracting instants.
- **Penalty at the floor.** A hint's penalty is `min(cost, xp - levelFloor, dailyCap - spentToday)`, never negative: it is reduced to what fits, so a level can never be lost. The daily cap counts per learner day.
- **Awards.** `computeAward` is the rule above (first two failed submits free, 10% each after, floor 50%, +20% of base with no hints and no reveal, 0 if revealed). The result is recorded in `LessonCompleted.awardXp`; the projection only sums recorded awards, first completion per lesson only.
- **Lesson status.** `attempts` counts submits; `failedSubmits` counts failed ones (the input to `computeAward`). Any event on a lesson makes it `in_progress` until it is completed.
- **Streak.** Active days come from the first completion of each lesson (`ReviewCompleted` arrives with M12); a repeated `LessonCompleted` for a lesson that is already complete adds no XP and no activity. Rest days are described below.
- **Level-up.** The derived `LevelUp` view event is not emitted by the projection; M3.4 compares the snapshot before and after a submit.
- **Timeouts and crashes.** A submit whose run timed out or crashed is not a pass, so it counts as a failed submit (it can reduce the award). If that proves unfair, the change is one line in `Progress.recordRun`.
- **Heatmap (M4.1).** `domain/heatmap.ts` lays the last N weeks out from `ProgressSnapshot.activity` (completions per learner day): one column per week, seven rows starting on Monday (Sunday where the locale says so), days after today left empty, intensity from the table above. Home shows as many weeks as fit the window (8 to 52, default 26 before it is measured). Each cell has its count in a tooltip and the grid has a text summary. Rest-day markers (`isRest`) come from `StreakSummary.restDays`.
- **Stats (M4.2).** `app/stats.ts` computes the Stats page from the loaded courses and the snapshot. Per-lesson counters mean: `failedSubmits` = failed submits before the first pass (it stops counting at completion), `xpAwarded` = the first award (hint penalties are not attributed to a lesson), so a course's XP is the sum of its lessons' awards. A lesson's *struggle* is failed submits + hints + 2 if the solution was revealed; the hardest lessons are those with the highest struggle (ties: more failed submits, then more hints, then course and lesson order), at most 5, and only lessons with a struggle above 0. Totals count the whole history, including lessons of courses no longer in the library; "in the library" counts only lessons that load.
- **Rest days (M4.3).** A day missed between two active days is bridged by a freeze while fewer than 2 rest days fall in the 30 days before it (rolling, counted back from the bridged day); two or more missed days in a row always break the streak. A bridged day keeps the streak but does not add to its count and is not activity. While today is still open, yesterday counts as a pending rest day if a freeze would cover it (so the streak is not shown as lost before the day is over); it is confirmed once today has activity and the streak breaks once a second day passes. Greedy and chronological, so the result is the same however it is computed. `StreakSummary` carries `restDays` and `freezesLeft`.
- **Bad events.** Events dated after `now` and events whose time cannot be read are skipped and counted in `ignored`, so the caller can log them.

## Required tests

- Property: XP is monotonic when no penalties exist; level is non-decreasing over event order with penalties (floor rule).
- Golden: a fixture event log produces expected XP/level/streak/heatmap.
- Edge: streak across rollover hour, across DST change, with freezes, with future-dated events (ignored and logged).
