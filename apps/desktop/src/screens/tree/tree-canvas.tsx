import type { domain } from "@questify/core";
import type { Application, Container } from "pixi.js";
import type * as PixiModule from "pixi.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServices, useShellState } from "../../shell/context";
import { useReduceMotion } from "../../theme/use-reduce-motion";
import { computeTreeLayout, type TreeLayoutResult } from "./tree-layout";
import { clampZoom, type CameraState } from "./tree-model";

export interface TreeCanvasProps {
  readonly snapshot: domain.SkillTreeSnapshot;
  readonly selectedNodeId?: string | undefined;
  readonly pulsingNodeIds?: ReadonlySet<string> | undefined;
  readonly camera: CameraState;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onOpenLesson?: ((courseId: string, lessonId: string) => void) | undefined;
  readonly onCameraChange: (camera: CameraState) => void;
}

const TIER_COLORS = {
  none: 0x475569,
  novice: 0x38bdf8,
  apprentice: 0xa855f7,
  adept: 0xf59e0b,
  master: 0x22c55e,
};

/** Pixels the pointer must travel before a press becomes a camera drag. */
const DRAG_THRESHOLD_PX = 4;
/** Two clicks on the same node inside this window open its best next lesson. */
const DOUBLE_CLICK_MS = 300;

type Pixi = typeof PixiModule;

interface Press {
  readonly pointerX: number;
  readonly pointerY: number;
  readonly cameraX: number;
  readonly cameraY: number;
  dragging: boolean;
}

export function TreeCanvas(props: TreeCanvasProps) {
  const {
    snapshot,
    selectedNodeId,
    pulsingNodeIds,
    camera,
    onSelectNode,
    onOpenLesson,
    onCameraChange,
  } = props;

  const { scheduler } = useServices();
  const { theme } = useShellState();
  const isLight = theme.scheme === "light";
  const textColor = Number.parseInt(theme.colors.text.replace("#", ""), 16);
  const mutedColor = Number.parseInt(theme.colors.muted.replace("#", ""), 16);
  const lineColor = Number.parseInt(theme.colors.line.replace("#", ""), 16);
  const surfaceColor = Number.parseInt(theme.colors.surface.replace("#", ""), 16);
  const surface2Color = Number.parseInt(theme.extras.surface2.replace("#", ""), 16);
  const reduceMotion = useReduceMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const appRef = useRef<Application | null>(null);
  const pixiRef = useRef<Pixi | null>(null);
  const viewportRef = useRef<Container | null>(null);
  /** Nodes and edges. Rebuilt when the layout, selection or progress changes. */
  const sceneRef = useRef<Container | null>(null);
  /** Tier-up bursts, drawn over the scene so a rebuild never restarts them. */
  const pulseRef = useRef<Container | null>(null);
  const [appReady, setAppReady] = useState(false);

  // One layout per snapshot: the scene effect keys on it, so it must not be a new object per render.
  const layout: TreeLayoutResult = useMemo(
    () => computeTreeLayout(snapshot.nodes),
    [snapshot.nodes],
  );

  // Latest props for the wheel listener, which must stay attached across renders.
  const latest = useRef({ camera, onCameraChange });
  useEffect(() => {
    latest.current = { camera, onCameraChange };
  }, [camera, onCameraChange]);

  // 1. Initialize PixiJS ONCE on mount if WebGL is supported.
  // The canvas is handed to Pixi untouched: probing getContext() first would take the context and
  // silently drop the `antialias` / `alpha` options passed to `app.init`.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const mounted = { current: true };
    const isMounted = (): boolean => mounted.current;

    void (async () => {
      try {
        const pixi = await import("pixi.js");
        if (!isMounted()) return;

        const rect = canvas.getBoundingClientRect();
        const app = new pixi.Application();
        await app.init({
          canvas,
          width: Math.max(300, rect.width || 800),
          height: Math.max(300, rect.height || 600),
          backgroundAlpha: 0,
          resolution: window.devicePixelRatio || 1,
          antialias: true,
          autoDensity: true,
        });

        if (!isMounted()) {
          app.destroy(false, { children: true });
          return;
        }

        const viewport = new pixi.Container();
        const scene = new pixi.Container();
        const pulse = new pixi.Container();
        viewport.addChild(scene, pulse);
        app.stage.addChild(viewport);

        pixiRef.current = pixi;
        appRef.current = app;
        viewportRef.current = viewport;
        sceneRef.current = scene;
        pulseRef.current = pulse;
        setAppReady(true);
      } catch {
        // No WebGL: the 2D fallback effect below paints the tree instead.
      }
    })();

    return () => {
      mounted.current = false;
      const app = appRef.current;
      if (app) {
        appRef.current = null;
        pixiRef.current = null;
        viewportRef.current = null;
        sceneRef.current = null;
        pulseRef.current = null;
        app.destroy(false, { children: true });
      }
    };
  }, []);

  // 2. Camera transform update (Pan & Zoom). Only a transform: never a scene rebuild.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scale.set(camera.zoom);
    viewport.position.set(camera.x, camera.y);
  }, [camera, appReady]);

  // 3. Fallback Canvas 2D rendering (in environments without WebGL, e.g. tests)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || appReady) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width || 800;
    const height = canvas.height || 600;
    ctx.clearRect(0, 0, width, height);

    ctx.save();
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    // Draw edges
    for (const edge of layout.edges) {
      ctx.beginPath();
      ctx.moveTo(edge.fromPos.x, edge.fromPos.y);
      ctx.lineTo(edge.toPos.x, edge.toPos.y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = edge.unlocked ? "#a855f7" : "#334155";
      if (!edge.unlocked) ctx.setLineDash([4, 4]);
      else ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Draw nodes
    for (const [id, pos] of layout.positions) {
      const node = snapshot.nodes.get(id);
      if (!node) continue;
      const isSelected = selectedNodeId === id;

      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 24, 0, Math.PI * 2);
      ctx.fillStyle = node.locked
        ? isLight
          ? theme.extras.surface2
          : "#1e293b"
        : isLight
          ? theme.colors.surface
          : "#0f172a";
      ctx.fill();
      ctx.lineWidth = isSelected ? 3 : 2;
      ctx.strokeStyle = isSelected
        ? "#ec4899"
        : node.tier === "master"
          ? "#22c55e"
          : node.locked
            ? isLight
              ? theme.colors.line
              : "#334155"
            : "#a855f7";
      ctx.stroke();

      // Progress arc
      if (node.fraction > 0) {
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 24, -Math.PI / 2, -Math.PI / 2 + node.fraction * Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = node.tier === "master" ? "#22c55e" : "#38bdf8";
        ctx.stroke();
      }

      // Title
      ctx.font = "11px sans-serif";
      ctx.fillStyle = node.locked ? theme.colors.muted : theme.colors.text;
      ctx.textAlign = "center";
      ctx.fillText(node.title, pos.x, pos.y + 40);
    }

    ctx.restore();
  }, [appReady, layout, camera, selectedNodeId, snapshot, theme, isLight]);

  // 4. Scene content: edges and nodes. Rebuilt only when the scene actually changes, and the old
  // children are destroyed (not just detached), so Graphics and Text do not leak per rebuild.
  useEffect(() => {
    const pixi = pixiRef.current;
    const scene = sceneRef.current;
    if (!pixi || !scene || !appReady) return;

    for (const child of scene.removeChildren()) child.destroy({ children: true });

    const edgeGraphics = new pixi.Graphics();
    scene.addChild(edgeGraphics);

    for (const edge of layout.edges) {
      const color = edge.unlocked ? 0xa855f7 : isLight ? lineColor : 0x334155;
      const alpha = edge.unlocked ? 0.85 : isLight ? 0.6 : 0.3;

      edgeGraphics.stroke({ width: edge.unlocked ? 2.5 : 1.5, color, alpha });
      edgeGraphics.moveTo(edge.fromPos.x, edge.fromPos.y);
      edgeGraphics.lineTo(edge.toPos.x, edge.toPos.y);
    }

    const titleStyle = new pixi.TextStyle({
      fontFamily: "Inter Variable, sans-serif",
      fontSize: 11,
      fill: isLight ? textColor : 0xf8fafc,
      fontWeight: "500",
    });

    const lockedTitleStyle = new pixi.TextStyle({
      fontFamily: "Inter Variable, sans-serif",
      fontSize: 11,
      fill: isLight ? mutedColor : 0x64748b,
      fontWeight: "400",
    });

    for (const [id, pos] of layout.positions) {
      const node = snapshot.nodes.get(id);
      if (!node) continue;
      const isSelected = id === selectedNodeId;

      const nodeContainer = new pixi.Container();
      nodeContainer.x = pos.x;
      nodeContainer.y = pos.y;
      nodeContainer.eventMode = "static";
      nodeContainer.cursor = "pointer";

      const nodeG = new pixi.Graphics();
      const tierColor = TIER_COLORS[node.tier];

      // Outer selection ring
      if (isSelected) {
        nodeG.circle(0, 0, 32);
        nodeG.stroke({ width: 2, color: 0xec4899, alpha: 0.9 });
      }

      // Base background circle
      nodeG.circle(0, 0, 24);
      nodeG.fill({
        color: node.locked
          ? isLight
            ? surface2Color
            : 0x1e293b
          : isLight
            ? surfaceColor
            : 0x0f172a,
        alpha: 0.95,
      });
      nodeG.stroke({
        width: 2,
        color: node.locked ? (isLight ? lineColor : 0x334155) : tierColor,
        alpha: isLight ? 1.0 : 0.8,
      });

      // Progress Arc (radial track)
      if (node.fraction > 0) {
        nodeG.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + node.fraction * Math.PI * 2);
        nodeG.stroke({
          width: 3.5,
          color: node.tier === "master" ? 0x22c55e : 0x38bdf8,
          alpha: 1.0,
        });
      }

      nodeContainer.addChild(nodeG);

      const label = new pixi.Text({
        text: node.title,
        style: node.locked ? lockedTitleStyle : titleStyle,
      });
      label.anchor.set(0.5, 0);
      label.y = 30;
      nodeContainer.addChild(label);

      // One click selects; a second click on the same spot opens its best next lesson.
      let lastClick: { time: number; x: number; y: number } | null = null;
      nodeContainer.on("pointerdown", (e) => {
        e.stopPropagation();
        const now = e.timeStamp;
        const repeated =
          lastClick !== null &&
          now - lastClick.time < DOUBLE_CLICK_MS &&
          Math.hypot(e.global.x - lastClick.x, e.global.y - lastClick.y) < 8;
        if (repeated && node.nextBestQuest && onOpenLesson) {
          lastClick = null;
          onOpenLesson(node.nextBestQuest.courseId, node.nextBestQuest.lessonId);
          return;
        }
        lastClick = { time: now, x: e.global.x, y: e.global.y };
        onSelectNode(id);
      });

      scene.addChild(nodeContainer);
    }
  }, [
    appReady,
    layout,
    snapshot,
    selectedNodeId,
    isLight,
    textColor,
    mutedColor,
    lineColor,
    surfaceColor,
    surface2Color,
    onSelectNode,
    onOpenLesson,
  ]);

  // 5. Tier-up bursts (M9.3). Owned by their own effect on their own layer, so selecting a node or
  // panning never cancels a burst halfway through.
  useEffect(() => {
    const pixi = pixiRef.current;
    const pulse = pulseRef.current;
    const ids = pulsingNodeIds;
    if (!pixi || !pulse || !appReady || reduceMotion || ids === undefined || ids.size === 0) {
      return undefined;
    }

    const BURST_DURATION_MS = 900;
    const graphic = new pixi.Graphics();
    pulse.addChild(graphic);
    let elapsed = 0;

    const stop = scheduler.subscribe((dtMs) => {
      elapsed += dtMs;
      const t = Math.min(1, elapsed / BURST_DURATION_MS);
      graphic.clear();
      const radius = 24 + 20 * Math.sin(t * Math.PI);
      const alpha = Math.max(0, 1 - t);
      for (const id of ids) {
        const pos = layout.positions.get(id);
        if (pos === undefined) continue;
        graphic.circle(pos.x, pos.y, radius);
        graphic.stroke({ width: 3, color: 0xa855f7, alpha });
      }
      return t < 1;
    });

    return () => {
      stop();
      graphic.removeFromParent();
      graphic.destroy();
    };
  }, [appReady, pulsingNodeIds, reduceMotion, scheduler, layout]);

  // Pointer drag for panning. A press only becomes a drag after a few pixels, so clicking a node
  // never nudges the camera.
  const press = useRef<Press | null>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    press.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      cameraX: camera.x,
      cameraY: camera.y,
      dragging: false,
    };

    // Also support clicking a node in fallback 2D mode
    if (!appReady) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const clickX = (e.clientX - rect.left - camera.x) / camera.zoom;
      const clickY = (e.clientY - rect.top - camera.y) / camera.zoom;

      for (const [id, pos] of layout.positions) {
        const dx = clickX - pos.x;
        const dy = clickY - pos.y;
        if (Math.hypot(dx, dy) <= 30) {
          onSelectNode(id);
          break;
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const start = press.current;
    if (!start) return;
    const dx = e.clientX - start.pointerX;
    const dy = e.clientY - start.pointerY;
    if (!start.dragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      start.dragging = true;
    }
    onCameraChange({ ...camera, x: start.cameraX + dx, y: start.cameraY + dy });
  };

  const handlePointerUp = () => {
    press.current = null;
  };

  // Native listener: React attaches `wheel` as passive, which makes preventDefault a no-op.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      const { camera: current, onCameraChange: notify } = latest.current;
      notify({ ...current, zoom: clampZoom(current.zoom * factor) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="tree-canvas-container"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      role="application"
      aria-label="Interactive skill tree canvas"
    >
      <canvas ref={canvasRef} className="tree-canvas-fallback" aria-label="Skill tree canvas" />
    </div>
  );
}
