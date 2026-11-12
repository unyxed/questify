#!/usr/bin/env python3
"""video_prep.py - mechanical helpers for turning a long video into chaptered quests.

Standalone, stdlib only (Python 3.11+). Needs ffmpeg and ffprobe on PATH.
Any agent (or human) can run it; agents only read and write the files it produces.

Commands
  probe              video metadata and embedded chapters           -> JSON
  candidates         silence + scene-change boundary candidates     -> JSON
  transcript-import  .srt/.vtt captions -> transcript.jsonl
  transcribe         local transcription via faster-whisper (optional dependency)
  validate-chapters  check chapters.toml against the rules in docs/spec/video-chaptering.md
  snap               move chapter boundaries to nearby silences / sentence ends
  export             write chapters as ffmetadata and OGM-style chapter files

Exit codes: 0 ok, 1 validation errors, 2 usage or missing dependency.
This tool never downloads videos. Give it a file you are entitled to use.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path

FORMAT_VERSION = 1


# ---------------------------------------------------------------- helpers
def need(binary: str) -> str:
    path = shutil.which(binary)
    if not path:
        print(f"error: '{binary}' not found on PATH. Install ffmpeg (includes ffprobe).", file=sys.stderr)
        raise SystemExit(2)
    return path


def run(cmd: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def fmt_ts(seconds: float) -> str:
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def write_json(obj: object, out: str | None) -> None:
    text = json.dumps(obj, indent=2, ensure_ascii=False)
    if out:
        Path(out).write_text(text + "\n", encoding="utf-8")
        print(f"wrote {out}")
    else:
        print(text)


# ---------------------------------------------------------------- probe
def cmd_probe(args: argparse.Namespace) -> int:
    ffprobe = need("ffprobe")
    p = run([ffprobe, "-v", "error", "-print_format", "json", "-show_format", "-show_streams", "-show_chapters", args.video])
    if p.returncode != 0:
        print(p.stderr.strip(), file=sys.stderr)
        return 2
    raw = json.loads(p.stdout)
    fmt = raw.get("format", {})
    streams = raw.get("streams", [])
    out = {
        "video": args.video,
        "duration": float(fmt.get("duration", 0.0)),
        "has_audio": any(s.get("codec_type") == "audio" for s in streams),
        "has_video": any(s.get("codec_type") == "video" for s in streams),
        "streams": [
            {k: s.get(k) for k in ("index", "codec_type", "codec_name", "width", "height", "avg_frame_rate", "sample_rate")}
            for s in streams
        ],
        "embedded_chapters": [
            {"start": float(c["start_time"]), "end": float(c["end_time"]), "title": c.get("tags", {}).get("title", "")}
            for c in raw.get("chapters", [])
        ],
    }
    write_json(out, args.out)
    return 0


# ---------------------------------------------------------------- candidates
SIL_START = re.compile(r"silence_start:\s*(-?[0-9.]+)")
SIL_END = re.compile(r"silence_end:\s*(-?[0-9.]+)")
PTS_TIME = re.compile(r"pts_time:\s*([0-9.]+)")


def detect_silences(video: str, noise_db: float, min_dur: float) -> list[dict[str, float]]:
    ffmpeg = need("ffmpeg")
    p = run([ffmpeg, "-hide_banner", "-nostats", "-i", video, "-vn", "-af", f"silencedetect=noise={noise_db}dB:d={min_dur}", "-f", "null", "-"])
    silences: list[dict[str, float]] = []
    start: float | None = None
    for line in p.stderr.splitlines():
        m = SIL_START.search(line)
        if m:
            start = max(0.0, float(m.group(1)))
            continue
        m = SIL_END.search(line)
        if m and start is not None:
            silences.append({"start": round(start, 3), "end": round(float(m.group(1)), 3)})
            start = None
    return silences


def detect_scenes(video: str, threshold: float, sample_fps: float) -> list[float]:
    ffmpeg = need("ffmpeg")
    vf = f"fps={sample_fps},scale=320:-2,select='gt(scene,{threshold})',showinfo"
    p = run([ffmpeg, "-hide_banner", "-nostats", "-i", video, "-an", "-vf", vf, "-f", "null", "-"])
    times = [round(float(m.group(1)), 3) for line in p.stderr.splitlines() if "showinfo" in line for m in [PTS_TIME.search(line)] if m]
    return sorted(set(times))


def cmd_candidates(args: argparse.Namespace) -> int:
    ffprobe = need("ffprobe")
    d = run([ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", args.video])
    if d.returncode != 0:
        print(d.stderr.strip(), file=sys.stderr)
        return 2
    duration = float(d.stdout.strip())
    out = {
        "video": args.video,
        "duration": duration,
        "silences": detect_silences(args.video, args.silence_db, args.silence_min),
        "scenes": [] if args.no_scene else detect_scenes(args.video, args.scene, args.scene_fps),
        "params": {"silence_db": args.silence_db, "silence_min": args.silence_min, "scene": args.scene, "scene_fps": args.scene_fps},
    }
    write_json(out, args.out)
    return 0


# ---------------------------------------------------------------- transcripts
TS = re.compile(r"(?:(\d+):)?(\d+):(\d+)[.,](\d+)")


def parse_ts(s: str) -> float:
    m = TS.fullmatch(s.strip())
    if not m:
        raise ValueError(f"bad timestamp: {s!r}")
    h, mi, se, frac = m.groups()
    return int(h or 0) * 3600 + int(mi) * 60 + int(se) + int(frac.ljust(3, "0")[:3]) / 1000


def parse_captions(text: str) -> list[dict[str, object]]:
    segments: list[dict[str, object]] = []
    blocks = re.split(r"\n\s*\n", text.replace("\r\n", "\n").strip())
    for block in blocks:
        lines = [ln for ln in block.split("\n") if ln.strip()]
        for i, ln in enumerate(lines):
            if "-->" in ln:
                a, b = ln.split("-->")[:2]
                try:
                    start, end = parse_ts(a), parse_ts(b.split()[0])
                except ValueError:
                    break
                body = " ".join(re.sub(r"<[^>]+>", "", x).strip() for x in lines[i + 1 :]).strip()
                if body:
                    segments.append({"start": round(start, 3), "end": round(end, 3), "text": body})
                break
    return segments


def cmd_transcript_import(args: argparse.Namespace) -> int:
    segs = parse_captions(Path(args.captions).read_text(encoding="utf-8", errors="replace"))
    if not segs:
        print("error: no caption segments found", file=sys.stderr)
        return 2
    Path(args.out).write_text("\n".join(json.dumps(s, ensure_ascii=False) for s in segs) + "\n", encoding="utf-8")
    print(f"wrote {args.out} ({len(segs)} segments)")
    return 0


def cmd_transcribe(args: argparse.Namespace) -> int:
    try:
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]
    except ImportError:
        print("error: transcription needs faster-whisper: pip install faster-whisper\n"
              "or supply captions and use 'transcript-import'.", file=sys.stderr)
        return 2
    model = WhisperModel(args.model, device="auto", compute_type="auto")
    segments, _info = model.transcribe(args.video, vad_filter=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        n = 0
        for s in segments:
            fh.write(json.dumps({"start": round(s.start, 3), "end": round(s.end, 3), "text": s.text.strip()}, ensure_ascii=False) + "\n")
            n += 1
    print(f"wrote {args.out} ({n} segments)")
    return 0


def load_transcript(path: str | None) -> list[dict[str, object]]:
    if not path:
        return []
    return [json.loads(ln) for ln in Path(path).read_text(encoding="utf-8").splitlines() if ln.strip()]


# ---------------------------------------------------------------- chapters io
def load_chapters(path: str) -> dict:
    with open(path, "rb") as fh:
        return tomllib.load(fh)


def q(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def dump_chapters(doc: dict) -> str:
    lines = [f"format_version = {doc.get('format_version', FORMAT_VERSION)}", f"video = {q(str(doc.get('video', '')))}", f"duration = {float(doc.get('duration', 0)):.3f}", ""]
    for c in doc.get("chapters", []):
        lines.append("[[chapters]]")
        lines.append(f"id = {q(c['id'])}")
        lines.append(f"title = {q(c['title'])}")
        lines.append(f"start = {float(c['start']):.3f}")
        lines.append(f"end = {float(c['end']):.3f}")
        for key in ("concept", "summary", "quest"):
            if key in c:
                lines.append(f"{key} = {q(str(c[key]))}")
        if "key_terms" in c:
            lines.append("key_terms = [" + ", ".join(q(str(t)) for t in c["key_terms"]) + "]")
        for key in ("difficulty", "estimated_practice_minutes"):
            if key in c:
                lines.append(f"{key} = {int(c[key])}")
        lines.append("")
    return "\n".join(lines)


# ---------------------------------------------------------------- validation
class Issues:
    def __init__(self) -> None:
        self.items: list[dict[str, str]] = []

    def add(self, level: str, code: str, msg: str, chapter: str = "") -> None:
        self.items.append({"level": level, "code": code, "chapter": chapter, "message": msg})

    @property
    def errors(self) -> int:
        return sum(1 for i in self.items if i["level"] == "error")


def boundary_points(candidates: dict | None, transcript: list[dict]) -> list[tuple[float, str]]:
    pts: list[tuple[float, str]] = []
    if candidates:
        pts += [(round((s["start"] + s["end"]) / 2, 3), "silence") for s in candidates.get("silences", [])]
        pts += [(t, "scene") for t in candidates.get("scenes", [])]
    pts += [(float(seg["end"]), "sentence") for seg in transcript]  # type: ignore[arg-type]
    return sorted(pts)


def nearest(pts: list[tuple[float, str]], t: float, tol: float) -> tuple[float, str] | None:
    best: tuple[float, str] | None = None
    best_score = 1e9
    for p, kind in pts:
        d = abs(p - t)
        if d > tol:
            continue
        score = d - (0.3 if kind == "silence" else 0.0)
        if score < best_score:
            best, best_score = (p, kind), score
    return best


def validate(doc: dict, candidates: dict | None, transcript: list[dict], opts: argparse.Namespace) -> Issues:
    iss = Issues()
    if doc.get("format_version") != FORMAT_VERSION:
        iss.add("error", "V001", f"format_version must be {FORMAT_VERSION}")
    chapters = doc.get("chapters", [])
    if not chapters:
        iss.add("error", "V002", "no [[chapters]] defined")
        return iss
    duration = float(doc.get("duration") or (candidates or {}).get("duration") or 0)
    if duration <= 0:
        iss.add("error", "V003", "duration missing; set it or pass --candidates")
    ids, titles = set(), set()
    required = ("id", "title", "start", "end", "concept", "summary", "key_terms", "difficulty", "quest")
    for c in chapters:
        cid = str(c.get("id", "?"))
        for key in required:
            if key not in c or c[key] in ("", [], None):
                iss.add("error", "V004", f"missing or empty field '{key}'", cid)
        if cid in ids:
            iss.add("error", "V005", "duplicate id", cid)
        ids.add(cid)
        t = str(c.get("title", "")).strip().lower()
        if t and t in titles:
            iss.add("error", "V006", "duplicate title", cid)
        titles.add(t)
        if "start" in c and "end" in c:
            s, e = float(c["start"]), float(c["end"])
            if e <= s:
                iss.add("error", "V007", f"end ({e}) must be after start ({s})", cid)
            length = e - s
            if length < opts.min_len:
                iss.add("error", "V008", f"too short: {length:.0f}s (min {opts.min_len:.0f}s)", cid)
            elif length > opts.max_len:
                iss.add("error", "V009", f"too long: {length:.0f}s (max {opts.max_len:.0f}s)", cid)
            elif not (opts.target_min <= length <= opts.target_max):
                iss.add("warn", "V010", f"outside target {opts.target_min:.0f}-{opts.target_max:.0f}s: {length:.0f}s", cid)
        d = c.get("difficulty")
        if d is not None and (not isinstance(d, int) or not 1 <= d <= 5):
            iss.add("error", "V011", "difficulty must be an integer 1..5", cid)
    ordered = sorted((c for c in chapters if "start" in c and "end" in c), key=lambda c: float(c["start"]))
    if [c["id"] for c in ordered] != [c.get("id") for c in chapters if "start" in c and "end" in c]:
        iss.add("warn", "V012", "chapters are not listed in time order")
    tol = opts.tolerance
    if ordered:
        if float(ordered[0]["start"]) > tol:
            iss.add("error", "V013", f"first chapter starts at {ordered[0]['start']}s; must start at 0", str(ordered[0]["id"]))
        if duration and abs(float(ordered[-1]["end"]) - duration) > max(tol, 2.0):
            iss.add("error", "V014", f"last chapter ends at {ordered[-1]['end']}s but video is {duration:.1f}s", str(ordered[-1]["id"]))
    for a, b in zip(ordered, ordered[1:]):
        gap = float(b["start"]) - float(a["end"])
        if gap > tol:
            iss.add("error", "V015", f"gap of {gap:.1f}s before this chapter", str(b["id"]))
        elif gap < -tol:
            iss.add("error", "V016", f"overlaps previous chapter by {-gap:.1f}s", str(b["id"]))
    pts = boundary_points(candidates, transcript)
    if pts:
        for c in ordered[1:]:
            s = float(c["start"])
            if not nearest(pts, s, opts.tolerance):
                iss.add("warn", "V017", f"start {fmt_ts(s)} is not near a silence, scene change, or sentence end (run 'snap')", str(c["id"]))
    if transcript:
        for c in ordered:
            s, e = float(c["start"]), float(c["end"])
            text = " ".join(str(seg["text"]) for seg in transcript if float(seg["end"]) > s and float(seg["start"]) < e).lower()
            terms = [str(t).lower() for t in c.get("key_terms", [])]
            if terms:
                found = sum(1 for t in terms if t in text)
                if found / len(terms) < 0.5:
                    iss.add("error", "V018", f"only {found}/{len(terms)} key_terms occur in this chapter's transcript; likely wrong timestamps or invented terms", str(c["id"]))
    else:
        iss.add("warn", "V019", "no transcript given; key_terms were not verified")
    return iss


def cmd_validate(args: argparse.Namespace) -> int:
    doc = load_chapters(args.chapters)
    cands = json.loads(Path(args.candidates).read_text(encoding="utf-8")) if args.candidates else None
    iss = validate(doc, cands, load_transcript(args.transcript), args)
    if args.json:
        print(json.dumps({"ok": iss.errors == 0, "issues": iss.items}, indent=2, ensure_ascii=False))
    else:
        for i in iss.items:
            where = f" [{i['chapter']}]" if i["chapter"] else ""
            print(f"{i['level'].upper():5} {i['code']}{where} {i['message']}")
        print(f"\n{len(doc.get('chapters', []))} chapters, {iss.errors} errors, {sum(1 for i in iss.items if i['level'] == 'warn')} warnings")
    return 1 if iss.errors else 0


# ---------------------------------------------------------------- snap
def cmd_snap(args: argparse.Namespace) -> int:
    doc = load_chapters(args.chapters)
    cands = json.loads(Path(args.candidates).read_text(encoding="utf-8")) if args.candidates else None
    pts = boundary_points(cands, load_transcript(args.transcript))
    duration = float(doc.get("duration") or (cands or {}).get("duration") or 0)
    chapters = sorted(doc.get("chapters", []), key=lambda c: float(c["start"]))
    moved = 0
    for prev, cur in zip(chapters, chapters[1:]):
        want = float(cur["start"])
        hit = nearest(pts, want, args.tolerance)
        b = hit[0] if hit else want
        if abs(b - want) > 1e-6 or abs(float(prev["end"]) - b) > 1e-6:
            moved += 1
        prev["end"], cur["start"] = b, b
    if chapters:
        chapters[0]["start"] = 0.0
        if duration:
            chapters[-1]["end"] = duration
    doc["chapters"] = chapters
    Path(args.out).write_text(dump_chapters(doc), encoding="utf-8")
    print(f"wrote {args.out} ({moved} boundaries adjusted)")
    return 0


# ---------------------------------------------------------------- export
def cmd_export(args: argparse.Namespace) -> int:
    doc = load_chapters(args.chapters)
    chapters = sorted(doc.get("chapters", []), key=lambda c: float(c["start"]))
    base = Path(args.outdir)
    base.mkdir(parents=True, exist_ok=True)
    meta = [";FFMETADATA1"]
    ogm = []
    for i, c in enumerate(chapters, 1):
        title = str(c["title"]).replace("\\", "\\\\").replace("=", "\\=").replace(";", "\\;").replace("#", "\\#").replace("\n", " ")
        meta += ["[CHAPTER]", "TIMEBASE=1/1000", f"START={int(round(float(c['start']) * 1000))}", f"END={int(round(float(c['end']) * 1000))}", f"title={title}"]
        ogm += [f"CHAPTER{i:02d}={fmt_ts(float(c['start']))}", f"CHAPTER{i:02d}NAME={c['title']}"]
    (base / "chapters.ffmeta").write_text("\n".join(meta) + "\n", encoding="utf-8")
    (base / "chapters.ogm.txt").write_text("\n".join(ogm) + "\n", encoding="utf-8")
    print(f"wrote {base / 'chapters.ffmeta'} and {base / 'chapters.ogm.txt'}")
    return 0


# ---------------------------------------------------------------- main
def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="video_prep", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("probe"); p.add_argument("video"); p.add_argument("--out"); p.set_defaults(fn=cmd_probe)

    p = sub.add_parser("candidates"); p.add_argument("video"); p.add_argument("--out")
    p.add_argument("--silence-db", type=float, default=-35.0); p.add_argument("--silence-min", type=float, default=0.6)
    p.add_argument("--scene", type=float, default=0.35); p.add_argument("--scene-fps", type=float, default=2.0)
    p.add_argument("--no-scene", action="store_true"); p.set_defaults(fn=cmd_candidates)

    p = sub.add_parser("transcript-import"); p.add_argument("captions"); p.add_argument("--out", required=True); p.set_defaults(fn=cmd_transcript_import)

    p = sub.add_parser("transcribe"); p.add_argument("video"); p.add_argument("--out", required=True)
    p.add_argument("--model", default="small"); p.set_defaults(fn=cmd_transcribe)

    def common(p: argparse.ArgumentParser) -> None:
        p.add_argument("chapters"); p.add_argument("--candidates"); p.add_argument("--transcript")
        p.add_argument("--tolerance", type=float, default=1.5)

    p = sub.add_parser("validate-chapters"); common(p)
    p.add_argument("--min-len", type=float, default=120.0); p.add_argument("--max-len", type=float, default=720.0)
    p.add_argument("--target-min", type=float, default=240.0); p.add_argument("--target-max", type=float, default=480.0)
    p.add_argument("--json", action="store_true"); p.set_defaults(fn=cmd_validate)

    p = sub.add_parser("snap"); common(p); p.add_argument("--out", required=True); p.set_defaults(fn=cmd_snap)

    p = sub.add_parser("export"); p.add_argument("chapters"); p.add_argument("--outdir", default="."); p.set_defaults(fn=cmd_export)
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return int(args.fn(args))


if __name__ == "__main__":
    raise SystemExit(main())
