// Shared by the chart panel and its lazily loaded plot. Keep Recharts out of this file.

export type ChartPoint = {
  /** The chart formats its own labels from `sampledAt`, so callers can leave these two out. */
  label?: string;
  tooltipLabel?: string;
  sampledAt: string;
  players: number | null;
  peakPlayers?: number | null;
  avgPlayers?: number | null;
  visits: number | null;
  favorites: number | null;
  rating: number | null;
  samples?: number | null;
};

export type MetricKey = "players" | "visits" | "favorites" | "rating";
export type RangeKey = "1d" | "7d" | "14d" | "30d" | "90d";
export type ResolutionKey = "hourly" | "daily" | "weekly" | "monthly";
export type ChartData = {
  range: RangeKey;
  requestedResolution: ResolutionKey;
  resolution: ResolutionKey;
  points: ChartPoint[];
  previousPoints?: ChartPoint[];
  comparisons?: ChartComparison[];
  annotations?: ChartAnnotation[];
  unavailable?: boolean;
};

export type ChartAnnotation = {
  type: "event" | "update";
  id: string;
  label: string;
  startAt: string;
  endAt: string | null;
  status: string | null;
  href: string | null;
  source: string | null;
};

export type ChartComparison = {
  universeId: number;
  name: string;
  slug: string;
  iconUrl: string | null;
  points: ChartPoint[];
};

export const metricLabels: Record<MetricKey, string> = {
  players: "Playing",
  visits: "Visits",
  favorites: "Favorites",
  rating: "Rating"
};

export const metricKeys: MetricKey[] = ["players", "visits", "favorites", "rating"];
export const comparisonColors = ["#ec4899", "#14b8a6"] as const;

export function usablePointCount(points: ChartPoint[], metric: MetricKey) {
  return points.filter((point) => typeof point[metric] === "number").length;
}
