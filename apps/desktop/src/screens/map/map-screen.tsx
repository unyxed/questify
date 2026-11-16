import { type app, domain, testing } from "@questify/core";
import { Compass, List, Maximize2, Sparkles, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useProgress, useServices } from "../../shell/context";
import { useLoadedCourses } from "../use-loaded-courses";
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
  readonly courses?: readonly app.LoadedCourse[] | undefined;
  readonly onOpenLesson?: ((courseId: string, lessonId: string) => void) | undefined;
  readonly onOpenCourse?: ((courseId: string) => void) | undefined;
  readonly onMarkNode?:
    ((nodeId: string, state: "started" | "done" | undefined) => void) | undefined;
}

export function MapScreen(props: MapScreenProps) {
  const { onOpenLesson, onOpenCourse, onMarkNode } = props;
  const services = useServices();
  const progressSnapshot = useProgress();
  const loadedCoursesResult = useLoadedCourses(services.libraryController);

  const availableCourses = useMemo(() => {
    if (props.courses) return props.courses;
    return loadedCoursesResult.state === "ready" ? loadedCoursesResult.courses : [];
  }, [props.courses, loadedCoursesResult]);

  const coursesMap = useMemo(() => {
    const map = new Map<string, app.LoadedCourse>();
    for (const c of availableCourses) {
      map.set(c.folder, c);
      map.set(c.course.id, c);
    }
    return map;
  }, [availableCourses]);

  const [markedNodeStates, setMarkedNodeStates] = useState<ReadonlyMap<string, "started" | "done">>(
    new Map(),
  );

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
        const loaded = coursesMap.get(courseId);
        if (loaded && loaded.lessons.length > 0) {
          return loaded.lessons.every((entry) => {
            const meta = entry.lesson;
            if (!meta) return false;
            return domain.lessonStatus(progressSnapshot, courseId, meta.id).status === "completed";
          });
        }

        // Fallback when courses are not yet loaded in library
        const prefix = `${String(courseId.length)}:${courseId}`;
        let total = 0;
        let completed = 0;
        for (const [key, status] of progressSnapshot.lessons.entries()) {
          if (key.startsWith(prefix)) {
            total++;
            if (status.status === "completed") completed++;
          }
        }
        return total > 0 && completed === total;
      },
      courseCompletedLessons: (courseId) => {
        const loaded = coursesMap.get(courseId);
        if (loaded && loaded.lessons.length > 0) {
          return loaded.lessons.filter((entry) => {
            const meta = entry.lesson;
            return (
              meta !== null &&
              domain.lessonStatus(progressSnapshot, courseId, meta.id).status === "completed"
            );
          }).length;
        }

        const prefix = `${String(courseId.length)}:${courseId}`;
        let completed = 0;
        for (const [key, status] of progressSnapshot.lessons.entries()) {
          if (key.startsWith(prefix) && status.status === "completed") {
            completed++;
          }
        }
        return completed;
      },
      isLessonCompleted: (courseId, lessonId) => {
        return domain.lessonStatus(progressSnapshot, courseId, lessonId).status === "completed";
      },
      markedNodeStates,
    };

    for (const node of roadmap.nodes) {
      states.set(node.id, domain.resolveNodeState(node.id, roadmap, progressContext));
    }
    return states;
  }, [roadmap, progressSnapshot, coursesMap, markedNodeStates]);

  const stats = useMemo(
    () => computeRoadmapStats(roadmap.nodes, nodeStates),
    [roadmap, nodeStates],
  );

  // Pulse effect tracking
  const [prevNodeStates, setPrevNodeStates] = useState(nodeStates);
  const [pulsingNodeIds, setPulsingNodeIds] = useState<ReadonlySet<string>>(new Set());

  if (prevNodeStates !== nodeStates) {
    setPrevNodeStates(nodeStates);
    const newlyDone = new Set<string>();
    for (const [nodeId, newState] of nodeStates.entries()) {
      const prevState = prevNodeStates.get(nodeId);
      if (prevState !== undefined && prevState !== "done" && newState === "done") {
        newlyDone.add(nodeId);
      }
    }
    if (newlyDone.size > 0) {
      setPulsingNodeIds(newlyDone);
    }
  }

  useEffect(() => {
    if (pulsingNodeIds.size === 0) return;
    const timer = setTimeout(() => {
      setPulsingNodeIds(new Set());
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [pulsingNodeIds]);

  const [selectedNodeId, setSelectedNodeId] = useState<string>(() => roadmap.nodes[0]?.id ?? "");
  const [viewMode, setViewMode] = useState<MapViewMode>("canvas");
  const [camera, setCamera] = useState<CameraState>({
    x: 40,
    y: 40,
    zoom: ZOOM_DEFAULT,
  });

  const handleOpenNode = useCallback(
    (nodeId: string) => {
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
    },
    [roadmap.nodes, onOpenCourse, onOpenLesson],
  );

  const handleToggleMark = useCallback(
    (nodeId: string) => {
      const node = roadmap.nodes.find((n) => n.id === nodeId);
      if (!node || (node.kind !== "skill" && node.kind !== "milestone")) return;

      setMarkedNodeStates((prev) => {
        const next = new Map(prev);
        const current = next.get(nodeId);
        let nextState: "started" | "done" | undefined;
        if (!current) {
          nextState = "started";
          next.set(nodeId, "started");
        } else if (current === "started") {
          nextState = "done";
          next.set(nodeId, "done");
        } else {
          nextState = undefined;
          next.delete(nodeId);
        }
        onMarkNode?.(nodeId, nextState);
        return next;
      });
    },
    [roadmap.nodes, onMarkNode],
  );

  const handleFocusNext = useCallback(() => {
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
  }, [roadmap.nodes, nodeStates, placement.nodes]);

  const handleZoomIn = useCallback(() => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom + ZOOM_STEP) }));
  }, []);

  const handleZoomOut = useCallback(() => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom - ZOOM_STEP) }));
  }, []);

  const handleZoomReset = useCallback(() => {
    setCamera({ x: 40, y: 40, zoom: ZOOM_DEFAULT });
  }, []);

  // Keyboard navigation. Attached once: the handler reads the latest values from a ref instead of
  // re-registering on every selection change.
  const keys = useRef({
    placement,
    nodes: roadmap.nodes,
    selectedNodeId,
    handleFocusNext,
    handleOpenNode,
    handleToggleMark,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
  });

  useEffect(() => {
    keys.current = {
      placement,
      nodes: roadmap.nodes,
      selectedNodeId,
      handleFocusNext,
      handleOpenNode,
      handleToggleMark,
      handleZoomIn,
      handleZoomOut,
      handleZoomReset,
    };
  });

  const screenRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, [role='dialog'], [cmdk-root]")) {
        return;
      }

      const k = keys.current;

      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("left", curr, k.placement, k.nodes));
          break;
        case "ArrowRight":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("right", curr, k.placement, k.nodes));
          break;
        case "ArrowUp":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("up", curr, k.placement, k.nodes));
          break;
        case "ArrowDown":
          e.preventDefault();
          setSelectedNodeId((curr) => navigateSelection("down", curr, k.placement, k.nodes));
          break;
        case "Tab": {
          // Tab is how the keyboard moves between controls, so only this screen may take it, and
          // only while something inside it has focus.
          const root = screenRef.current;
          if (root === null || target === null || !root.contains(target)) return;
          e.preventDefault();
          setViewMode((v) => (v === "canvas" ? "list" : "canvas"));
          break;
        }
        case "Enter":
          e.preventDefault();
          if (k.selectedNodeId) {
            k.handleOpenNode(k.selectedNodeId);
          }
          break;
        case "m":
        case "M":
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            k.handleToggleMark(k.selectedNodeId);
          }
          break;
        case "f":
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            k.handleFocusNext();
          }
          break;
        case "c":
          if (!e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            const placed = k.placement.nodes.find((n) => n.id === k.selectedNodeId);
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
          k.handleZoomIn();
          break;
        case "-":
          e.preventDefault();
          k.handleZoomOut();
          break;
        case "0":
          e.preventDefault();
          k.handleZoomReset();
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <section className="view map-screen" aria-label="Roadmap Map" ref={screenRef}>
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
            pulsingNodeIds={pulsingNodeIds}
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
            pulsingNodeIds={pulsingNodeIds}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onOpenNode={handleOpenNode}
            onToggleMark={handleToggleMark}
          />
        )}
      </div>
    </section>
  );
}
