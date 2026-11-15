import { z } from "zod";
import type { ParseResult } from "./parse";
import { parseTomlWith } from "./toml";

export const PET_STATES = [
  "idle",
  "focus",
  "thinking",
  "happy",
  "celebrate",
  "levelup",
  "oops",
  "hint",
  "sleepy",
  "proud",
] as const;

export type PetState = (typeof PET_STATES)[number];

const hexColor = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, {
    message: "must be a valid hex color (#rgb, #rgba, #rrggbb, #rrggbbaa)",
  });

const singleCharKey = z
  .string()
  .length(1, "palette key must be a single character")
  .refine((k) => k !== ".", { message: "'.' is reserved for transparency" });

const frameSchema = z.object({
  rows: z.array(z.string().min(1)).min(2),
});

const animationSchema = z.object({
  frames: z.array(z.string().min(1)).min(1),
  fps: z.number().positive(),
  loop: z.boolean().default(true),
});

export const SpriteSchema = z
  .object({
    format_version: z.literal(1),
    name: z.string().min(1),
    size: z.tuple([
      z.number().int().positive(),
      z
        .number()
        .int()
        .positive()
        .refine((h) => h % 2 === 0, {
          message: "sprite height must be an even integer",
        }),
    ]),
    palette: z.record(singleCharKey, hexColor),
    frames: z.record(z.string().min(1), frameSchema),
    animations: z.record(z.string().min(1), animationSchema),
  })
  .superRefine((data, ctx) => {
    const [width, height] = data.size;
    const paletteKeys = new Set(Object.keys(data.palette));

    // Validate frames
    for (const [frameId, frame] of Object.entries(data.frames)) {
      if (frame.rows.length !== height) {
        ctx.addIssue({
          code: "custom",
          message: `Frame '${frameId}' has ${String(frame.rows.length)} rows, expected ${String(height)}`,
          path: ["frames", frameId, "rows"],
        });
      }
      for (let r = 0; r < frame.rows.length; r++) {
        const row = frame.rows[r];
        if (row !== undefined) {
          if (row.length !== width) {
            ctx.addIssue({
              code: "custom",
              message: `Frame '${frameId}' row ${String(r)} has length ${String(row.length)}, expected width ${String(width)}`,
              path: ["frames", frameId, "rows", r],
            });
          }
          for (let c = 0; c < row.length; c++) {
            const ch = row[c];
            if (ch !== "." && ch !== undefined && !paletteKeys.has(ch)) {
              ctx.addIssue({
                code: "custom",
                message: `Frame '${frameId}' row ${String(r)} col ${String(c)} contains unknown character '${ch}' not in palette`,
                path: ["frames", frameId, "rows", r],
              });
            }
          }
        }
      }
    }

    // Validate animations
    const frameKeys = new Set(Object.keys(data.frames));
    for (const [animId, anim] of Object.entries(data.animations)) {
      for (let f = 0; f < anim.frames.length; f++) {
        const ref = anim.frames[f];
        if (ref !== undefined && !frameKeys.has(ref)) {
          ctx.addIssue({
            code: "custom",
            message: `Animation '${animId}' references non-existent frame '${ref}'`,
            path: ["animations", animId, "frames", f],
          });
        }
      }
    }
  });

export type Sprite = z.infer<typeof SpriteSchema>;
export type SpriteFrame = z.infer<typeof frameSchema>;
export type SpriteAnimation = z.infer<typeof animationSchema>;

export function parseSprite(text: string, what = "sprite"): ParseResult<Sprite> {
  return parseTomlWith(text, SpriteSchema, what);
}
