import { describe, expect, it } from "vitest";
import { DEFAULT_BLOB_SPRITE, frameToRgba, getAnimationFrame, parseHexColor } from "./pet";

describe("pet domain", () => {
  it("DEFAULT_BLOB_SPRITE defines all 10 documented states", () => {
    const states = [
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

    for (const state of states) {
      expect(DEFAULT_BLOB_SPRITE.animations[state]).toBeDefined();
      expect(DEFAULT_BLOB_SPRITE.animations[state]?.frames.length).toBeGreaterThan(0);
    }
  });

  it("calculates animation frame index mathematically according to elapsed time and fps", () => {
    // idle has 2 frames at 2 fps -> 0.5s per frame
    const frameAt0 = getAnimationFrame(DEFAULT_BLOB_SPRITE, "idle", 0);
    expect(frameAt0.index).toBe(0);
    expect(frameAt0.frameId).toBe("idle_0");

    const frameAt500 = getAnimationFrame(DEFAULT_BLOB_SPRITE, "idle", 500);
    expect(frameAt500.index).toBe(1);
    expect(frameAt500.frameId).toBe("idle_1");

    const frameAt1000 = getAnimationFrame(DEFAULT_BLOB_SPRITE, "idle", 1000);
    expect(frameAt1000.index).toBe(0);
    expect(frameAt1000.frameId).toBe("idle_0");
  });

  it("locks to frame 0 under reduceMotion regardless of elapsed time", () => {
    const frameAt500 = getAnimationFrame(DEFAULT_BLOB_SPRITE, "idle", 500, true);
    expect(frameAt500.index).toBe(0);
    expect(frameAt500.frameId).toBe("idle_0");

    const frameAt9999 = getAnimationFrame(DEFAULT_BLOB_SPRITE, "celebrate", 9999, true);
    expect(frameAt9999.index).toBe(0);
    expect(frameAt9999.frameId).toBe("celebrate_0");
  });

  it("converts hex colors to RGBA accurately", () => {
    expect(parseHexColor("#000000")).toEqual([0, 0, 0, 255]);
    expect(parseHexColor("#ffffff")).toEqual([255, 255, 255, 255]);
    expect(parseHexColor("#ff0000")).toEqual([255, 0, 0, 255]);
    expect(parseHexColor("#00ff0080")).toEqual([0, 255, 0, 128]);
    expect(parseHexColor("#fff")).toEqual([255, 255, 255, 255]);
  });

  it("rasterizes a frame into an RGBA byte buffer with transparency", () => {
    const frame = DEFAULT_BLOB_SPRITE.frames.idle_0;
    expect(frame).toBeDefined();
    if (!frame) return;

    const [width, height] = DEFAULT_BLOB_SPRITE.size;
    const rgba = frameToRgba(frame, DEFAULT_BLOB_SPRITE.palette, width, height);
    expect(rgba.length).toBe(width * height * 4);

    // First pixel is '.', so it should be completely transparent RGBA (0, 0, 0, 0)
    expect(rgba[0]).toBe(0);
    expect(rgba[1]).toBe(0);
    expect(rgba[2]).toBe(0);
    expect(rgba[3]).toBe(0);

    // Pixel at row 7, col 13 is 'd' (#230a38 -> 35, 10, 56, 255)
    const offset = (7 * width + 13) * 4;
    expect(rgba[offset]).toBe(35);
    expect(rgba[offset + 1]).toBe(10);
    expect(rgba[offset + 2]).toBe(56);
    expect(rgba[offset + 3]).toBe(255);
  });
});
