import { domain, type formats } from "@questify/core";
import type { Application, Sprite as PixiSprite, Texture } from "pixi.js";
import { useEffect, useRef } from "react";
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

export function PetCanvas(props: PetCanvasProps) {
  const {
    state = "idle",
    scale = 4,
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
  const pixiSpriteRef = useRef<PixiSprite | null>(null);
  const textureCacheRef = useRef<Map<string, Texture>>(new Map());

  const [spriteWidth, spriteHeight] = sprite.size;
  const intScale = Math.max(1, Math.round(scale));
  const pixelWidth = spriteWidth * intScale;
  const pixelHeight = spriteHeight * intScale;

  // Initialize PixiJS on mount if WebGL is supported
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const mounted = { current: true };
    const isMounted = (): boolean => mounted.current;

    // Detect WebGL
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");

    if (!gl) {
      // In environments without WebGL, Canvas 2D fallback is used
      return;
    }

    void (async () => {
      try {
        const { Application, Sprite: PixiSpriteClass } = await import("pixi.js");
        if (!isMounted()) return;

        const app = new Application();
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

        const ps = new PixiSpriteClass();
        ps.scale.set(intScale);
        app.stage.addChild(ps);

        appRef.current = app;
        pixiSpriteRef.current = ps;
      } catch {
        // Fallback to Canvas 2D
      }
    })();

    const textureCache = textureCacheRef.current;

    return () => {
      mounted.current = false;
      const app = appRef.current;
      if (app) {
        appRef.current = null;
        pixiSpriteRef.current = null;
        for (const tex of textureCache.values()) {
          tex.destroy(true);
        }
        textureCache.clear();
        app.destroy(false, { children: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rendering and animation effect
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let elapsedMs = 0;
    let currentFrameId = "";

    const render = (frameId: string, currentElapsedMs: number) => {
      const frameCanvas = getFrameCanvas(sprite, frameId);
      if (!frameCanvas) return;

      const app = appRef.current;
      const ps = pixiSpriteRef.current;

      if (app && ps) {
        void (async () => {
          try {
            const { Texture } = await import("pixi.js");
            let tex = textureCacheRef.current.get(frameId);
            if (!tex) {
              tex = Texture.from(frameCanvas);
              tex.source.scaleMode = "nearest";
              textureCacheRef.current.set(frameId, tex);
            }
            ps.texture = tex;
            ps.scale.set(intScale);
            app.render();
          } catch {
            // Fallback to 2D
          }
        })();
      } else {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          drawCrispFrame(ctx, frameCanvas, spriteWidth, spriteHeight, intScale);
          if (particles && !reduceMotion) {
            const sparkles = domain.getSparkles(currentElapsedMs, reduceMotion);
            for (const s of sparkles) {
              ctx.save();
              ctx.fillStyle = s.color;
              ctx.globalAlpha = s.opacity;
              ctx.fillRect(
                Math.round(s.x * intScale),
                Math.round(s.y * intScale),
                intScale,
                intScale,
              );
              ctx.restore();
            }
          }
        }
      }
    };

    // Initial frame
    const initial = domain.getAnimationFrame(sprite, state, 0, reduceMotion);
    currentFrameId = initial.frameId;
    render(initial.frameId, 0);

    const hasMultiFrame = initial.totalFrames > 1;
    const hasSparkles = particles && !reduceMotion;

    // If reduceMotion is on or animation has only 1 frame and no sparkles: idle means no loop!
    if (reduceMotion || (!hasMultiFrame && !hasSparkles)) {
      return;
    }

    // Subscribe to shared scheduler for animation frames and sparkles
    const unsubscribe = scheduler.subscribe((dtMs) => {
      elapsedMs += dtMs;
      const { frameId } = domain.getAnimationFrame(sprite, state, elapsedMs, reduceMotion);
      const isSparkling = particles && elapsedMs < 800;

      if (frameId !== currentFrameId || isSparkling) {
        currentFrameId = frameId;
        render(frameId, elapsedMs);
      }

      // If animation has 1 frame and sparkles finished, stop ticking to preserve idle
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
    pixelWidth,
    pixelHeight,
    scheduler,
    reduceMotion,
    particles,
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
