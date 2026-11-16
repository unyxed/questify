import type { domain } from "@questify/core";
import type { Application, Container, Graphics } from "pixi.js";
import { useEffect, useRef, useState } from "react";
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
  const viewportRef = useRef<Container | null>(null);
  const [appReady, setAppReady] = useState(false);

  // 1. Initialize PixiJS application ONCE on mount
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const mounted = { current: true };
    const isMounted = (): boolean => mounted.current;

    // Dynamically check WebGL support
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    if (!gl) {
      // In jsdom or systems without WebGL, skip PixiJS initialization
      return;
    }

    void (async () => {
      try {
        const { Application, Container } = await import("pixi.js");
        if (!isMounted()) return;

        const app = new Application();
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

        const viewport = new Container();
        viewport.x = camera.x;
        viewport.y = camera.y;
        viewport.scale.set(camera.zoom);
        app.stage.addChild(viewport);

        appRef.current = app;
        viewportRef.current = viewport;
        setAppReady(true);
      } catch {
        // Fallback gracefully
      }
    })();

    return () => {
      mounted.current = false;
      const app = appRef.current;
      if (app) {
        appRef.current = null;
        viewportRef.current = null;
        app.destroy(false, { children: true });
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Camera updates: update viewport position & zoom directly without WebGL recreation
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.x = camera.x;
    viewport.y = camera.y;
    viewport.scale.set(camera.zoom);
  }, [camera.x, camera.y, camera.zoom]);

  // 3. Scene content updates: draw edges, nodes and manage pulses
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !appReady) return;

    let cleanupPulse: (() => void) | undefined;

    void (async () => {
      try {
        const { Container, Graphics, Text, TextStyle } = await import("pixi.js");
        viewport.removeChildren();

        // Draw edges
        const edgeGraphics = new Graphics();
        viewport.addChild(edgeGraphics);

        for (const edge of placement.edges) {
          const fromState = nodeStates.get(edge.from) ?? "locked";
          const edgeColor = fromState === "done" ? doneColor : isLight ? lineColor : 0x475569;
          const edgeAlpha = fromState === "locked" ? (isLight ? 0.7 : 0.3) : 0.85;

          edgeGraphics.stroke({
            width: 2,
            color: edgeColor,
            alpha: edgeAlpha,
          });

          if (edge.points.length > 0) {
            const first = edge.points[0];
            if (first) {
              edgeGraphics.moveTo(first.x * 6, first.y * 16);
              for (let i = 1; i < edge.points.length; i++) {
                const pt = edge.points[i];
                if (pt) edgeGraphics.lineTo(pt.x * 6, pt.y * 16);
              }
            }
          }
        }

        // Draw nodes
        const titleStyle = new TextStyle({
          fontFamily: "Inter Variable, sans-serif",
          fontSize: 12,
          fill: isLight ? textColor : 0xffffff,
          fontWeight: "500",
        });

        const kindStyle = new TextStyle({
          fontFamily: "Inter Variable, sans-serif",
          fontSize: 10,
          fill: isLight ? mutedColor : 0x94a3b8,
        });

        const pulseItems: Array<{
          graphic: Graphics;
          width: number;
          height: number;
        }> = [];

        for (const placed of placement.nodes) {
          const node = roadmap.nodes.find((n) => n.id === placed.id);
          const state = nodeStates.get(placed.id) ?? "locked";
          const isSelected = placed.id === selectedNodeId;
          const isPulsing = pulsingNodeIds?.has(placed.id) ?? false;

          const nodeContainer = new Container();
          nodeContainer.x = placed.x * 6;
          nodeContainer.y = placed.y * 16;
          nodeContainer.eventMode = "static";
          nodeContainer.cursor = "pointer";

          const boxWidth = placed.width * 6;
          const boxHeight = placed.height * 16;

          const box = new Graphics();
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

          const borderColor = STATE_COLORS[state];
          box.stroke({
            width: isSelected ? 3 : 1.5,
            color: isSelected ? accentColor : borderColor,
            alpha: state === "locked" ? (isLight ? 0.6 : 0.4) : 1.0,
          });

          nodeContainer.addChild(box);

          if (isPulsing) {
            const pulseGraphic = new Graphics();
            nodeContainer.addChild(pulseGraphic);
            pulseItems.push({
              graphic: pulseGraphic,
              width: boxWidth,
              height: boxHeight,
            });
          }

          const title = new Text({
            text: node?.title ?? placed.id,
            style: titleStyle,
          });
          title.x = 10;
          title.y = 8;
          nodeContainer.addChild(title);

          const subText = `${node?.kind ?? "course"}${node?.hours ? ` • ${String(node.hours)}h` : ""}`;
          const subtitle = new Text({ text: subText, style: kindStyle });
          subtitle.x = 10;
          subtitle.y = 26;
          nodeContainer.addChild(subtitle);

          let lastClickTime = 0;
          nodeContainer.on("pointerdown", (e) => {
            e.stopPropagation();
            const now = Date.now();
            if (now - lastClickTime < 350) {
              onOpenNode(placed.id);
            } else {
              onSelectNode(placed.id);
            }
            lastClickTime = now;
          });

          viewport.addChild(nodeContainer);
        }

        if (pulseItems.length > 0) {
          const PULSE_DURATION_MS = 800;
          let pulseElapsed = 0;
          const unsubScheduler = scheduler.subscribe((dtMs) => {
            pulseElapsed += dtMs;
            const t = Math.min(1, pulseElapsed / PULSE_DURATION_MS);
            for (const item of pulseItems) {
              const expand = 8 * Math.sin(t * Math.PI);
              const alpha = Math.max(0, 1 - t);
              item.graphic.clear();
              item.graphic.roundRect(
                -expand,
                -expand,
                item.width + expand * 2,
                item.height + expand * 2,
                8 + expand,
              );
              item.graphic.stroke({ width: 3, color: STATE_COLORS.done, alpha });
            }
            if (t >= 1) {
              for (const item of pulseItems) {
                item.graphic.clear();
              }
              return false;
            }
            return true;
          });

          cleanupPulse = unsubScheduler;
        }
      } catch {
        // Fallback gracefully
      }
    })();

    return () => {
      cleanupPulse?.();
    };
  }, [
    appReady,
    roadmap,
    placement,
    nodeStates,
    pulsingNodeIds,
    selectedNodeId,
    onSelectNode,
    onOpenNode,
    scheduler,
    theme,
    isLight,
    textColor,
    mutedColor,
    lineColor,
    surfaceColor,
    surface2Color,
    accentColor,
    doneColor,
  ]);

  // Pointer drag for camera pan
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    isDragging.current = true;
    dragStart.current = { x: e.clientX - camera.x, y: e.clientY - camera.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging.current) return;
    onCameraChange({
      ...camera,
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y,
    });
  };

  const handlePointerUp = () => {
    isDragging.current = false;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(2.0, Math.max(0.5, camera.zoom * zoomFactor));
    onCameraChange({
      ...camera,
      zoom: newZoom,
    });
  };

  return (
    <div
      ref={containerRef}
      className="map-canvas-container"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      role="application"
      aria-label="Interactive roadmap canvas"
    >
      <canvas ref={canvasRef} className="map-canvas" aria-label="Roadmap canvas" />
    </div>
  );
}
