import { describe, expect, it } from "vitest";
import { DEFAULT_BLOB_SPRITE, DEFAULT_NYX_SPRITE } from "../domain/pet";
import { parseSprite, SpriteSchema, type Sprite } from "./sprite";

const VALID_BLOB_TOML = `
format_version = 1
name = "blob"
size = [8, 8]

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

[frames.idle_1]
rows = [
  ".o....o.",
  ".oo..oo.",
  "oooooooo",
  "oeooooeo",
  "opommopo",
  "oooooooo",
  ".oooooo.",
  ".oo..oo.",
]

[animations.idle]
frames = ["idle_0", "idle_1"]
fps = 2
loop = true
`;

describe("Sprite format", () => {
  it("DEFAULT_NYX_SPRITE is strictly valid against SpriteSchema", () => {
    const parsed = SpriteSchema.safeParse(DEFAULT_NYX_SPRITE);
    expect(parsed.success).toBe(true);
  });

  it("DEFAULT_BLOB_SPRITE is strictly valid against SpriteSchema", () => {
    const parsed = SpriteSchema.safeParse(DEFAULT_BLOB_SPRITE);
    expect(parsed.success).toBe(true);
  });

  it("parses valid sprite TOML matching spec", () => {
    const res = parseSprite(VALID_BLOB_TOML, "blob.toml");
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const sprite: Sprite = res.value;
    expect(sprite.format_version).toBe(1);
    expect(sprite.name).toBe("blob");
    expect(sprite.size).toEqual([8, 8]);
    expect(sprite.palette.o).toBe("#e08a6b");
    expect(sprite.frames.idle_0?.rows).toHaveLength(8);
    expect(sprite.animations.idle?.frames).toEqual(["idle_0", "idle_1"]);
    expect(sprite.animations.idle?.fps).toBe(2);
    expect(sprite.animations.idle?.loop).toBe(true);
  });

  it("rejects odd sprite height", () => {
    const oddHeight = VALID_BLOB_TOML.replace("size = [8, 8]", "size = [8, 7]");
    const res = parseSprite(oddHeight, "test.toml");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.message.includes("even integer"))).toBe(true);
    }
  });

  it("rejects frame with row length not matching width", () => {
    const badRow = VALID_BLOB_TOML.replace(".o....o.", ".o....o.extra");
    const res = parseSprite(badRow, "test.toml");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.message.includes("expected width 8"))).toBe(true);
    }
  });

  it("rejects frame with character not in palette", () => {
    const unknownChar = VALID_BLOB_TOML.replace(".o....o.", ".x....o.");
    const res = parseSprite(unknownChar, "test.toml");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.message.includes("unknown character 'x'"))).toBe(true);
    }
  });

  it("rejects animation referencing missing frame", () => {
    const missingFrame = VALID_BLOB_TOML.replace(
      'frames = ["idle_0", "idle_1"]',
      'frames = ["idle_0", "nonexistent"]',
    );
    const res = parseSprite(missingFrame, "test.toml");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.issues.some((i) => i.message.includes("non-existent frame 'nonexistent'"))).toBe(
        true,
      );
    }
  });
});
