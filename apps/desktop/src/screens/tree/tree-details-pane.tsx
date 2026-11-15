import type { domain } from "@questify/core";
import { Award, CheckCircle2, Circle, Lock, Play, Sparkles, X } from "lucide-react";

export interface TreeDetailsPaneProps {
  readonly node: domain.SkillNodeState;
  readonly onClose: () => void;
  readonly onOpenLesson?: ((courseId: string, lessonId: string) => void) | undefined;
}

export function TreeDetailsPane(props: TreeDetailsPaneProps) {
  const { node, onClose, onOpenLesson } = props;

  const percent = Math.round(node.fraction * 100);

  const handleNextQuest = () => {
    if (node.nextBestQuest && onOpenLesson) {
      onOpenLesson(node.nextBestQuest.courseId, node.nextBestQuest.lessonId);
    }
  };

  return (
    <aside className="tree-details-pane" aria-label="Skill details">
      <div className="tree-details-header">
        <button
          type="button"
          className="tree-tool-btn"
          style={{ position: "absolute", top: 0, right: 0 }}
          onClick={onClose}
          aria-label="Close details"
        >
          <X size={16} />
        </button>

        <span className="tree-details-domain">{node.domain}</span>
        <h2 className="tree-details-title">{node.title}</h2>

        <div className="tree-tier-badge" data-tier={node.tier}>
          {node.locked ? (
            <>
              <Lock size={12} />
              <span>Locked</span>
            </>
          ) : (
            <>
              <Sparkles size={12} />
              <span>{node.tier}</span>
            </>
          )}
        </div>
      </div>

      {node.description ? <p className="tree-details-desc">{node.description}</p> : null}

      <div className="tree-progress-block">
        <div className="tree-progress-row">
          <span>Progress</span>
          <span>
            <strong>{node.xp}</strong> / {node.targetXp} XP ({percent}%)
          </span>
        </div>
        <div className="tree-progress-bar">
          <div
            className="tree-progress-fill"
            data-tier={node.tier}
            style={{ width: `${String(percent)}%` }}
          />
        </div>
      </div>

      {node.parents.length > 0 && node.locked ? (
        <div className="tree-progress-block" style={{ borderStyle: "dashed" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "12px" }}>
            <Lock size={14} />
            <span>Requires Novice tier in at least one prerequisite:</span>
          </div>
          <div style={{ fontSize: "11px", color: "var(--color-muted)", paddingLeft: "20px" }}>
            {node.parents.join(", ")}
          </div>
        </div>
      ) : null}

      {node.lessons.length > 0 ? (
        <div className="tree-lessons-section">
          <h3 className="tree-section-heading">Contributing Quests</h3>
          {node.lessons.map((lesson) => (
            <div
              key={`${lesson.courseId}::${lesson.lessonId}`}
              className="tree-lesson-card"
              role="button"
              tabIndex={0}
              onClick={() => onOpenLesson?.(lesson.courseId, lesson.lessonId)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpenLesson?.(lesson.courseId, lesson.lessonId);
                }
              }}
            >
              <div className="tree-lesson-info">
                {lesson.completed ? (
                  <CheckCircle2 size={14} color="var(--color-success)" />
                ) : (
                  <Circle size={14} color="var(--color-muted)" />
                )}
                <span>{lesson.lessonId}</span>
              </div>
              <span className="tree-lesson-share">{Math.round(lesson.share * 100)}% XP</span>
            </div>
          ))}
        </div>
      ) : null}

      {node.nextBestQuest ? (
        <button type="button" className="tree-cta-btn" onClick={handleNextQuest}>
          <Play size={16} />
          <span>Continue Quest: {node.nextBestQuest.lessonId}</span>
        </button>
      ) : node.tier === "master" ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: 10,
            borderRadius: "var(--radius-md)",
            background: "var(--color-surface2)",
            color: "var(--color-success)",
            fontWeight: 600,
            fontSize: "13px",
            marginTop: "auto",
          }}
        >
          <Award size={16} />
          <span>Skill Mastered</span>
        </div>
      ) : null}
    </aside>
  );
}
