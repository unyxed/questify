# Event log

The append-only history all progress is computed from (ADR 0004, `spec/progression.md`).

## Storage

- One SQLite file, `events.sqlite3`, in the OS local data dir (`architecture.md`, "Where things live on disk").
- Table `events(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, type TEXT, schema_version INTEGER, payload TEXT)`. `at` is a UTC ISO 8601 string from the injected `Clock`. `payload` is JSON.
- Append-only is enforced by the database: triggers abort every UPDATE and DELETE. Ids only grow and are never reused.
- WAL mode, default `synchronous=FULL`: an acknowledged event survives a crash.
- The file format version is `PRAGMA user_version` (now 1). Each version is one numbered migration, applied in a transaction on open. A file with a higher version than the app knows is refused with "written by a newer questify", never opened or altered.
- Limits: type 1-64 characters, time up to 40 characters, payload up to 64 kB.

## Envelope vs. meaning

The host stores envelopes and knows no event types. `core` (`formats/events.ts`) owns the meaning.
`schema_version` is the version of that event's payload shape (now 1 for all types).

## Event types (payload schema version 1)

`spec/progression.md` lists the planned events by name only; this table is the shape. Counts and XP are non-negative integers. All payloads use camelCase and carry `courseId` and `lessonId` unless noted.

| Type | Extra fields |
|---|---|
| `LessonOpened` | none |
| `TestRunFinished` | `kind` (`run` or `submit`), `outcome` (`passed`, `failed`, `error`), `failedCount` |
| `LessonCompleted` | `courseVersion`, `awardXp` (exact XP awarded, a non-negative integer; re-rating never rewrites history) |
| `HintRequested` | `tier` (1-3), `costXp` |
| `HintDelivered` | `tier` (1-3), `source` (`authored` or `ai`) |
| `SolutionRevealed` | none |

More types from `progression.md` (`ChapterWatched`, `WorkspaceReset`, `ReviewCompleted`, ...) are added by the milestone that first emits them.

## Event type names

The core learning events above keep their plain names. An event type that is not part of the core must contain a dot, `<domain>.<Type>` (for example `habit.Checked`), so a future module can never collide with a core type. Nothing uses this yet; the rule is recorded now so no later domain has to rename data (ADR 0015, principle: keep it formable).

## Compatibility rules

- Fields are added (optional), never reinterpreted. Unknown extra fields are ignored on read.
- Anything that is not an additive change bumps the event's `schema_version` and keeps a reader for the old shape.
- On load, an event that is not understood (unknown type, newer `schema_version`, payload that does not fit) is **skipped and counted in one warning, and stays in the file**. An older app must never crash on, or drop, data written by a newer one.
- Recording validates the payload first; an invalid event is a programming error (`InvalidEventError`) and nothing is stored.

## Performance

Budgets in `spec/performance.md` (append, open + read 100k events, parse and fold 100k events).
