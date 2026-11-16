import type { domain } from "@questify/core";
import type { Application, Container } from "pixi.js";
import type * as PixiModule from "pixi.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServices, useShellState } from "../../shell/context";
import type { CameraState } from "./map-model";

export interface MapCanvasProps {
  readonly roadmap: domain.RoadmapGraph;
  readonly placement: domain.Placement;
  readonly nodeStates: ReadonlyMap<string, domain.NodeState>;
  readonly pulsingNodeIds?: ReadonlySet<string> | undefined;
  readonly selectedNodeId: string;
  readonly camera: CameraState;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onOpenNode: (nodeId: string) => void;
  readonly onCameraChange: (camera: CameraState) => void;
}

const STATE_COLORS: Record<domain.NodeState, number> = {
  done: 0x22c55e,
  in_progress: 0x3b82f6,
  available: 0xf59e0b,
  locked: 0x64748b,
};

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.0;
/** Pixels the pointer must travel before a press becomes a camera drag. */
const DRAG_THRESHOLD_PX = 4;
/** Two clicks on the same node inside this window open it. */
const DOUBLE_CLICK_MS = 300;

type Pixi = typeof PixiModule;

interface Press {
  readonly pointerX: number;
  readonly pointerY: number;
  readonly cameraX: number;
  readonly cameraY: number;
  dragging: boolean;
}

export function MapCanvas(props: MapCanvasProps) {
  const {
    roadmap,
    placement,
    nodeStates,
    pulsingNodeIds,
    selectedNodeId,
    camera,
    onSelectNode,
    onOpenNode,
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
  const accentColor = Number.parseInt(theme.colors.accent.replace("#", ""), 16);
  const doneColor = Number.parseInt(theme.extras.states.done.replace("#", ""), 16);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const appRef = useRef<Application | null>(null);
  const pixiRef = useRef<Pixi | null>(null);
  const viewportRef = useRef<Container | null>(null);
  /** Edges and nodes. Rebuilt when the roadmap, states or selection change. */
  const sceneRef = useRef<Container | null>(null);
  /** Completion bursts, drawn over the scene so a rebuild never restarts them. */
  const pulseRef = useRef<Container | null>(null);
  const [appReady, setAppReady] = useState(false);

  const nodesById = useMemo(
    () => new Map(roadmap.nodes.map((node) => [node.id, node])),
    [roadmap.nodes],
  );

  // Latest props for the wheel listener, which must stay attached across renders.
  const latest = useRef({ camera, onCameraChange });
  useEffect(() => {
    latest.current = { camera, onCameraChange };
  }, [camera, onCameraChange]);

  // 1. Initialize the PixiJS application ONCE on mount.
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

        const app = new pixi.Application();
        await app.init({
          canvas,
          width: canvas.clientWidth || 800,
          height: canvas.clientHeight || 600,
          backgroundAlpha: 0,
          antialias: true,
          resolution: window.devicePixelRatio || 1,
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
        // No WebGL: nothing to paint.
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

  // 2. Camera updates: a transform only, never a scene rebuild.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.x = camera.x;
    viewport.y = camera.y;
    viewport.scale.set(camera.zoom);
  }, [camera.x, camera.y, camera.zoom, appReady]);

  // 3. Scene content: edges and nodes. The old children are destroyed, not just detached, so
  // Graphics and Text do not leak on every rebuild.
  useEffect(() => {
    const pixi = pixiRef.current;
    const scene = sceneRef.current;
    if (!pixi || !scene || !appReady) return;

    for (const child of scene.removeChildren()) child.destroy({ children: true });

    const edgeGraphics = new pixi.Graphics();
    scene.addChild(edgeGraphics);

    for (const edge of placement.edges) {
      const fromState = nodeStates.get(edge.from) ?? "locked";
      const edgeColor = fromState === "done" ? doneColor : isLight ? lineColor : 0x475569;
      const edgeAlpha = fromState === "locked" ? (isLight ? 0.7 : 0.3) : 0.85;

      edgeGraphics.stroke({ width: 2, color: edgeColor, alpha: edgeAlpha });

      const first = edge.points[0];
      if (first === undefined) continue;
      edgeGraphics.moveTo(first.x * 6, first.y * 16);
      for (let i = 1; i < edge.points.length; i++) {
        const pt = edge.points[i];
        if (pt) edgeGraphics.lineTo(pt.x * 6, pt.y * 16);
      }
    }

    const titleStyle = new pixi.TextStyle({
      fontFamily: "Inter Variable, sans-serif",
      fontSize: 12,
      fill: isLight ? textColor : 0xffffff,
      fontWeight: "500",
    });

    const kindStyle = new pixi.TextStyle({
      fontFamily: "Inter Variable, sans-serif",
      fontSize: 10,
      fill: isLight ? mutedColor : 0x94a3b8,
    });

    for (const placed of placement.nodes) {
      const node = nodesById.get(placed.id);
      const state = nodeStates.get(placed.id) ?? "locked";
      const isSelected = placed.id === selectedNodeId;

      const nodeContainer = new pixi.Container();
      nodeContainer.x = placed.x * 6;
      nodeContainer.y = placed.y * 16;
      nodeContainer.eventMode = "static";
      nodeContainer.cursor = "pointer";

      const boxWidth = placed.width * 6;
      const boxHeight = placed.height * 16;

      const box = new pixi.Graphics();
      box.roundRect(0, 0, boxWidth, boxHeight, 8);
      box.fill({
        color:
          state === "locked"
            ? isLight
              ? surface2Color
              : 0x1e293b
            : isLight
              ? surfaceColor
              : 0x1e293b,
        alpha: state === "locked" ? (isLight ? 0.85 : 0.5) : 0.95,
      });

      box.stroke({
        width: isSelected ? 3 : 1.5,
        color: isSelected ? accentColor : STATE_COLORS[state],
        alpha: state === "locked" ? (isLight ? 0.6 : 0.4) : 1.0,
      });

      nodeContainer.addChild(box);

      const title = new pixi.Text({
        text: node?.title ?? placed.id,
        style: titleStyle,
      });
      title.x = 10;
      title.y = 8;
      nodeContainer.addChild(title);

      const subText = `${node?.kind ?? "course"}${node?.hours ? ` • ${String(node.hours)}h` : ""}`;
      const subtitle = new pixi.Text({ text: subText, style: kindStyle });
      subtitle.x = 10;
      subtitle.y = 26;
      nodeContainer.addChild(subtitle);

      // One click selects; a second click on the same spot opens the node.
      let lastClick: { time: number; x: number; y: number } | null = null;
      nodeContainer.on("pointerdown", (e) => {
        e.stopPropagation();
        const now = e.timeStamp;
        const repeated =
          lastClick !== null &&
          now - lastClick.time < DOUBLE_CLICK_MS &&
          Math.hypot(e.global.x - lastClick.x, e.global.y - lastClick.y) < 8;
        if (repeated) {
          lastClick = null;
          onOpenNode(placed.id);
          return;
        }
        lastClick = { time: now, x: e.global.x, y: e.global.y };
        onSelectNode(placed.id);
      });

      scene.addChild(nodeContainer);
    }
  }, [
    appReady,
    roadmap,
    placement,
    nodeStates,
    nodesById,
    selectedNodeId,
    isLight,
    textColor,
    mutedColor,
    lineColor,
    surfaceColor,
    surface2Color,
    accentColor,
    doneColor,
    onSelectNode,
    onOpenNode,
  ]);

  // 4. Completion bursts. Their own layer and effect, so selecting or panning never cuts one short.
  useEffect(() => {
    const pixi = pixiRef.current;
    const pulse = pulseRef.current;
    const ids = pulsingNodeIds;
    if (!pixi || !pulse || !appReady || ids === undefined || ids.size === 0) return undefined;

    const PULSE_DURATION_MS = 800;
    const graphic = new pixi.Graphics();
    pulse.addChild(graphic);
    let elapsed = 0;

    const stop = scheduler.subscribe((dtMs) => {
      elapsed += dtMs;
      const t = Math.min(1, elapsed / PULSE_DURATION_MS);
      const expand = 8 * Math.sin(t * Math.PI);
      const alpha = Math.max(0, 1 - t);
      graphic.clear();
      for (const id of ids) {
        const placed = placement.nodes.find((n) => n.id === id);
        if (placed === undefined) continue;
        const boxWidth = placed.width * 6;
        const boxHeight = placed.height * 16;
        graphic.roundRect(
          placed.x * 6 - expand,
          placed.y * 16 - expand,
          boxWidth + expand * 2,
          boxHeight + expand * 2,
          8 + expand,
        );
        graphic.stroke({ width: 3, color: STATE_COLORS.done, alpha });
      }
      return t < 1;
    });

    return () => {
      stop();
      graphic.removeFromParent();
      graphic.destroy();
    };
  }, [appReady, pulsingNodeIds, placement, scheduler]);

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
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      const { camera: current, onCameraChange: notify } = latest.current;
      const newZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, current.zoom * zoomFactor));
      notify({ ...current, zoom: newZoom });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="map-canvas-container"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      role="application"
      aria-label="Interactive roadmap canvas"
    >
      <canvas ref={canvasRef} className="map-canvas" aria-label="Roadmap canvas" />
    </div>
  );
}
