import { domain, type app } from "@questify/core";
import { GitFork, List, Maximize2, Network, Play, Search, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useProgress, useServices } from "../../shell/context";
import { useLoadedCourses } from "../use-loaded-courses";
import { TreeCanvas } from "./tree-canvas";
import { TreeDetailsPane } from "./tree-details-pane";
import { TreeListView } from "./tree-list-view";
import {
  clampZoom,
  computeTreeStats,
  findNextRecommendedSkill,
  ZOOM_DEFAULT,
  ZOOM_STEP,
  type CameraState,
  type TreeViewMode,
} from "./tree-model";
import "./tree.css";

export interface TreeScreenProps {
  readonly courses?: readonly app.LoadedCourse[] | undefined;
  readonly onOpenLesson?: ((courseId: string, lessonId: string) => void) | undefined;
  readonly onOpenCourse?: ((courseId: string) => void) | undefined;
}

export function TreeScreen(props: TreeScreenProps) {
  const { onOpenLesson } = props;
  const services = useServices();
  const progressSnapshot = useProgress();
  const loadedCoursesResult = useLoadedCourses(services.libraryController);

  const availableCourses = useMemo(() => {
    if (props.courses) return props.courses;
    return loadedCoursesResult.state === "ready" ? loadedCoursesResult.courses : [];
  }, [props.courses, loadedCoursesResult]);

  // Merge skill definitions from all courses
  const mergedRegistry = useMemo(() => {
    const coursesSkills = availableCourses.map((c) => ({
      courseId: c.course.id,
      skills: c.skills?.skills ?? [],
    }));
    return domain.mergeSkillRegistries(coursesSkills);
  }, [availableCourses]);

  // Extract lesson skill bindings
  const lessonBindings = useMemo(() => {
    const list: domain.LessonSkillBinding[] = [];
    for (const c of availableCourses) {
      for (const l of c.lessons) {
        if (l.lesson && l.lesson.skills.length > 0) {
          list.push({
            courseId: c.course.id,
            lessonId: l.lesson.id,
            skills: l.lesson.skills,
          });
        }
      }
    }
    return list;
  }, [availableCourses]);

  // Project skill tree snapshot from progress events / snapshot
  const snapshot = useMemo(() => {
    return domain.projectSkillTree(mergedRegistry.skills, lessonBindings, progressSnapshot);
  }, [mergedRegistry, lessonBindings, progressSnapshot]);

  const stats = useMemo(() => computeTreeStats(snapshot), [snapshot]);

  // State
  const [viewMode, setViewMode] = useState<TreeViewMode>("canvas");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [camera, setCamera] = useState<CameraState>({ x: 40, y: 40, zoom: ZOOM_DEFAULT });
  const [pulsingNodeIds, setPulsingNodeIds] = useState<ReadonlySet<string>>(new Set());

  // Track tier changes to trigger M9.3 tier-up burst effect
  useEffect(() => {
    if (snapshot.tierEvents.length > 0) {
      const recentSkillIds = new Set(snapshot.tierEvents.slice(-3).map((e) => e.skillId));
      const animTimer = setTimeout(() => {
        setPulsingNodeIds(recentSkillIds);
      }, 0);
      const clearTimer = setTimeout(() => {
        setPulsingNodeIds(new Set());
      }, 1500);
      return () => {
        clearTimeout(animTimer);
        clearTimeout(clearTimer);
      };
    }
  }, [snapshot.tierEvents]);

  // Controls
  const handleZoomIn = () => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom + ZOOM_STEP) }));
  };

  const handleZoomOut = () => {
    setCamera((c) => ({ ...c, zoom: clampZoom(c.zoom - ZOOM_STEP) }));
  };

  const handleResetCamera = () => {
    setCamera({ x: 40, y: 40, zoom: ZOOM_DEFAULT });
  };

  const handleNextRecommended = () => {
    const nextNode = findNextRecommendedSkill(snapshot.nodes);
    if (nextNode) {
      setSelectedNodeId(nextNode.id);
      if (nextNode.nextBestQuest && onOpenLesson) {
        onOpenLesson(nextNode.nextBestQuest.courseId, nextNode.nextBestQuest.lessonId);
      }
    }
  };

  const selectedNode = selectedNodeId ? snapshot.nodes.get(selectedNodeId) : null;

  return (
    <div className="tree-screen" data-testid="skill-tree-screen">
      <header className="tree-header">
        <div className="tree-header-info">
          <div className="tree-title-row">
            <h1 className="tree-title">Skill Tree</h1>
            <div className="tree-stats-pill">
              <GitFork size={12} />
              <span>
                <strong>{stats.unlockedSkills}</strong> / {stats.totalSkills} Unlocked ·{" "}
                <strong>{stats.masteredSkills}</strong> Mastered · {stats.completionPercent}%
              </span>
            </div>
          </div>
          <p className="tree-subtitle">Abilities and techniques mastered through your quests</p>
        </div>

        <div className="tree-toolbar">
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <Search
              size={13}
              style={{
                position: "absolute",
                left: 8,
                color: "var(--color-muted)",
                pointerEvents: "none",
              }}
            />
            <input
              type="text"
              className="tree-search-input"
              placeholder="Filter skills..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              style={{ paddingLeft: "26px" }}
              aria-label="Filter skills"
            />
          </div>

          <div style={{ display: "flex", gap: 2 }}>
            <button
              type="button"
              className={`tree-tool-btn ${viewMode === "canvas" ? "active" : ""}`}
              onClick={() => {
                setViewMode("canvas");
              }}
              title="Graph canvas view"
              aria-label="Graph canvas view"
            >
              <Network size={15} />
            </button>
            <button
              type="button"
              className={`tree-tool-btn ${viewMode === "list" ? "active" : ""}`}
              onClick={() => {
                setViewMode("list");
              }}
              title="List view"
              aria-label="List view"
            >
              <List size={15} />
            </button>
          </div>

          {viewMode === "canvas" ? (
            <div style={{ display: "flex", gap: 2 }}>
              <button
                type="button"
                className="tree-tool-btn"
                onClick={handleZoomIn}
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn size={15} />
              </button>
              <button
                type="button"
                className="tree-tool-btn"
                onClick={handleZoomOut}
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut size={15} />
              </button>
              <button
                type="button"
                className="tree-tool-btn"
                onClick={handleResetCamera}
                title="Reset zoom"
                aria-label="Reset zoom"
              >
                <Maximize2 size={15} />
              </button>
            </div>
          ) : null}

          <button
            type="button"
            className="tree-next-quest-btn"
            onClick={handleNextRecommended}
            title="Jump to the next incomplete lesson advancing an unlocked skill"
          >
            <Play size={13} fill="currentColor" />
            <span>Next Quest</span>
          </button>
        </div>
      </header>

      <div className="tree-body">
        <div className="tree-viewport">
          {viewMode === "canvas" ? (
            <TreeCanvas
              snapshot={snapshot}
              selectedNodeId={selectedNodeId ?? undefined}
              pulsingNodeIds={pulsingNodeIds}
              camera={camera}
              onSelectNode={setSelectedNodeId}
              onOpenLesson={onOpenLesson}
              onCameraChange={setCamera}
            />
          ) : (
            <TreeListView
              snapshot={snapshot}
              selectedNodeId={selectedNodeId ?? undefined}
              searchQuery={searchQuery}
              onSelectNode={setSelectedNodeId}
              onOpenLesson={onOpenLesson}
            />
          )}
        </div>

        {selectedNode ? (
          <TreeDetailsPane
            node={selectedNode}
            onClose={() => {
              setSelectedNodeId(null);
            }}
            onOpenLesson={onOpenLesson}
          />
        ) : null}
      </div>
    </div>
  );
}
