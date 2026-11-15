import type { domain } from "@questify/core";

export interface TreeNodePosition {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly domain: string;
}

export interface TreeEdge {
  readonly fromId: string;
  readonly toId: string;
  readonly fromPos: { readonly x: number; readonly y: number };
  readonly toPos: { readonly x: number; readonly y: number };
  readonly unlocked: boolean;
}

export interface TreeLayoutResult {
  readonly positions: ReadonlyMap<string, TreeNodePosition>;
  readonly edges: readonly TreeEdge[];
  readonly bounds: {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
    readonly width: number;
    readonly height: number;
  };
}

/**
 * Computes deterministic 2D layout for skill tree nodes and edges.
 * Groups by domain; within each domain roots start at depth 0, children branch to the right.
 */
export function computeTreeLayout(
  nodes: ReadonlyMap<string, domain.SkillNodeState>,
): TreeLayoutResult {
  const positions = new Map<string, TreeNodePosition>();
  const edges: TreeEdge[] = [];

  if (nodes.size === 0) {
    return {
      positions,
      edges,
      bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 },
    };
  }

  // 1. Group nodes by domain
  const byDomain = new Map<string, domain.SkillNodeState[]>();
  for (const node of nodes.values()) {
    const list = byDomain.get(node.domain) ?? [];
    list.push(node);
    byDomain.set(node.domain, list);
  }

  // 2. Compute depth for each node (longest path from root)
  const depthMap = new Map<string, number>();

  function getDepth(id: string, visited: Set<string>): number {
    if (depthMap.has(id)) return depthMap.get(id) ?? 0;
    if (visited.has(id)) return 0; // prevent cycle recursion
    visited.add(id);

    const node = nodes.get(id);
    if (!node || node.parents.length === 0) {
      depthMap.set(id, 0);
      return 0;
    }

    let maxParentDepth = 0;
    for (const p of node.parents) {
      maxParentDepth = Math.max(maxParentDepth, getDepth(p, visited));
    }
    const depth = maxParentDepth + 1;
    depthMap.set(id, depth);
    return depth;
  }

  for (const id of nodes.keys()) {
    getDepth(id, new Set());
  }

  // 3. Layout each domain branch
  const LAYER_SPACING_X = 220;
  const NODE_SPACING_Y = 110;
  const DOMAIN_MARGIN_Y = 60;

  let currentDomainY = 80;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const domainNodes of byDomain.values()) {
    // Sort nodes within domain by depth then id
    domainNodes.sort((a, b) => {
      const da = depthMap.get(a.id) ?? 0;
      const db = depthMap.get(b.id) ?? 0;
      if (da !== db) return da - db;
      return a.id.localeCompare(b.id);
    });

    // Bucket by depth
    const layers = new Map<number, domain.SkillNodeState[]>();
    for (const node of domainNodes) {
      const d = depthMap.get(node.id) ?? 0;
      const l = layers.get(d) ?? [];
      l.push(node);
      layers.set(d, l);
    }

    let domainMaxRow = 0;
    for (const [depth, layerNodes] of layers.entries()) {
      layerNodes.forEach((node, rowIndex) => {
        const x = 120 + depth * LAYER_SPACING_X;
        const y = currentDomainY + rowIndex * NODE_SPACING_Y;

        positions.set(node.id, { id: node.id, x, y, domain: node.domain });

        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);

        domainMaxRow = Math.max(domainMaxRow, rowIndex);
      });
    }

    currentDomainY += (domainMaxRow + 1) * NODE_SPACING_Y + DOMAIN_MARGIN_Y;
  }

  // 4. Build edges from parent to child
  for (const node of nodes.values()) {
    const toPos = positions.get(node.id);
    if (!toPos) continue;

    for (const parentId of node.parents) {
      const fromPos = positions.get(parentId);
      if (!fromPos) continue;

      const parentNode = nodes.get(parentId);
      const unlocked = parentNode ? parentNode.tier !== "none" : false;

      edges.push({
        fromId: parentId,
        toId: node.id,
        fromPos: { x: fromPos.x, y: fromPos.y },
        toPos: { x: toPos.x, y: toPos.y },
        unlocked,
      });
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 0;
    maxY = 0;
  }

  return {
    positions,
    edges,
    bounds: {
      minX,
      minY,
      maxX,
      maxY,
      width: Math.max(0, maxX - minX),
      height: Math.max(0, maxY - minY),
    },
  };
}
