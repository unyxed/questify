import type { domain } from "@questify/core";

export type MapViewMode = "canvas" | "list";

export interface RoadmapStats {
  readonly totalNodes: number;
  readonly completedNodes: number;
  readonly inProgressNodes: number;
  readonly availableNodes: number;
  readonly lockedNodes: number;
  readonly progressPercent: number;
  readonly totalHours: number;
  readonly remainingHours: number;
}

export interface CameraState {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2.0;
export const ZOOM_STEP = 0.25;
export const ZOOM_DEFAULT = 1.0;

/**
 * Computes aggregate stats for a roadmap.
 */
export function computeRoadmapStats(
  nodes: readonly domain.RoadmapNode[],
  nodeStates: ReadonlyMap<string, domain.NodeState>,
): RoadmapStats {
  let completed = 0;
  let inProgress = 0;
  let available = 0;
  let locked = 0;
  let totalHours = 0;
  let remainingHours = 0;

  for (const node of nodes) {
    const state = nodeStates.get(node.id) ?? "locked";
    const hours = node.hours ?? 10; // default estimated hours
    totalHours += hours;

    switch (state) {
      case "done":
        completed++;
        break;
      case "in_progress":
        inProgress++;
        remainingHours += Math.round(hours * 0.5);
        break;
      case "available":
        available++;
        remainingHours += hours;
        break;
      case "locked":
        locked++;
        remainingHours += hours;
        break;
    }
  }

  const total = nodes.length;
  const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    totalNodes: total,
    completedNodes: completed,
    inProgressNodes: inProgress,
    availableNodes: available,
    lockedNodes: locked,
    progressPercent,
    totalHours,
    remainingHours,
  };
}

/**
 * Finds the next available node to focus on.
 */
export function findNextAvailableNode(
  nodes: readonly domain.RoadmapNode[],
  nodeStates: ReadonlyMap<string, domain.NodeState>,
): string | null {
  for (const node of nodes) {
    if (nodeStates.get(node.id) === "available") {
      return node.id;
    }
  }
  for (const node of nodes) {
    if (nodeStates.get(node.id) === "in_progress") {
      return node.id;
    }
  }
  return nodes[0]?.id ?? null;
}

/**
 * Navigates selection along the roadmap graph (docs/spec/roadmap-format.md).
 * - left: a requirement of current node
 * - right: a dependent of current node
 * - up / down: siblings in the same layer
 */
export function navigateSelection(
  direction: "left" | "right" | "up" | "down",
  currentId: string,
  placement: domain.Placement,
  nodes: readonly domain.RoadmapNode[],
): string {
  const nodeMap = new Map<string, domain.RoadmapNode>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  const currentNode = nodeMap.get(currentId);
  const placedCurrent = placement.nodes.find((n) => n.id === currentId);
  if (!currentNode || !placedCurrent) {
    return placement.nodes[0]?.id ?? currentId;
  }

  if (direction === "left") {
    // Navigate to a requirement (left in DAG)
    if (currentNode.requires.length > 0) {
      // Find the requirement closest in order/y
      const reqs = currentNode.requires;
      let bestReq = reqs[0] ?? currentId;
      let minDiff = Infinity;
      for (const req of reqs) {
        const placedReq = placement.nodes.find((n) => n.id === req);
        if (placedReq) {
          const diff = Math.abs(placedReq.y - placedCurrent.y);
          if (diff < minDiff) {
            minDiff = diff;
            bestReq = req;
          }
        }
      }
      return bestReq;
    }
    return currentId;
  }

  if (direction === "right") {
    // Navigate to a dependent (right in DAG)
    const dependents: string[] = [];
    for (const n of nodes) {
      if (n.requires.includes(currentId)) {
        dependents.push(n.id);
      }
    }
    if (dependents.length > 0) {
      let bestDep = dependents[0] ?? currentId;
      let minDiff = Infinity;
      for (const dep of dependents) {
        const placedDep = placement.nodes.find((n) => n.id === dep);
        if (placedDep) {
          const diff = Math.abs(placedDep.y - placedCurrent.y);
          if (diff < minDiff) {
            minDiff = diff;
            bestDep = dep;
          }
        }
      }
      return bestDep;
    }
    return currentId;
  }

  // up or down: siblings in the same layer
  const currentLayerNodes = placement.layers[placedCurrent.layer] ?? [];
  const currentIndex = currentLayerNodes.indexOf(currentId);
  if (currentIndex === -1) return currentId;

  if (direction === "up") {
    const prevId = currentLayerNodes[currentIndex - 1];
    return prevId ?? currentId;
  }

  const nextId = currentLayerNodes[currentIndex + 1];
  return nextId ?? currentId;
}

/**
 * Adjusts camera zoom within bounds.
 */
export function clampZoom(zoom: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
}
