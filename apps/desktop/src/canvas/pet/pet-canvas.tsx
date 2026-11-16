import { domain, type formats } from "@questify/core";
import type { Application, Sprite as PixiSprite, Texture } from "pixi.js";
import type * as PixiModule from "pixi.js";
import { useEffect, useRef, useState } from "react";
import type { Scheduler } from "../../motion/scheduler";
import { useServices } from "../../shell/context";
import { useReduceMotion } from "../../theme/use-reduce-motion";
import { drawCrispFrame, getFrameCanvas } from "./pet-atlas";

export interface PetCanvasProps {
  readonly state?: formats.PetState | (string & {}) | undefined;
  readonly scale?: number | undefined;
  readonly sprite?: domain.Sprite | undefined;
  readonly scheduler?: Scheduler | undefined;
  readonly reduceMotion?: boolean | undefined;
  readonly particles?: boolean | undefined;
  readonly className?: string | undefined;
  readonly ariaLabel?: string | undefined;
}

type Pixi = typeof PixiModule;

/**
 * Who paints the canvas. `pending` means Pixi is still claiming it: painting then would take the 2D
 * context and break its init, and painting nothing at all is what static frames used to do.
 */
type Surface = "pending" | "pixi" | "canvas";

export function PetCanvas(props: PetCanvasProps) {
  const {
    state = "idle",
    scale = 2,
    sprite = domain.DEFAULT_BLOB_SPRITE,
    scheduler: propScheduler,
    reduceMotion: propReduceMotion,
    particles = false,
    className,
    ariaLabel,
  } = props;

  const services = useServices();
  const hookReduceMotion = useReduceMotion();
  const reduceMotion = propReduceMotion ?? hookReduceMotion;
  const scheduler = propScheduler ?? services.scheduler;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const appRef = useRef<Application | null>(null);
  const pixiRef = useRef<Pixi | null>(null);
  const pixiSpriteRef = useRef<PixiSprite | null>(null);
  /** `sprite name:frame id` to texture. Owned by this canvas (see `Texture.from` below). */
  const textureCacheRef = useRef<Map<string, Texture>>(new Map());
  const [surface, setSurface] = useState<Surface>("pending");

  const [spriteWidth, spriteHeight] = sprite.size;
  const intScale = Math.max(1, Math.round(scale));
  const pixelWidth = spriteWidth * intScale;
  const pixelHeight = spriteHeight * intScale;

  // 1. Claim the canvas with PixiJS, once per mount.
  // The canvas is handed to Pixi untouched: probing getContext() first would take the context and
  // make `app.init` fail, which is why the 2D fallback never drew either.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const mounted = { current: true };
    const isMounted = (): boolean => mounted.current;
    const textureCache = textureCacheRef.current;

    void (async () => {
      try {
        const pixi = await import("pixi.js");
        if (!isMounted()) return;

        const app = new pixi.Application();
        await app.init({
          canvas,
          width: pixelWidth,
          height: pixelHeight,
          backgroundAlpha: 0,
          resolution: 1,
          antialias: false,
          roundPixels: true,
        });

        if (!isMounted()) {
          app.destroy(false, { children: true });
          return;
        }

        const ps = new pixi.Sprite();
        ps.scale.set(intScale);
        app.stage.addChild(ps);

        pixiRef.current = pixi;
        appRef.current = app;
        pixiSpriteRef.current = ps;
        setSurface("pixi");
      } catch {
        // No renderer at all: the 2D path paints instead.
        if (isMounted()) setSurface("canvas");
      }
    })();

    return () => {
      mounted.current = false;
      const app = appRef.current;
      appRef.current = null;
      pixiRef.current = null;
      pixiSpriteRef.current = null;
      for (const tex of textureCache.values()) tex.destroy(true);
      textureCache.clear();
      app?.destroy(false, { children: true });
    };
    // The renderer is created once; a later `scale` change is a resize (effect 2), not a new canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Follow `scale`: the renderer keeps the size it was created with, while React rewrites the
  // canvas attributes, so without this a later scale renders into the old framebuffer.
  useEffect(() => {
    const app = appRef.current;
    if (!app) return;
    app.renderer.resize(pixelWidth, pixelHeight);
    app.render();
  }, [pixelWidth, pixelHeight, surface]);

  // 3. Paint frames and drive the animation from the shared scheduler.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    let elapsedMs = 0;
    let currentFrameId = "";

    const paint = (currentElapsedMs: number) => {
      const frameCanvas = getFrameCanvas(sprite, currentFrameId);
      if (!frameCanvas) return;

      const pixi = pixiRef.current;
      const app = appRef.current;
      const ps = pixiSpriteRef.current;

      if (pixi && app && ps) {
        const key = `${sprite.name}:${currentFrameId}`;
        const cache = textureCacheRef.current;
        let texture = cache.get(key);
        if (!texture) {
          // skipCache: the global texture cache is shared, and this canvas destroys its own
          // textures on unmount (the dock and the companion panel show the same frames).
          texture = pixi.Texture.from(frameCanvas, true);
          texture.source.scaleMode = "nearest";
          cache.set(key, texture);
        }
        ps.texture = texture;
        ps.scale.set(intScale);
        app.render();
        return;
      }

      // Pixi owns the canvas from the moment it is imported; a 2D context here would break it.
      if (surface === "pending") return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawCrispFrame(ctx, frameCanvas, spriteWidth, spriteHeight, intScale);
      if (particles && !reduceMotion) {
        const sparkles = domain.getSparkles(currentElapsedMs, reduceMotion);
        for (const s of sparkles) {
          ctx.save();
          ctx.fillStyle = s.color;
          ctx.globalAlpha = s.opacity;
          ctx.fillRect(Math.round(s.x * intScale), Math.round(s.y * intScale), intScale, intScale);
          ctx.restore();
        }
      }
    };

    // Initial frame. The effect re-runs when the surface settles, so this is the first real paint.
    const initial = domain.getAnimationFrame(sprite, state, 0, reduceMotion);
    currentFrameId = initial.frameId;
    paint(0);

    const hasMultiFrame = initial.totalFrames > 1;
    const hasSparkles = particles && !reduceMotion;

    // Idle means no loop: a single frame with no sparkles needs no scheduler.
    if (reduceMotion || (!hasMultiFrame && !hasSparkles)) {
      return undefined;
    }

    const unsubscribe = scheduler.subscribe((dtMs) => {
      elapsedMs += dtMs;
      const { frameId } = domain.getAnimationFrame(sprite, state, elapsedMs, reduceMotion);
      const isSparkling = particles && elapsedMs < 800;

      if (frameId !== currentFrameId || isSparkling) {
        currentFrameId = frameId;
        paint(elapsedMs);
      }

      // Sparkles done and nothing left to animate: stop ticking to keep idle idle.
      if (!hasMultiFrame && elapsedMs >= 800) {
        return false;
      }

      return true;
    });

    return () => {
      unsubscribe();
    };
  }, [
    state,
    intScale,
    sprite,
    spriteWidth,
    spriteHeight,
    scheduler,
    reduceMotion,
    particles,
    surface,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={pixelWidth}
      height={pixelHeight}
      className={`pet-canvas ${className ?? ""}`.trim()}
      style={{
        width: `${String(pixelWidth)}px`,
        height: `${String(pixelHeight)}px`,
        imageRendering: "pixelated",
      }}
      aria-label={ariaLabel ?? `Pet in ${state} state`}
      role="img"
    />
  );
}
