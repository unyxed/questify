import { domain, testing } from "@questify/core";
import { Compass, List, Maximize2, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useProgress } from "../../shell/context";
import { MapCanvas } from "./map-canvas";
import { MapListView } from "./map-list-view";
import {
  clampZoom,
  computeRoadmapStats,
  findNextAvailableNode,
  navigateSelection,
  ZOOM_DEFAULT,
  ZOOM_STEP,
  type CameraState,
  type MapViewMode,
} from "./map-model";
import "./map.css";

export interface MapScreenProps {
  readonly roadmap?: domain.RoadmapGraph | undefined;
  readonly onOpenLesson?: ((courseId: string, lessonId: string) => void) | undefined;
  readonly onOpenCourse?: ((courseId: string) => void) | undefined;
}

export function MapScreen(props: MapScreenProps) {
  const { onOpenLesson, onOpenCourse } = props;
  const progressSnapshot = useProgress();

  // Use passed roadmap or default to sample GPU roadmap
  const roadmap: domain.RoadmapGraph = useMemo(
    () => props.roadmap ?? testing.SAMPLE_ROADMAP_GPU,
    [props.roadmap],
  );

  // Compute layered layout
  const placement = useMemo(() => domain.layout(roadmap), [roadmap]);

  // Compute derived node states from progress
  const nodeStates = useMemo(() => {
    const states = new Map<string, domain.NodeState>();
    const progressContext: domain.RoadmapProgressContext = {
      isCourseCompleted: (courseId) => {
        // Check if all lessons of course are completed
        let total = 0;
        let completed = 0;
        for (const [key, status] of progressSnapshot.lessons.entries()) {
          if (key.startsWith(`${courseId}/`)) {
            total++;
            if (status.status === "completed") completed++;
          }
        }
        return total > 0 && completed === total;
      },
      courseCompletedLessons: (courseId) => {
        let completed = 0;
        for (const [key, status] of progressSnapshot.lessons.entries()) {
          if (key.startsWith(`${courseId}/`) && status.status === "completed") {
            completed++;
          }
        }
        return completed;
      },
      isLessonCompleted: (courseId, lessonId) => {
        const key = `${courseId}/${lessonId}`;
        return progressSnapshot.lessons.get(key)?.status === "completed";
      },
    };

    for (const node of roadmap.nodes) {
      states.set(node.id, domain.resolveNodeState(node.id, roadmap, progressContext));
    }
    return states;
  }, [roadmap, progressSnapshot]);

  const stats = useMemo(
    () => computeRoadmapStats(roadmap.nodes, nodeStates),
    [roadmap, nodeStates],
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string>(() => roadmap.nodes[0]?.id ?? "");
  const [viewMode, setViewMode] = useState<MapViewMode>("canvas");
  const [camera, setCamera] = useState<CameraState>({
    x: 40,
    y: 40,
    zoom: ZOOM_DEFAULT,
  });

  const handleOpenNode = (nodeId: string) => {
    const node = roadmap.nodes.find((n) => n.id === nodeId);
    if (!node) return;

    if (node.kind === "course" && node.ref) {
      onOpenCourse?.(node.ref);
    } else if (node.kind === "lesson" && node.ref) {
      const [courseId, lessonId] = node.ref.split("/");
      if (courseId && lessonId) {
        onOpenLesson?.(courseId, lessonId);
      }
    }
  };

  const handleFocusNext = () => {
    const nextId = findNextAvailableNode(roadmap.nodes, nodeStates);
    if (nextId) {
      setSelectedNodeId(nextId);
      // Center camera on node
      const placed = placement.nodes.find((n) => n.id === nextId);
      if (placed) {
        setCamera((c) => ({
          ...c,
          x: Math.round(-placed.x * 6 + 200),
          y: Math.round(-placed.y * 16 + 200),
        }));
      }
    }
  };

  const handleZoomIn = () => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom + ZOOM_STEP) }));
  };

  const handleZoomOut = () => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom - ZOOM_STEP) }));
  };

  const handleZoomReset = () => {
    setCamera({ x: 40, y: 40, zoom: ZOOM_DEFAULT });
  };

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, [role='dialog'], [cmdk-root]")) {
        return;
      }

      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("left", curr, placement, roadmap.nodes));
          break;
        case "ArrowRight":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("right", curr, placement, roadmap.nodes));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("up", curr, placement, roadmap.nodes));
          break;
        case "ArrowDown":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("down", curr, placement, roadmap.nodes));
          break;
        case "Tab":
          e.preventDefault();
          setViewMode((v) => (v === "canvas" ? "list" : "canvas"));
          break;
        case "Enter":
          e.preventDefault();
          if (selectedNodeId) {
            handleOpenNode(selectedNodeId);
          }
          break;
        case "f":
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            handleFocusNext();
          }
          break;
        case "c":
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            const placed = placement.nodes.find((n) => n.id === selectedNodeId);
            if (placed) {
              setCamera((c) => ({
                ...c,
                x: Math.round(-placed.x * 6 + 200),
                y: Math.round(-placed.y * 16 + 200),
              }));
            }
          }
          break;
        case "+":
        case "=":
          e.preventDefault();
          handleZoomIn();
          break;
        case "-":
          e.preventDefault();
          handleZoomOut();
          break;
        case "0":
          e.preventDefault();
          handleZoomReset();
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  });

  return (
    <section className="view map-screen" aria-label="Roadmap Map">
      <header className="map-header">
        <div className="map-header-info">
          <div className="map-title-row">
            <h2 className="map-title">{roadmap.title}</h2>
            <span className="map-stats-pill">
              <strong>{String(stats.progressPercent)}%</strong> complete •{" "}
              {String(stats.remainingHours)} h left
            </span>
          </div>
          <p className="map-goal">{roadmap.goal}</p>
        </div>

        <div className="map-toolbar-actions">
          <button
            type="button"
            className="map-btn"
            onClick={handleFocusNext}
            title="Focus next available quest (f)"
          >
            <Sparkles size={14} aria-hidden="true" />
            Next <kbd>f</kbd>
          </button>

          <button
            type="button"
            className="map-btn"
            onClick={() => {
              setViewMode((v) => (v === "canvas" ? "list" : "canvas"));
            }}
            title="Toggle view (Tab)"
            aria-label={viewMode === "canvas" ? "Switch to list view" : "Switch to canvas view"}
          >
            {viewMode === "canvas" ? (
              <>
                <List size={14} aria-hidden="true" />
                List <kbd>Tab</kbd>
              </>
            ) : (
              <>
                <Compass size={14} aria-hidden="true" />
                Canvas <kbd>Tab</kbd>
              </>
            )}
          </button>

          {viewMode === "canvas" && (
            <div className="map-btn-group" role="toolbar" aria-label="Zoom controls">
              <button
                type="button"
                className="map-btn"
                onClick={handleZoomIn}
                title="Zoom in (+)"
                aria-label="Zoom in"
              >
                <ZoomIn size={14} />
              </button>
              <button
                type="button"
                className="map-btn"
                onClick={handleZoomOut}
                title="Zoom out (-)"
                aria-label="Zoom out"
              >
                <ZoomOut size={14} />
              </button>
              <button
                type="button"
                className="map-btn"
                onClick={handleZoomReset}
                title="Reset zoom (0)"
                aria-label="Reset zoom"
              >
                <Maximize2 size={14} />
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="map-body">
        {viewMode === "canvas" ? (
          <MapCanvas
            roadmap={roadmap}
            placement={placement}
            nodeStates={nodeStates}
            selectedNodeId={selectedNodeId}
            camera={camera}
            onSelectNode={setSelectedNodeId}
            onOpenNode={handleOpenNode}
            onCameraChange={setCamera}
          />
        ) : (
          <MapListView
            nodes={roadmap.nodes}
            nodeStates={nodeStates}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onOpenNode={handleOpenNode}
          />
        )}
      </div>
    </section>
  );
}
