import type { RoadmapGraph, RoadmapNode } from "./roadmap";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface PlacedNode {
  readonly id: string;
  readonly layer: number;
  readonly order: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly lane?: string | undefined;
  readonly group?: string | undefined;
}

export interface PlacedEdge {
  readonly from: string;
  readonly to: string;
  readonly points: readonly Point[];
}

export interface PlacedLane {
  readonly lane: string;
  readonly y: number;
  readonly height: number;
}

export interface Placement {
  readonly nodes: readonly PlacedNode[];
  readonly edges: readonly PlacedEdge[];
  readonly lanes: readonly PlacedLane[];
  readonly width: number;
  readonly height: number;
  readonly layers: readonly (readonly string[])[];
  readonly lines: readonly string[];
  readonly renderText: () => string;
}

export interface LayoutOptions {
  readonly boxWidth?: number | undefined; // default 22
  readonly boxHeight?: number | undefined; // default 3
  readonly rowGap?: number | undefined; // default 1
  readonly colGutter?: number | undefined; // default 6
}

const DEFAULT_BOX_WIDTH = 22;
const DEFAULT_BOX_HEIGHT = 3;
const DEFAULT_ROW_GAP = 1;
const DEFAULT_COL_GUTTER = 6;

// Bitmask constants for Unicode box-drawing
const DIR_UP = 1;
const DIR_RIGHT = 2;
const DIR_DOWN = 4;
const DIR_LEFT = 8;

const MASK_TO_CHAR: Record<number, string> = {
  0: " ",
  [DIR_RIGHT | DIR_LEFT]: "─",
  [DIR_UP | DIR_DOWN]: "│",
  [DIR_RIGHT | DIR_DOWN]: "┌",
  [DIR_LEFT | DIR_DOWN]: "┐",
  [DIR_RIGHT | DIR_UP]: "└",
  [DIR_LEFT | DIR_UP]: "┘",
  [DIR_UP | DIR_DOWN | DIR_RIGHT]: "├",
  [DIR_UP | DIR_DOWN | DIR_LEFT]: "┤",
  [DIR_RIGHT | DIR_DOWN | DIR_LEFT]: "┬",
  [DIR_RIGHT | DIR_UP | DIR_LEFT]: "┴",
  [DIR_UP | DIR_RIGHT | DIR_DOWN | DIR_LEFT]: "┼",
};

const CHAR_TO_MASK: Record<string, number> = {
  "─": DIR_RIGHT | DIR_LEFT,
  "│": DIR_UP | DIR_DOWN,
  "┌": DIR_RIGHT | DIR_DOWN,
  "┐": DIR_LEFT | DIR_DOWN,
  "└": DIR_RIGHT | DIR_UP,
  "┘": DIR_LEFT | DIR_UP,
  "├": DIR_UP | DIR_DOWN | DIR_RIGHT,
  "┤": DIR_UP | DIR_DOWN | DIR_LEFT,
  "┬": DIR_RIGHT | DIR_DOWN | DIR_LEFT,
  "┴": DIR_RIGHT | DIR_UP | DIR_LEFT,
  "┼": DIR_UP | DIR_RIGHT | DIR_DOWN | DIR_LEFT,
};

function mergeBoxChar(existing: string, incoming: string): string {
  const maskA = CHAR_TO_MASK[existing] ?? 0;
  const maskB = CHAR_TO_MASK[incoming] ?? 0;
  const combined = maskA | maskB;
  return MASK_TO_CHAR[combined] ?? incoming;
}

/**
 * Truncates and pads a node title to fit within a node box row.
 */
function formatNodeTitle(title: string, innerWidth: number): string {
  const clean = title.trim();
  if (clean.length > innerWidth) {
    if (innerWidth <= 3) return clean.slice(0, innerWidth);
    return clean.slice(0, innerWidth - 3) + "...";
  }
  return clean.padEnd(innerWidth, " ");
}

/**
 * Computes the layer (column index) for each node as the longest path from any root.
 */
export function computeLayers(nodes: readonly RoadmapNode[]): Map<string, number> {
  const layers = new Map<string, number>();
  const nodeMap = new Map<string, RoadmapNode>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  function getLayer(id: string): number {
    if (layers.has(id)) return layers.get(id) ?? 0;
    const node = nodeMap.get(id);
    if (!node || node.requires.length === 0) {
      layers.set(id, 0);
      return 0;
    }
    let maxReqLayer = -1;
    for (const req of node.requires) {
      if (nodeMap.has(req)) {
        maxReqLayer = Math.max(maxReqLayer, getLayer(req));
      }
    }
    const computed = maxReqLayer + 1;
    layers.set(id, computed);
    return computed;
  }

  for (const node of nodes) {
    getLayer(node.id);
  }
  return layers;
}

/**
 * Orders nodes within layers using barycenter sweeps with deterministic tie-breaking.
 */
export function orderLayers(
  nodes: readonly RoadmapNode[],
  layerAssignment: ReadonlyMap<string, number>,
): string[][] {
  const nodeMap = new Map<string, RoadmapNode>();
  for (const n of nodes) {
    nodeMap.set(n.id, n);
  }

  // Determine number of layers
  let maxLayer = 0;
  for (const l of layerAssignment.values()) {
    if (l > maxLayer) maxLayer = l;
  }

  const layers: string[][] = Array.from({ length: maxLayer + 1 }, () => []);
  for (const node of nodes) {
    const l = layerAssignment.get(node.id) ?? 0;
    layers[l]?.push(node.id);
  }

  // Initial sort: by lane (if present) then by id alphabetically
  for (const layer of layers) {
    layer.sort((a, b) => {
      const nodeA = nodeMap.get(a);
      const nodeB = nodeMap.get(b);
      const laneA = nodeA?.lane ?? "";
      const laneB = nodeB?.lane ?? "";
      if (laneA !== laneB) return laneA.localeCompare(laneB);
      return a.localeCompare(b);
    });
  }

  // 4 sweeps of barycenter crossing reduction (forward, backward, forward, backward)
  const SWEEPS = 4;
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    const isForward = sweep % 2 === 0;

    if (isForward) {
      // Forward sweep: layers 1 to maxLayer
      for (let l = 1; l <= maxLayer; l++) {
        const currentLayer = layers[l];
        if (!currentLayer) continue;

        const prevLayer = layers[l - 1] ?? [];
        const prevPosMap = new Map<string, number>();
        prevLayer.forEach((id, idx) => prevPosMap.set(id, idx));

        currentLayer.sort((a, b) => {
          const nodeA = nodeMap.get(a);
          const nodeB = nodeMap.get(b);
          const laneA = nodeA?.lane ?? "";
          const laneB = nodeB?.lane ?? "";
          if (laneA !== laneB) return laneA.localeCompare(laneB);

          // Barycenter calculation from requirements
          const baryA = computeBarycenter(nodeA?.requires ?? [], prevPosMap);
          const baryB = computeBarycenter(nodeB?.requires ?? [], prevPosMap);

          if (baryA !== baryB) return baryA - baryB;
          return a.localeCompare(b);
        });
      }
    } else {
      // Backward sweep: layers maxLayer - 1 down to 0
      for (let l = maxLayer - 1; l >= 0; l--) {
        const currentLayer = layers[l];
        if (!currentLayer) continue;

        const nextLayer = layers[l + 1] ?? [];
        const nextPosMap = new Map<string, number>();
        nextLayer.forEach((id, idx) => nextPosMap.set(id, idx));

        currentLayer.sort((a, b) => {
          const nodeA = nodeMap.get(a);
          const nodeB = nodeMap.get(b);
          const laneA = nodeA?.lane ?? "";
          const laneB = nodeB?.lane ?? "";
          if (laneA !== laneB) return laneA.localeCompare(laneB);

          // Barycenter calculation from dependents
          const depsA = getDependents(a, nodes);
          const depsB = getDependents(b, nodes);
          const baryA = computeBarycenter(depsA, nextPosMap);
          const baryB = computeBarycenter(depsB, nextPosMap);

          if (baryA !== baryB) return baryA - baryB;
          return a.localeCompare(b);
        });
      }
    }
  }

  return layers;
}

function computeBarycenter(
  neighbors: readonly string[],
  posMap: ReadonlyMap<string, number>,
): number {
  let sum = 0;
  let count = 0;
  for (const n of neighbors) {
    const pos = posMap.get(n);
    if (pos !== undefined) {
      sum += pos;
      count++;
    }
  }
  return count > 0 ? sum / count : 0;
}

function getDependents(nodeId: string, nodes: readonly RoadmapNode[]): string[] {
  const deps: string[] = [];
  for (const n of nodes) {
    if (n.requires.includes(nodeId)) {
      deps.push(n.id);
    }
  }
  return deps;
}

/**
 * Pure layout function: maps a roadmap graph to node boxes, edges, and a cell grid (docs/spec/roadmap-format.md).
 */
export function layout(roadmap: RoadmapGraph, options: LayoutOptions = {}): Placement {
  const boxWidth = options.boxWidth ?? DEFAULT_BOX_WIDTH;
  const boxHeight = options.boxHeight ?? DEFAULT_BOX_HEIGHT;
  const rowGap = options.rowGap ?? DEFAULT_ROW_GAP;
  const colGutter = options.colGutter ?? DEFAULT_COL_GUTTER;

  const nodeMap = new Map<string, RoadmapNode>();
  for (const n of roadmap.nodes) {
    nodeMap.set(n.id, n);
  }

  if (roadmap.nodes.length === 0) {
    return {
      nodes: [],
      edges: [],
      lanes: [],
      width: 0,
      height: 0,
      layers: [],
      lines: [],
      renderText: () => "",
    };
  }

  const layerMap = computeLayers(roadmap.nodes);
  const layers = orderLayers(roadmap.nodes, layerMap);

  // Maximum number of nodes in any single layer determines total grid rows
  let maxNodesInLayer = 0;
  for (const layer of layers) {
    if (layer.length > maxNodesInLayer) maxNodesInLayer = layer.length;
  }

  const totalGridRows = Math.max(1, maxNodesInLayer * boxHeight + (maxNodesInLayer - 1) * rowGap);
  const totalGridCols = Math.max(
    1,
    layers.length * boxWidth + Math.max(0, layers.length - 1) * colGutter,
  );

  const placedNodes: PlacedNode[] = [];
  const placedNodeMap = new Map<string, PlacedNode>();

  // Place nodes on grid
  layers.forEach((layer, layerIdx) => {
    const x = layerIdx * (boxWidth + colGutter);
    layer.forEach((nodeId, order) => {
      const y = order * (boxHeight + rowGap);
      const node = nodeMap.get(nodeId);
      const placed: PlacedNode = {
        id: nodeId,
        layer: layerIdx,
        order,
        x,
        y,
        width: boxWidth,
        height: boxHeight,
        lane: node?.lane,
        group: node?.group,
      };
      placedNodes.push(placed);
      placedNodeMap.set(nodeId, placed);
    });
  });

  // Collect placed lanes
  const laneMap = new Map<string, { minY: number; maxY: number }>();
  for (const p of placedNodes) {
    if (p.lane) {
      const curr = laneMap.get(p.lane);
      if (!curr) {
        laneMap.set(p.lane, { minY: p.y, maxY: p.y + p.height });
      } else {
        laneMap.set(p.lane, {
          minY: Math.min(curr.minY, p.y),
          maxY: Math.max(curr.maxY, p.y + p.height),
        });
      }
    }
  }

  const placedLanes: PlacedLane[] = [];
  for (const [lane, range] of laneMap.entries()) {
    placedLanes.push({
      lane,
      y: range.minY,
      height: range.maxY - range.minY,
    });
  }
  placedLanes.sort((a, b) => a.y - b.y || a.lane.localeCompare(b.lane));

  // Initialize character grid (2D array of spaces)
  const grid: string[][] = Array.from({ length: totalGridRows }, () =>
    Array.from({ length: totalGridCols }, () => " "),
  );

  function setChar(row: number, col: number, char: string, merge = false) {
    if (row >= 0 && row < totalGridRows && col >= 0 && col < totalGridCols) {
      const rowArr = grid[row];
      if (rowArr) {
        const existing = rowArr[col] ?? " ";
        rowArr[col] = merge && existing !== " " ? mergeBoxChar(existing, char) : char;
      }
    }
  }

  // Draw node boxes onto character grid
  for (const p of placedNodes) {
    const node = nodeMap.get(p.id);
    const title = node?.title ?? p.id;
    const innerWidth = p.width - 4; // 2 chars on each side: "│ " and " │"

    // Top border: ┌───...───┐
    setChar(p.y, p.x, "┌");
    for (let c = 1; c < p.width - 1; c++) {
      setChar(p.y, p.x + c, "─");
    }
    setChar(p.y, p.x + p.width - 1, "┐");

    // Middle row: │ Title │
    const titleLine = formatNodeTitle(title, innerWidth);
    setChar(p.y + 1, p.x, "│");
    setChar(p.y + 1, p.x + 1, " ");
    for (let c = 0; c < innerWidth; c++) {
      setChar(p.y + 1, p.x + 2 + c, titleLine[c] ?? " ");
    }
    setChar(p.y + 1, p.x + p.width - 2, " ");
    setChar(p.y + 1, p.x + p.width - 1, "│");

    // Bottom border: └───...───┘
    setChar(p.y + 2, p.x, "└");
    for (let c = 1; c < p.width - 1; c++) {
      setChar(p.y + 2, p.x + c, "─");
    }
    setChar(p.y + 2, p.x + p.width - 1, "┘");
  }

  // Draw and route edges
  const placedEdges: PlacedEdge[] = [];

  for (const targetNode of roadmap.nodes) {
    const targetPlaced = placedNodeMap.get(targetNode.id);
    if (!targetPlaced) continue;

    const targetCenterY = targetPlaced.y + 1;
    const targetInX = targetPlaced.x; // left edge of target

    for (const reqId of targetNode.requires) {
      const sourcePlaced = placedNodeMap.get(reqId);
      if (!sourcePlaced) continue;

      const sourceCenterY = sourcePlaced.y + 1;
      const sourceOutX = sourcePlaced.x + sourcePlaced.width; // right edge of source

      const points: Point[] = [];

      if (sourceCenterY === targetCenterY) {
        // Straight horizontal edge across gutter
        points.push({ x: sourceOutX, y: sourceCenterY });
        for (let col = sourceOutX; col < targetInX; col++) {
          setChar(sourceCenterY, col, "─", true);
        }
        points.push({ x: targetInX, y: targetCenterY });
      } else {
        // Orthogonal L or Z route through gutter
        // Choose gutter column for vertical route
        const gutterStart = sourceOutX;
        const gutterEnd = targetInX;
        const routeCol = gutterStart + Math.max(1, Math.floor((gutterEnd - gutterStart) / 2));

        points.push({ x: sourceOutX, y: sourceCenterY });
        points.push({ x: routeCol, y: sourceCenterY });
        points.push({ x: routeCol, y: targetCenterY });
        points.push({ x: targetInX, y: targetCenterY });

        // Horizontal from source to routeCol
        for (let col = sourceOutX; col < routeCol; col++) {
          setChar(sourceCenterY, col, "─", true);
        }

        // Corner at (routeCol, sourceCenterY)
        const isDown = targetCenterY > sourceCenterY;
        const cornerSource = isDown ? "┐" : "┘";
        setChar(sourceCenterY, routeCol, cornerSource, true);

        // Vertical segment
        const minY = Math.min(sourceCenterY, targetCenterY) + 1;
        const maxY = Math.max(sourceCenterY, targetCenterY) - 1;
        for (let row = minY; row <= maxY; row++) {
          setChar(row, routeCol, "│", true);
        }

        // Corner at (routeCol, targetCenterY)
        const cornerTarget = isDown ? "└" : "┌";
        setChar(targetCenterY, routeCol, cornerTarget, true);

        // Horizontal from routeCol to target
        for (let col = routeCol + 1; col < targetInX; col++) {
          setChar(targetCenterY, col, "─", true);
        }
      }

      placedEdges.push({
        from: reqId,
        to: targetNode.id,
        points,
      });
    }
  }

  const lines = grid.map((r) => r.join("").trimEnd());

  return {
    nodes: placedNodes,
    edges: placedEdges,
    lanes: placedLanes,
    width: totalGridCols,
    height: totalGridRows,
    layers,
    lines,
    renderText: () => lines.join("\n"),
  };
}
