import type { domain } from "@questify/core";
import { Award, Lock, Play, Sparkles } from "lucide-react";

export interface TreeListViewProps {
  readonly snapshot: domain.SkillTreeSnapshot;
  readonly selectedNodeId?: string | undefined;
  readonly searchQuery?: string | undefined;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onOpenLesson?: ((courseId: string, lessonId: string) => void) | undefined;
}

export function TreeListView(props: TreeListViewProps) {
  const { snapshot, selectedNodeId, searchQuery, onSelectNode, onOpenLesson } = props;

  // Filter nodes if search query provided
  const query = (searchQuery ?? "").toLowerCase().trim();

  const grouped = new Map<string, domain.SkillNodeState[]>();
  for (const node of snapshot.nodes.values()) {
    if (query) {
      const match =
        node.title.toLowerCase().includes(query) ||
        node.domain.toLowerCase().includes(query) ||
        node.description.toLowerCase().includes(query);
      if (!match) continue;
    }

    const list = grouped.get(node.domain) ?? [];
    list.push(node);
    grouped.set(node.domain, list);
  }

  if (grouped.size === 0) {
    return (
      <div
        className="tree-list-view"
        style={{ alignItems: "center", justifyContent: "center", color: "var(--color-muted)" }}
      >
        <p>No skills match your filter.</p>
      </div>
    );
  }

  return (
    <div className="tree-list-view" role="region" aria-label="Skill Tree List">
      {[...grouped.entries()].map(([domainName, nodes]) => (
        <section key={domainName} className="tree-domain-group">
          <h3 className="tree-domain-heading">{domainName}</h3>
          <div className="tree-domain-grid">
            {nodes.map((node) => {
              const isSelected = selectedNodeId === node.id;
              const percent = Math.round(node.fraction * 100);

              return (
                <div
                  key={node.id}
                  className={`tree-item-card ${isSelected ? "selected" : ""} ${
                    node.locked ? "locked" : ""
                  }`}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelectNode(node.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectNode(node.id);
                    }
                  }}
                  aria-label={`${node.title}, ${node.tier} tier, ${String(percent)}% progress`}
                >
                  <div className="tree-item-card-top">
                    <h4 className="tree-item-title">{node.title}</h4>
                    <div className="tree-tier-badge" data-tier={node.tier}>
                      {node.locked ? (
                        <>
                          <Lock size={11} />
                          <span>Locked</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={11} />
                          <span>{node.tier}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="tree-progress-bar">
                    <div
                      className="tree-progress-fill"
                      data-tier={node.tier}
                      style={{ width: `${String(percent)}%` }}
                    />
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "11px",
                      color: "var(--color-muted)",
                    }}
                  >
                    <span>
                      {node.xp} / {node.targetXp} XP
                    </span>
                    {node.nextBestQuest ? (
                      <button
                        type="button"
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--color-accent)",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          fontWeight: 600,
                          padding: 0,
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (node.nextBestQuest && onOpenLesson) {
                            onOpenLesson(node.nextBestQuest.courseId, node.nextBestQuest.lessonId);
                          }
                        }}
                      >
                        <Play size={11} />
                        <span>{node.nextBestQuest.lessonId}</span>
                      </button>
                    ) : node.tier === "master" ? (
                      <span
                        style={{
                          color: "var(--color-success)",
                          display: "flex",
                          alignItems: "center",
                          gap: 3,
                        }}
                      >
                        <Award size={12} /> Mastered
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
