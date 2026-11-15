# Hints

Hints are available but cost XP, so the learner tries first. The cost must sting a little and never be demoralizing.

## Tiers

| Tier | Name | Content | Cost (default) |
|---|---|---|---|
| 1 | Nudge | A question or observation pointing at where to look. No code. | 5 XP |
| 2 | Pointer | Names the concept or function to use and why. At most 3 lines of code, never the answer. | 15 XP |
| 3 | Near-solution | Outlines the approach step by step, with partial code. Still not the full solution. | 40 XP |
| - | Reveal | Shows the reference solution. | forfeits the lesson's XP award (completion still counts for streak and progress) |

Tier order is enforced: tier N+1 unlocks after tier N has been taken for that lesson. Cost is shown before confirmation (`h` opens the hint modal with the price and a confirm key). `project` lessons disable hints.

## Cost rules

- Penalty is applied as XP deduction at the time of the hint (event `HintRequested` carries the price).
- **Level floor**: penalty never lowers XP below the current level's threshold.
- **Daily cap**: total hint penalties per active day capped at 100 XP.
- A lesson completed with zero hints earns the no-hint bonus (see progression).
- Pet reacts gently to hints (never punishing).

## Sources of hint text

1. **Authored hints** in `lesson.toml` for the requested tier (preferred, free to generate, deterministic).
2. **AI hint** via the `AIProvider` port when no authored hint exists for the tier or the learner asks a specific question ("explain this error"). Disabled when no provider is configured; the UI then says so plainly.

## AI hint context (allowlist)

Lesson README, learner's current files, the last test report (visible tests only, hidden tests are named but their code is never included), the requested tier, and previously delivered hints. **Never include the solution or hidden test code.**

System prompt requirements (in `src/questify/app/hints/prompts/`): act as a tutor, follow the tier definition, never write the full solution, never produce more than the tier allows, ask a guiding question when the tier is 1.

## Leak guard

After generation, before display:
1. For tiers 1-2: reject fenced code blocks longer than 3 lines.
2. For all tiers: normalize hint code and the reference solution (strip comments, whitespace, rename identifiers to placeholders), build token 5-gram shingles, and reject if Jaccard similarity with the solution exceeds 0.35 or any shared run exceeds 12 tokens. Tier 3 uses a higher limit (0.5) but still rejects a full match.
3. On rejection regenerate once with a stricter instruction; on a second rejection show an authored hint if one exists, else a generic nudge, and do not charge for the failed attempt.

Tuning values live in config with the defaults above; tests cover each rejection path with fixtures.

## Data recorded

`HintRequested(course, lesson, tier, cost_xp)`, `HintDelivered(tier, source=authored|ai|fallback, provider, leak_rejected: bool, question?: string)`. Hint text itself is stored with the event so the learner can re-read it for free later in the same lesson.

## Custom tutor questions

Learners can type free-form questions to the AI tutor directly in the Inspector panel ("explain this error", "why did test X fail?").
- Evaluated against the allowlisted context (lesson README, learner's workspace files, visible test failure report). Reference solution and hidden tests are strictly excluded.
- Costs 5 XP (Tier 1 rate), guarded by level floor and the 100 XP daily cap.
- Protected by leak guard (at most 3 lines of code, token shingles check against reference solution, retry on leak, free safe guidance on persistent leak).
- Recorded in progress events as `HintDelivered(tier=1, source="ai", question=..., text=...)` and projected chronologically in the Inspector panel's Tutor Conversation list.
- Disabled on `project` lessons and when no AI provider is configured.
