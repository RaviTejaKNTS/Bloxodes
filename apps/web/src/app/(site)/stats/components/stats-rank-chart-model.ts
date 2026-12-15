// Shared by the rank chart panel and its lazily loaded plot. Keep Recharts out of this file.
import type { ChartAnnotation, RangeKey, ResolutionKey } from "./stats-chart-model";

export type RankScopeKey = "global" | "genre" | "subgenre";

export type RankPoint = {
  /** The chart formats its own labels from `sampledAt`, so callers can leave these two out. */
  label?: string;
  tooltipLabel?: string;
  sampledAt: string;
  globalRank: number | null;
  genreRank: number | null;
  subgenreRank: number | null;
  globalPlayers: number | null;
  genrePlayers: number | null;
  subgenrePlayers: number | null;
  samples?: number | null;
};

export type RankSummary = {
  key: RankScopeKey;
  label: string;
  scopeLabel: string | null;
  currentRank: number | null;
  currentAt: string | null;
  bestRank: number | null;
  bestAt: string | null;
  firstTop1At: string | null;
  lastTop1At: string | null;
  lastExitedTop1At: string | null;
  firstTop10At: string | null;
  lastExitedTop10At: string | null;
  sampleCount: number;
};

export type RankChartData = {
  range: RangeKey;
  requestedResolution: ResolutionKey;
  resolution: ResolutionKey;
  points: RankPoint[];
  previousPoints?: RankPoint[];
  comparisons?: RankComparison[];
  annotations?: ChartAnnotation[];
  summaries: RankSummary[];
};

export type RankComparison = {
  universeId: number;
  name: string;
  slug: string;
  iconUrl: string | null;
  points: RankPoint[];
};

export const rankLabels: Record<RankScopeKey, string> = {
  global: "Global",
  genre: "Genre",
  subgenre: "Subgenre"
};

export const rankDataKeys: Record<RankScopeKey, keyof RankPoint> = {
  global: "globalRank",
  genre: "genreRank",
  subgenre: "subgenreRank"
};

export function formatRank(value?: number | null) {
  return typeof value === "number" && Number.isFinite(value) ? `#${value.toLocaleString("en-US")}` : "Not tracked";
}

export function usablePointCount(points: RankPoint[], scope: RankScopeKey) {
  const key = rankDataKeys[scope];
  return points.filter((point) => typeof point[key] === "number").length;
}
