# Task: chapter a long video into quests

You turn one long video into chapters. Each chapter becomes a "quest": watch a short segment, then do a code practice. Your output must be precise enough that a validator can check it. Format: `docs/spec/video-chaptering.md`.

## Inputs (all in the working folder)

- `transcript.jsonl` - one JSON object per line: `{"start": seconds, "end": seconds, "text": "..."}`
- `candidates.json` - boundary candidates from `tools/video_prep.py candidates`: `silences` (start/end), `scenes` (timestamps), `duration`
- `probe.json` - metadata and any embedded chapters (use them as hints, not as truth)
- Optional: the learner's goal and prior knowledge, if provided

## Output

`chapters.toml` with `format_version = 1`, `video`, `duration`, and one `[[chapters]]` table per chapter:
`id` (`ch01`...), `title`, `start`, `end` (seconds, 3 decimals), `concept`, `summary`, `key_terms`, `difficulty` (1-5), `estimated_practice_minutes`, `quest`.

## Procedure

1. **Read everything first.** Read the whole transcript. For transcripts longer than your context, work in windows of about 15 minutes with 1 minute of overlap: draft chapters per window, then reconcile the seams so no chapter is cut in half and none is duplicated.
2. **Find the teaching structure.** Identify where the speaker moves to a new concept, a new example, or a new demonstration. A chapter is a contiguous run that teaches exactly **one concept** a learner can practice.
3. **Size.** Target 4-8 minutes per chapter. Hard limits: 2-12 minutes. Merge intros, outros, recaps, sponsor segments, and housekeeping into the neighboring chapter instead of making them quests. Split a chapter that teaches two separable concepts.
4. **Place boundaries naturally.** Put each boundary at a pause between sentences, ideally inside a `silence` from `candidates.json` or at a `scenes` change, never mid-sentence. Boundaries touch: chapter N `end` equals chapter N+1 `start`. First chapter starts at 0; last ends at `duration`.
5. **Write each field.**
   - `title`: at most 8 words, names what the learner will understand or do. No clickbait, no numbering.
   - `concept`: one sentence, the single idea.
   - `summary`: 1-2 sentences in your own words (never copy the transcript).
   - `key_terms`: 3-6 terms or short phrases that **literally appear** in this chapter's transcript text. The validator checks this.
   - `difficulty` (1-5), using the rubric below.
   - `estimated_practice_minutes`: realistic time for the *practice*, not the video (5-45).
   - `quest`: one line describing a code practice that tests the concept (implement, fix a bug, complete code, predict output, extend, write a test). It must be doable without the video's visuals if possible.
6. **Run the tools and fix what they say.**
   ```
   python tools/video_prep.py snap chapters.toml --candidates candidates.json --transcript transcript.jsonl --out chapters.toml
   python tools/video_prep.py validate-chapters chapters.toml --candidates candidates.json --transcript transcript.jsonl
   ```
   Repeat until there are **zero errors**. Treat warnings seriously; remove them or justify them in `open_questions`.
7. **Report.** Write `chapters.notes.md`: chapter count, any chapter where the speaker relies on on-screen content missing from the transcript (flag `visual dependency`), assumptions, and `open_questions`.

## Difficulty rubric

1 = restates basics, one step. 2 = one new idea, straightforward application. 3 = new idea plus combining with earlier ones, some edge cases. 4 = multi-step reasoning, subtle pitfalls, or unfamiliar tooling. 5 = integrates several concepts, design choices, or performance reasoning.

## Rules

- Do not invent content. If the transcript is thin or garbled in a stretch, say so in `open_questions` and chapter it conservatively.
- Do not rely on the video title or your prior knowledge of the topic to decide boundaries; use the transcript.
- No filler chapters. Every chapter must support a meaningful practice.
- Keep titles unique. Keep ids sequential.
- Do not copy more than a short phrase from the transcript into any field.
