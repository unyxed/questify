import { domain } from "@questify/core";

const frameCanvasCache = new Map<string, HTMLCanvasElement>();

/**
 * Creates or retrieves a 1x offscreen canvas for a specific sprite frame.
 */
export function getFrameCanvas(sprite: domain.Sprite, frameId: string): HTMLCanvasElement | null {
  const cacheKey = `${sprite.name}:${frameId}`;
  const cached = frameCanvasCache.get(cacheKey);
  if (cached) return cached;

  const frame = sprite.frames[frameId];
  if (!frame) return null;

  const [width, height] = sprite.size;
  const rgba = domain.frameToRgba(frame, sprite.palette, width, height);

  // In browser / DOM environments
  if (typeof document === "undefined") return null;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(width, height);
  imgData.data.set(rgba);
  ctx.putImageData(imgData, 0, 0);

  frameCanvasCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Draws a frame canvas onto a target 2D context using nearest-neighbor scaling.
 */
export function drawCrispFrame(
  targetCtx: CanvasRenderingContext2D,
  frameCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  scale: number,
): void {
  const intScale = Math.max(1, Math.round(scale));
  const targetWidth = width * intScale;
  const targetHeight = height * intScale;

  targetCtx.imageSmoothingEnabled = false;
  targetCtx.clearRect(0, 0, targetWidth, targetHeight);
  targetCtx.drawImage(frameCanvas, 0, 0, width, height, 0, 0, targetWidth, targetHeight);
}

/**
 * Clears the frame cache (useful in tests or asset reloads).
 */
export function clearFrameCanvasCache(): void {
  frameCanvasCache.clear();
}
