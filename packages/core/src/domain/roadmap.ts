export type NodeKind = "course" | "lesson" | "skill" | "milestone";

export interface RoadmapNode {
  readonly id: string;
  readonly title: string;
  readonly kind: NodeKind;
  readonly ref?: string | undefined;
  readonly requires: readonly string[];
  readonly lane?: string | undefined;
  readonly group?: string | undefined;
  readonly hours?: number | undefined;
}

export interface RoadmapGraph {
  readonly format_version: 1;
  readonly id: string;
  readonly title: string;
  readonly goal: string;
  readonly nodes: readonly RoadmapNode[];
}

export type RoadmapFile = RoadmapGraph;

export type RoadmapRuleId = "R001" | "R002" | "R003" | "R004" | "R005" | "R006" | "R007" | "R008";

export interface RoadmapFinding {
  readonly rule: RoadmapRuleId;
  readonly severity: "error" | "warning";
  readonly field: string | null;
  readonly message: string;
}

export interface RoadmapValidationResult {
  readonly valid: boolean;
  readonly findings: readonly RoadmapFinding[];
  readonly cycle?: readonly string[] | undefined;
}

export type NodeState = "locked" | "available" | "in_progress" | "done";

export interface RoadmapProgressContext {
  readonly isCourseCompleted?: ((courseId: string) => boolean) | undefined;
  readonly courseCompletedLessons?: ((courseId: string) => number) | undefined;
  readonly isLessonCompleted?: ((courseId: string, lessonId: string) => boolean) | undefined;
  readonly markedNodeStates?: ReadonlyMap<string, "started" | "done"> | undefined;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Finds a directed dependency cycle in roadmap nodes using deterministic DFS.
 * Returns the cycle path as node IDs (e.g. `["a", "b", "c", "a"]`) or null if acyclic.
 */
export function findCycle(nodes: readonly RoadmapNode[]): readonly string[] | null {
  const nodeMap = new Map<string, RoadmapNode>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
  }

  // Deterministic exploration order
  const sortedIds = [...nodeMap.keys()].sort();
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const pathStack: string[] = [];

  function dfs(currentId: string): readonly string[] | null {
    visited.add(currentId);
    inStack.add(currentId);
    pathStack.push(currentId);

    const node = nodeMap.get(currentId);
    if (node) {
      // Sort dependencies deterministically
      const sortedRequires = [...node.requires].sort();
      for (const reqId of sortedRequires) {
        if (inStack.has(reqId)) {
          // Cycle found!
          const startIndex = pathStack.indexOf(reqId);
          if (startIndex !== -1) {
            return [...pathStack.slice(startIndex), reqId];
          }
          return [reqId, currentId, reqId];
        }

        if (!visited.has(reqId) && nodeMap.has(reqId)) {
          const cycle = dfs(reqId);
          if (cycle !== null) return cycle;
        }
      }
    }

    pathStack.pop();
    inStack.delete(currentId);
    return null;
  }

  for (const id of sortedIds) {
    if (!visited.has(id)) {
      const cycle = dfs(id);
      if (cycle !== null) return cycle;
    }
  }

  return null;
}

/**
 * Finds a cycle in group hierarchies if nodes reference groups that contain other groups.
 */
export function findGroupCycle(nodes: readonly RoadmapNode[]): readonly string[] | null {
  const groupMap = new Map<string, string>();
  for (const node of nodes) {
    if (node.group !== undefined) {
      groupMap.set(node.id, node.group);
    }
  }

  const sortedIds = [...groupMap.keys()].sort();
  for (const id of sortedIds) {
    const visited = new Set<string>();
    const path = [id];
    let curr = id;

    while (groupMap.has(curr)) {
      visited.add(curr);
      const next = groupMap.get(curr);
      if (next === undefined) break;
      path.push(next);
      if (path[0] === next || visited.has(next)) {
        return path;
      }
      curr = next;
    }
  }

  return null;
}

/**
 * Validates a roadmap against R001-R008 rules (docs/spec/roadmap-format.md).
 */
export function validateRoadmap(roadmap: RoadmapFile): RoadmapValidationResult {
  const findings: RoadmapFinding[] = [];

  // R001: Supported format_version, id slug, title, goal
  const rawFormatVersion = (roadmap as { format_version?: number }).format_version;
  if (rawFormatVersion !== 1) {
    findings.push({
      rule: "R001",
      severity: "error",
      field: "format_version",
      message: `unsupported format_version ${String(rawFormatVersion)}; expected 1`,
    });
  }
  if (!roadmap.id || !SLUG_REGEX.test(roadmap.id)) {
    findings.push({
      rule: "R001",
      severity: "error",
      field: "id",
      message: `id '${roadmap.id}' must be a lowercase slug (e.g. 'gpu-engineer')`,
    });
  }
  if (!roadmap.title || roadmap.title.trim().length === 0) {
    findings.push({
      rule: "R001",
      severity: "error",
      field: "title",
      message: "title must not be empty",
    });
  }
  if (!roadmap.goal || roadmap.goal.trim().length === 0) {
    findings.push({
      rule: "R001",
      severity: "error",
      field: "goal",
      message: "goal must not be empty",
    });
  }

  // R005: At most 200 nodes (render budget)
  if (roadmap.nodes.length > 200) {
    findings.push({
      rule: "R005",
      severity: "error",
      field: "nodes",
      message: `roadmap has ${String(roadmap.nodes.length)} nodes, exceeding maximum limit of 200`,
    });
  }

  // R002: Unique node ids and valid requires references
  const seenIds = new Set<string>();
  const duplicateIds = new Set<string>();

  for (const node of roadmap.nodes) {
    if (seenIds.has(node.id)) {
      duplicateIds.add(node.id);
      findings.push({
        rule: "R002",
        severity: "error",
        field: `nodes.${node.id}`,
        message: `duplicate node id '${node.id}'`,
      });
    }
    seenIds.add(node.id);
  }

  for (const node of roadmap.nodes) {
    for (const req of node.requires) {
      if (req === node.id) {
        findings.push({
          rule: "R002",
          severity: "error",
          field: `nodes.${node.id}.requires`,
          message: `node '${node.id}' cannot require itself`,
        });
      } else if (!seenIds.has(req)) {
        findings.push({
          rule: "R002",
          severity: "error",
          field: `nodes.${node.id}.requires`,
          message: `node '${node.id}' requires non-existent node '${req}'`,
        });
      }
    }

    // R004: course and lesson nodes must have a ref
    if (node.kind === "course" || node.kind === "lesson") {
      if (!node.ref || node.ref.trim().length === 0) {
        findings.push({
          rule: "R004",
          severity: "error",
          field: `nodes.${node.id}.ref`,
          message: `node '${node.id}' of kind '${node.kind}' requires a non-empty 'ref'`,
        });
      }
    }

    // R006: lane and group must be slugs
    if (node.lane !== undefined && !SLUG_REGEX.test(node.lane)) {
      findings.push({
        rule: "R006",
        severity: "error",
        field: `nodes.${node.id}.lane`,
        message: `lane '${node.lane}' on node '${node.id}' must be a valid slug`,
      });
    }
    if (node.group !== undefined && !SLUG_REGEX.test(node.group)) {
      findings.push({
        rule: "R006",
        severity: "error",
        field: `nodes.${node.id}.group`,
        message: `group '${node.group}' on node '${node.id}' must be a valid slug`,
      });
    }

    // R008: hours must be positive if specified
    if (node.hours !== undefined && (node.hours <= 0 || !Number.isFinite(node.hours))) {
      findings.push({
        rule: "R008",
        severity: "error",
        field: `nodes.${node.id}.hours`,
        message: `hours on node '${node.id}' must be a positive number`,
      });
    }
  }

  // R007: Group cycles check
  const groupCycle = findGroupCycle(roadmap.nodes);
  if (groupCycle !== null && groupCycle[0] !== undefined) {
    findings.push({
      rule: "R007",
      severity: "error",
      field: `nodes.${groupCycle[0]}.group`,
      message: `group cycle detected: ${groupCycle.join(" -> ")}`,
    });
  }

  // R003: Acyclic graph check
  const cycle = findCycle(roadmap.nodes);
  if (cycle !== null && cycle[0] !== undefined) {
    findings.push({
      rule: "R003",
      severity: "error",
      field: `nodes.${cycle[0]}`,
      message: `cycle detected: ${cycle.join(" -> ")}`,
    });
  }

  return {
    valid: findings.length === 0,
    findings,
    cycle: cycle ?? undefined,
  };
}

/**
 * Produces a topological ordering (dependencies before dependents).
 * Returns null if the graph contains a cycle.
 */
export function topologicalSort(nodes: readonly RoadmapNode[]): readonly RoadmapNode[] | null {
  const nodeMap = new Map<string, RoadmapNode>();
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    inDegree.set(node.id, 0);
    dependents.set(node.id, []);
  }

  for (const node of nodes) {
    for (const req of node.requires) {
      if (nodeMap.has(req)) {
        // req must precede node
        inDegree.set(node.id, (inDegree.get(node.id) ?? 0) + 1);
        dependents.get(req)?.push(node.id);
      }
    }
  }

  // Priority queue / sorted queue for deterministic ordering
  const ready: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      ready.push(id);
    }
  }
  ready.sort();

  const sorted: RoadmapNode[] = [];
  while (ready.length > 0) {
    const nextId = ready.shift();
    if (nextId === undefined) break;
    const node = nodeMap.get(nextId);
    if (node) sorted.push(node);

    const deps = dependents.get(nextId) ?? [];
    for (const depId of deps) {
      const currentDeg = inDegree.get(depId) ?? 1;
      const newDeg = currentDeg - 1;
      inDegree.set(depId, newDeg);
      if (newDeg === 0) {
        ready.push(depId);
        ready.sort();
      }
    }
  }

  if (sorted.length !== nodes.length) {
    return null; // Cycle detected
  }

  return sorted;
}

/**
 * Resolves the derived state of a roadmap node (docs/spec/roadmap-format.md).
 * - `locked`: at least one requirement is not `done`.
 * - `available`: all requirements done, nothing started.
 * - `in_progress`: some progress (course: 1+ lessons; skill/milestone: marked started).
 * - `done`: course all lessons done; lesson completed; skill/milestone marked done.
 */
export function resolveNodeState(
  nodeId: string,
  roadmap: RoadmapFile,
  context: RoadmapProgressContext,
): NodeState {
  const nodeMap = new Map<string, RoadmapNode>();
  for (const n of roadmap.nodes) {
    nodeMap.set(n.id, n);
  }

  const target = nodeMap.get(nodeId);
  if (!target) return "locked";

  // Check requirements first (recursive state resolution with cycle protection)
  const resolving = new Set<string>();

  function isNodeDone(id: string): boolean {
    if (resolving.has(id)) return false;
    resolving.add(id);

    const current = nodeMap.get(id);
    if (!current) {
      resolving.delete(id);
      return false;
    }

    // A node cannot be done if its prerequisites aren't done
    for (const req of current.requires) {
      if (!isNodeDone(req)) {
        resolving.delete(id);
        return false;
      }
    }

    let done: boolean;
    if (current.kind === "course") {
      done = context.isCourseCompleted?.(current.ref ?? "") ?? false;
    } else if (current.kind === "lesson") {
      const [courseId, lessonId] = (current.ref ?? "").split("/");
      done =
        courseId && lessonId ? (context.isLessonCompleted?.(courseId, lessonId) ?? false) : false;
    } else {
      done = context.markedNodeStates?.get(current.id) === "done";
    }

    resolving.delete(id);
    return done;
  }

  // Check if all prerequisites of target are done
  for (const req of target.requires) {
    if (!isNodeDone(req)) {
      return "locked";
    }
  }

  // Target prerequisites are all done, check target's own progress
  if (target.kind === "course") {
    if (context.isCourseCompleted?.(target.ref ?? "")) {
      return "done";
    }
    const completedLessons = context.courseCompletedLessons?.(target.ref ?? "") ?? 0;
    if (completedLessons > 0) {
      return "in_progress";
    }
    return "available";
  }

  if (target.kind === "lesson") {
    const [courseId, lessonId] = (target.ref ?? "").split("/");
    if (courseId && lessonId && context.isLessonCompleted?.(courseId, lessonId)) {
      return "done";
    }
    return "available";
  }

  // skill or milestone
  const marked = context.markedNodeStates?.get(target.id);
  if (marked === "done") return "done";
  if (marked === "started") return "in_progress";
  return "available";
}
