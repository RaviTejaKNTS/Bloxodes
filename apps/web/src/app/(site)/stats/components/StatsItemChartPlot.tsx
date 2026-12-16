"use client";

import { Line } from "recharts/es6/cartesian/Line";
import { CartesianGrid } from "recharts/es6/cartesian/CartesianGrid";
import { XAxis } from "recharts/es6/cartesian/XAxis";
import { YAxis } from "recharts/es6/cartesian/YAxis";
import { LineChart } from "recharts/es6/chart/LineChart";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import type { StatsItemChartPoint } from "@/lib/stats";
import { formatCompactNumber } from "@/lib/stats-format";

export type StatsItemSeriesKey = "priceRobux" | "lowestResalePriceRobux" | "favoriteCount" | "availableUnits" | "resaleVolume";

const seriesLabels: Record<StatsItemSeriesKey, string> = {
  priceRobux: "Price",
  lowestResalePriceRobux: "Resale",
  favoriteCount: "Favorites",
  availableUnits: "Available",
  resaleVolume: "Volume"
};

const chartConfig: ChartConfig = {
  priceRobux: { label: "Price", color: "rgb(var(--color-accent))" },
  lowestResalePriceRobux: { label: "Resale", color: "#22c55e" },
  favoriteCount: { label: "Favorites", color: "#f59e0b" },
  availableUnits: { label: "Available", color: "#38bdf8" },
  resaleVolume: { label: "Volume", color: "#ec4899" }
};

function valueLabel(value: unknown) {
  return formatCompactNumber(typeof value === "number" ? value : Number(value), 0);
}

function tooltipLabel(value: string) {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", hour12: true, timeZone: "UTC" });
}

function StatsItemTooltip({
  active,
  payload,
  label
}: {
  active?: boolean;
  payload?: Array<{ color?: string; name?: string; value?: unknown; dataKey?: string | number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const visiblePayload = payload.filter((item) => item.value != null && Number.isFinite(Number(item.value)));
  if (!visiblePayload.length) return null;
  return (
    <div className="grid min-w-[10rem] gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <div className="font-medium">{label ? tooltipLabel(label) : ""}</div>
      {visiblePayload.map((entry) => (
        <div key={String(entry.dataKey ?? entry.name)} className="flex items-center gap-2">
          <span className="h-3 w-1 rounded-[2px]" style={{ backgroundColor: entry.color }} />
          <span className="text-muted">{entry.name}</span>
          <span className="ml-auto font-mono font-medium text-foreground">{valueLabel(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Recharts part of StatsItemChartPanel. It fills the fixed-height box the panel gives it. */
export function StatsItemChartPlot({ points, series }: { points: StatsItemChartPoint[]; series: StatsItemSeriesKey[] }) {
  return (
    <ChartContainer config={chartConfig} className="h-full w-full">
      <LineChart data={points} margin={{ left: 8, right: 16, top: 12, bottom: 8 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="sampledAt" tickFormatter={(value: string) => points.find((point) => point.sampledAt === value)?.label ?? value} minTickGap={24} tickLine={false} axisLine={false} />
        <YAxis tickFormatter={valueLabel} tickLine={false} axisLine={false} width={54} />
        <ChartTooltip content={<StatsItemTooltip />} />
        {series.map((key) => (
          <Line
            key={key}
            type="monotone"
            dataKey={key}
            name={seriesLabels[key]}
            stroke={`var(--color-${key})`}
            strokeWidth={2}
            dot={false}
            connectNulls
          />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
