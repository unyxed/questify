import { z } from "zod";
import { parseJsonWith, type ParseResult } from "./parse";

export type PaneNode =
  | { readonly type: "view"; readonly id: string }
  | {
      readonly type: "tabs";
      readonly views: readonly string[];
      readonly active?: string | undefined;
    }
  | {
      readonly type: "split";
      readonly direction: "row" | "column";
      readonly sizes?: readonly number[] | undefined;
      readonly children: readonly PaneNode[];
    };

const MAX_DEPTH = 6;
const itemId = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/, "must be an id like xpRing or my-view");

const viewNode = z.strictObject({ type: z.literal("view"), id: itemId });

const tabsNode = z
  .strictObject({
    type: z.literal("tabs"),
    views: z.array(itemId).min(1),
    active: itemId.optional(),
  })
  .refine((t) => t.active === undefined || t.views.includes(t.active), {
    message: "active must be one of the tab views",
  });

const paneNode: z.ZodType<PaneNode> = z.lazy(() =>
  z.union([
    viewNode,
    tabsNode,
    z
      .strictObject({
        type: z.literal("split"),
        direction: z.enum(["row", "column"]),
        sizes: z.array(z.number().positive()).optional(),
        children: z.array(paneNode).min(2, "a split needs at least two children"),
      })
      .refine(
        (s) =>
          s.sizes === undefined ||
          (s.sizes.length === s.children.length &&
            Math.abs(s.sizes.reduce((a, b) => a + b, 0) - 100) <= 0.5),
        { message: "sizes needs one number per child and must add up to 100" },
      ),
  ]),
);

function depth(node: PaneNode): number {
  return node.type === "split" ? 1 + Math.max(...node.children.map(depth)) : 1;
}

/** layouts/*.json: pane tree plus rail and dock item lists. Format version 1. */
export const LayoutFileSchema = z
  .strictObject({
    $schema: z.string().optional(),
    format_version: z.literal(1, {
      error: "unsupported format_version (this app reads version 1)",
    }),
    name: z.string().min(1).max(80),
    rail: z.array(itemId),
    dock: z.array(itemId),
    root: paneNode,
  })
  .refine((l) => depth(l.root) <= MAX_DEPTH, {
    message: `layout is nested too deeply (maximum ${String(MAX_DEPTH)} levels)`,
    path: ["root"],
  });

export type LayoutFile = z.infer<typeof LayoutFileSchema>;

export function parseLayoutFile(text: string): ParseResult<LayoutFile> {
  return parseJsonWith(text, LayoutFileSchema, "layout file");
}

/** The ids the running app can actually show. Layout files may only reference these. */
export interface KnownIds {
  readonly views: ReadonlySet<string>;
  readonly rail: ReadonlySet<string>;
  readonly dock: ReadonlySet<string>;
}

function viewIds(node: PaneNode): string[] {
  if (node.type === "view") return [node.id];
  if (node.type === "tabs") return [...node.views];
  return node.children.flatMap(viewIds);
}

/** Semantic problems a schema cannot see: ids the app does not know, and duplicates. */
export function layoutIssues(layout: LayoutFile, known: KnownIds): string[] {
  const issues: string[] = [];
  for (const id of viewIds(layout.root)) {
    if (!known.views.has(id)) issues.push(`root: unknown view "${id}"`);
  }
  for (const [label, ids, allowed] of [
    ["rail", layout.rail, known.rail],
    ["dock", layout.dock, known.dock],
  ] as const) {
    const seen = new Set<string>();
    for (const id of ids) {
      if (!allowed.has(id)) issues.push(`${label}: unknown item "${id}"`);
      if (seen.has(id)) issues.push(`${label}: "${id}" is listed more than once`);
      seen.add(id);
    }
  }
  return issues;
}
