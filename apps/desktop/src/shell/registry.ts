import type { formats } from "@questify/core";
import {
  BookMarked,
  Compass,
  Map as MapIcon,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  type LucideIcon,
} from "lucide-react";

/** Everything the shell can show. Layout files may only reference these ids (validated on load). */

export interface ViewMeta {
  readonly title: string;
  readonly blurb: string;
}

/** Pane contents. Real screens arrive with their milestones; for now each is a labelled placeholder. */
export const VIEWS: Readonly<Record<string, ViewMeta>> = {
  lesson: { title: "Lesson", blurb: "Instructions and teaching steps appear here." },
  editor: { title: "Editor", blurb: "Your code, with Vim mode and tests one key away." },
  tests: { title: "Tests", blurb: "Test results and the first failure." },
  inspector: { title: "Inspector", blurb: "Hints, skills and sources for this quest." },
  video: { title: "Video", blurb: "Chapter-bounded video quests." },
  map: { title: "Map", blurb: "Your roadmap as a place to move through." },
  tree: { title: "Skill tree", blurb: "Skills and tiers you are building." },
  heatmap: { title: "Heatmap", blurb: "Your streak, day by day." },
};

export interface RailMeta {
  readonly label: string;
  readonly icon: LucideIcon;
}

export const RAIL: Readonly<Record<string, RailMeta>> = {
  home: { label: "Home", icon: Compass },
  quest: { label: "Quest", icon: Swords },
  map: { label: "Map", icon: MapIcon },
  tree: { label: "Skill tree", icon: Sparkles },
  library: { label: "Library", icon: BookMarked },
  stats: { label: "Stats", icon: Trophy },
  settings: { label: "Settings", icon: SlidersHorizontal },
};

/** Dock widget ids. Their rendering lives in Dock.tsx; this list is what layouts may use. */
export const DOCK_ITEMS = ["xpRing", "level", "streak", "quest", "pet", "hint"] as const;

export const known: formats.KnownIds = {
  views: new Set(Object.keys(VIEWS)),
  rail: new Set(Object.keys(RAIL)),
  dock: new Set(DOCK_ITEMS),
};
