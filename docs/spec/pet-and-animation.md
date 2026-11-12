# Pet and animation

A small pixel companion that reacts to what happens. It must be cheap, smooth, and optional.

## Sprite format (`assets/sprites/<name>.toml`)

```toml
format_version = 1
name = "blob"
size = [8, 8]                    # pixels; width x height; height must be even

[palette]
o = "#e08a6b"
e = "#2b1a14"
p = "#f4a6a0"
m = "#2b1a14"

[frames.idle_0]
rows = [
  ".o....o.",
  ".oo..oo.",
  "oooooooo",
  "oeooooeo",
  "opommopo",
  "oooooooo",
  ".oooooo.",
  ".o.oo.o.",
]
# ... more frames

[animations.idle]
frames = ["idle_0", "idle_1"]
fps = 2
loop = true
```

`.` is transparent. Frames must match `size`. Animations are named per state (below). Skins are asset packs: a folder with the same files.

## Rendering

- Drawn on the pet canvas (PixiJS) with nearest-neighbour scaling, so pixel art stays crisp at any integer scale (default 4x in the dock, larger on Home).
- Palette colors come from the sprite file; the pet may tint with the user's accent for accessories only.
- Frames are packed into one texture atlas per skin at load; rendering only updates when the frame index changes.
- Fallback when WebGL is unavailable: Canvas 2D drawing of the same atlas.

## States and triggers

| State | Trigger | Notes |
|---|---|---|
| `idle` | default | slow loop |
| `focus` | lesson screen open and recent keystroke/save | subtle |
| `thinking` | tests or AI running | loop |
| `happy` | passing run | short, returns to idle |
| `celebrate` | passing submit | brief, with sparkles |
| `levelup` | level increase | longer, with banner |
| `oops` | failing run | short, neutral, encouraging |
| `hint` | hint taken | calm; never shaming |
| `sleepy` | late-night local time or 5+ minutes idle | very slow |
| `proud` | streak milestones (7, 30, 100 days) | brief |

Reactions are driven by app events (a small mapping table in `core`, `pet/reactions.ts`), not by the pet reading the store.

## Speech bubble

One short line (max ~28 chars) from a per-state message pool, chosen with an injectable RNG so tests are deterministic. Auto-hides after a few seconds. Never negative or guilt-based text.

## Animation clock

- Uses the shared canvas scheduler from `motion.md`; each animation derives its frame index from monotonic time and its own `fps` (default 2-6 fps for idle loops).
- Pause when the window is hidden or the app is idle beyond a threshold (switch to `sleepy`, then a static frame).
- `reduce_motion` shows only the first frame of each state and disables particles.
- Budget: negligible CPU while idle.

## Particles (optional, short)

Level-up and celebrate emit a few sparkle sprites rising for under a second, confined to the pet canvas plus a small margin. Particle logic is pure and seeded for tests.

## Tests

Unit tests for frame index math, reaction mapping, pause/resume, and seeded particles. Visual test of each state's first frame.

## Relation to the motion engine

Pet animation and reactions run on the shared scheduler (see `motion.md`), honor reduce-motion, and degrade with the adaptive monitor. Do not add pet-specific timers.
