import type { domain } from "@questify/core";
import { CheckCircle2, Clock, Lock, Play } from "lucide-react";
import type { ReactNode } from "react";

export interface MapListViewProps {
  readonly nodes: readonly domain.RoadmapNode[];
  readonly nodeStates: ReadonlyMap<string, domain.NodeState>;
  readonly selectedNodeId: string;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onOpenNode: (nodeId: string) => void;
}

function StateIcon({ state }: { state: domain.NodeState }): ReactNode {
  switch (state) {
    case "done":
      return <CheckCircle2 size={16} className="node-state-icon done" aria-label="Completed" />;
    case "in_progress":
      return <Clock size={16} className="node-state-icon in-progress" aria-label="In Progress" />;
    case "available":
      return <Play size={16} className="node-state-icon available" aria-label="Available" />;
    case "locked":
    default:
      return <Lock size={16} className="node-state-icon locked" aria-label="Locked" />;
  }
}

export function MapListView(props: MapListViewProps) {
  const { nodes, nodeStates, selectedNodeId, onSelectNode, onOpenNode } = props;

  // Group nodes by lane (or 'General' if no lane)
  const laneGroups = new Map<string, domain.RoadmapNode[]>();
  for (const node of nodes) {
    const laneName = node.lane ? node.lane.replace(/-/g, " ") : "general";
    const group = laneGroups.get(laneName) ?? [];
    group.push(node);
    laneGroups.set(laneName, group);
  }

  return (
    <div className="map-list-view" role="region" aria-label="Roadmap nodes list">
      {[...laneGroups.entries()].map(([lane, groupNodes]) => (
        <div key={lane} className="map-list-lane-group">
          <h3 className="map-list-lane-title">{lane.toUpperCase()}</h3>
          <ul className="map-node-items" role="list">
            {groupNodes.map((node) => {
              const state = nodeStates.get(node.id) ?? "locked";
              const isSelected = node.id === selectedNodeId;

              return (
                <li
                  key={node.id}
                  className={`map-node-item state-${state} ${isSelected ? "selected" : ""}`}
                  tabIndex={0}
                  onClick={() => {
                    onSelectNode(node.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      onOpenNode(node.id);
                    }
                  }}
                  aria-selected={isSelected}
                  role="button"
                >
                  <div className="node-item-main">
                    <StateIcon state={state} />
                    <div className="node-item-info">
                      <div className="node-item-header">
                        <span className="node-item-title">{node.title}</span>
                        <span className="node-kind-badge">{node.kind}</span>
                        {node.hours !== undefined && (
                          <span className="node-hours-badge">{String(node.hours)} h</span>
                        )}
                      </div>
                      {node.requires.length > 0 && (
                        <div className="node-item-requires">
                          Requires: {node.requires.join(", ")}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="node-item-actions">
                    {(node.kind === "course" || node.kind === "lesson") && (
                      <button
                        type="button"
                        className="node-action-button"
                        disabled={state === "locked"}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenNode(node.id);
                        }}
                      >
                        {state === "done" ? "Review" : "Open"}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
