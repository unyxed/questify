import type { domain } from "@questify/core";
import type { Application, Container, Graphics } from "pixi.js";
import { useEffect, useRef, useState } from "react";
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
  const viewportRef = useRef<Container | null>(null);
  const [appReady, setAppReady] = useState(false);

  const layout: TreeLayoutResult = computeTreeLayout(snapshot.nodes);

  // 1. Initialize PixiJS ONCE on mount if WebGL is supported
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const mounted = { current: true };
    const isMounted = (): boolean => mounted.current;

    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");

    if (!gl) {
      // In tests/headless, fallback to 2D Canvas
      return;
    }

    void (async () => {
      try {
        const { Application, Container } = await import("pixi.js");
        if (!isMounted()) return;

        const rect = canvas.getBoundingClientRect();
        const app = new Application();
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

        const viewport = new Container();
        app.stage.addChild(viewport);

        appRef.current = app;
        viewportRef.current = viewport;
        setAppReady(true);
      } catch {
        // Fallback to 2D canvas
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
  }, []);

  // 2. Camera transform update (Pan & Zoom)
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

  // 4. PixiJS scene content rendering with animations
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !appReady) return;

    let cleanupAnimation: (() => void) | undefined;

    void (async () => {
      try {
        const { Container, Graphics, Text, TextStyle } = await import("pixi.js");
        viewport.removeChildren();

        // 1. Draw Edges
        const edgeGraphics = new Graphics();
        viewport.addChild(edgeGraphics);

        for (const edge of layout.edges) {
          const color = edge.unlocked ? 0xa855f7 : isLight ? lineColor : 0x334155;
          const alpha = edge.unlocked ? 0.85 : isLight ? 0.6 : 0.3;

          edgeGraphics.stroke({ width: edge.unlocked ? 2.5 : 1.5, color, alpha });
          edgeGraphics.moveTo(edge.fromPos.x, edge.fromPos.y);
          edgeGraphics.lineTo(edge.toPos.x, edge.toPos.y);
        }

        // 2. Draw Nodes
        const titleStyle = new TextStyle({
          fontFamily: "Inter Variable, sans-serif",
          fontSize: 11,
          fill: isLight ? textColor : 0xf8fafc,
          fontWeight: "500",
        });

        const lockedTitleStyle = new TextStyle({
          fontFamily: "Inter Variable, sans-serif",
          fontSize: 11,
          fill: isLight ? mutedColor : 0x64748b,
          fontWeight: "400",
        });

        const pulseItems: Array<{ graphic: Graphics; x: number; y: number }> = [];

        for (const [id, pos] of layout.positions) {
          const node = snapshot.nodes.get(id);
          if (!node) continue;
          const isSelected = id === selectedNodeId;
          const isPulsing = pulsingNodeIds?.has(id) ?? false;

          const nodeContainer = new Container();
          nodeContainer.x = pos.x;
          nodeContainer.y = pos.y;
          nodeContainer.eventMode = "static";
          nodeContainer.cursor = "pointer";

          // Node body
          const nodeG = new Graphics();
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

          // Pulse graphic for tier-up bursts (M9.3)
          if (isPulsing) {
            const pulseG = new Graphics();
            nodeContainer.addChild(pulseG);
            pulseItems.push({ graphic: pulseG, x: 0, y: 0 });
          }

          // Label
          const label = new Text({
            text: node.title,
            style: node.locked ? lockedTitleStyle : titleStyle,
          });
          label.anchor.set(0.5, 0);
          label.y = 30;
          nodeContainer.addChild(label);

          // Click handling
          let lastClick = 0;
          nodeContainer.on("pointerdown", (e) => {
            e.stopPropagation();
            const now = Date.now();
            if (now - lastClick < 350) {
              if (node.nextBestQuest && onOpenLesson) {
                onOpenLesson(node.nextBestQuest.courseId, node.nextBestQuest.lessonId);
              }
            } else {
              onSelectNode(id);
            }
            lastClick = now;
          });

          viewport.addChild(nodeContainer);
        }

        // Pulse animation loop via shared scheduler
        if (pulseItems.length > 0 && !reduceMotion) {
          const BURST_DURATION_MS = 900;
          let elapsed = 0;
          const unsub = scheduler.subscribe((dtMs) => {
            elapsed += dtMs;
            const t = Math.min(1, elapsed / BURST_DURATION_MS);
            for (const item of pulseItems) {
              item.graphic.clear();
              const radius = 24 + 20 * Math.sin(t * Math.PI);
              const alpha = Math.max(0, 1 - t);
              item.graphic.circle(item.x, item.y, radius);
              item.graphic.stroke({ width: 3, color: 0xa855f7, alpha });
            }
            if (t >= 1) {
              for (const item of pulseItems) item.graphic.clear();
              return false;
            }
            return true;
          });
          cleanupAnimation = unsub;
        }
      } catch {
        // Fallback
      }
    })();

    return () => {
      cleanupAnimation?.();
    };
  }, [
    appReady,
    layout,
    snapshot,
    selectedNodeId,
    pulsingNodeIds,
    reduceMotion,
    scheduler,
    onSelectNode,
    onOpenLesson,
    theme,
    isLight,
    textColor,
    mutedColor,
    lineColor,
    surfaceColor,
    surface2Color,
  ]);

  // Pointer drag for panning
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    isDragging.current = true;
    dragStart.current = { x: e.clientX - camera.x, y: e.clientY - camera.y };

    // Also support clicking node in fallback 2D mode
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
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    onCameraChange({
      ...camera,
      zoom: clampZoom(camera.zoom * factor),
    });
  };

  return (
    <div
      ref={containerRef}
      className="tree-canvas-container"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      role="application"
      aria-label="Interactive skill tree canvas"
    >
      <canvas ref={canvasRef} className="tree-canvas-fallback" aria-label="Skill tree canvas" />
    </div>
  );
}
