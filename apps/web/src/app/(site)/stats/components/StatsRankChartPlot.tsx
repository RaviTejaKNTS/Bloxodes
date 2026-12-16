"use client";

import { useMemo } from "react";
import { Line } from "recharts/es6/cartesian/Line";
import { CartesianGrid } from "recharts/es6/cartesian/CartesianGrid";
import { XAxis } from "recharts/es6/cartesian/XAxis";
import { YAxis } from "recharts/es6/cartesian/YAxis";
import { LineChart } from "recharts/es6/chart/LineChart";
import { ReferenceArea, ReferenceLine } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatCompactNumber } from "@/lib/stats-format";
import { comparisonColors, type ChartAnnotation, type RangeKey, type ResolutionKey } from "./stats-chart-model";
import {
  formatRank,
  rankDataKeys,
  rankLabels,
  usablePointCount,
  type RankComparison,
  type RankPoint,
  type RankScopeKey
} from "./stats-rank-chart-model";

type RankPointForRender = RankPoint & {
  tooltipLabel: string;
  previousValue?: number | null;
  comparison0Value?: number | null;
  comparison1Value?: number | null;
};

const rankConfig: ChartConfig = {
  globalRank: { label: "Global rank", color: "rgb(var(--color-accent))" },
  genreRank: { label: "Genre rank", color: "#38bdf8" },
  subgenreRank: { label: "Subgenre rank", color: "#f59e0b" }
};

const rankPlayerKeys: Record<RankScopeKey, keyof RankPoint> = {
  global: "globalPlayers",
  genre: "genrePlayers",
  subgenre: "subgenrePlayers"
};

const rankColors: Record<RankScopeKey, string> = {
  global: "var(--color-globalRank)",
  genre: "var(--color-genreRank)",
  subgenre: "var(--color-subgenreRank)"
};

function formatAxisTick(sampledAt: string, range: RangeKey) {
  const date = new Date(sampledAt);
  if (!Number.isFinite(date.getTime())) return sampledAt;
  if (range === "1d") {
    return date.toLocaleTimeString("en-US", { hour: "numeric", hour12: true });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatTooltipTimestamp(sampledAt: string, resolution: ResolutionKey) {
  const date = new Date(sampledAt);
  if (!Number.isFinite(date.getTime())) return sampledAt;
  if (resolution === "hourly") {
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    });
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function rankDomain(points: RankPointForRender[], scope: RankScopeKey, startsAtOne: boolean): [number, number] {
  const key = rankDataKeys[scope];
  const values = points
    .flatMap((point) => [point[key], point.previousValue, point.comparison0Value, point.comparison1Value])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!values.length) return [1, 10];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = Math.max(1, Math.ceil((max - min) * 0.16));
  return [startsAtOne ? 1 : Math.max(1, min - padding), max + padding];
}

function closestSampledAt(points: RankPoint[], value: string) {
  const target = Date.parse(value);
  if (!Number.isFinite(target) || !points.length) return value;
  let closest = points[0]?.sampledAt ?? value;
  let closestDiff = Math.abs(Date.parse(closest) - target);
  for (const point of points) {
    const diff = Math.abs(Date.parse(point.sampledAt) - target);
    if (Number.isFinite(diff) && diff < closestDiff) {
      closest = point.sampledAt;
      closestDiff = diff;
    }
  }
  return closest;
}

function numberValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function StatsRankTooltip({
  active,
  payload,
  scope
}: {
  active?: boolean;
  payload?: Array<{ color?: string; name?: string; value?: unknown; dataKey?: string | number; payload?: Partial<RankPointForRender> }>;
  scope: RankScopeKey;
}) {
  if (!active || !payload?.length) return null;
  const visiblePayload = payload.filter((item) => item.value != null && Number.isFinite(Number(item.value)));
  if (!visiblePayload.length) return null;
  const item = visiblePayload[0];
  const point = item.payload;
  const playersValue = point?.[rankPlayerKeys[scope]];
  const players = typeof playersValue === "number" ? playersValue : null;
  return (
    <div className="grid min-w-[11rem] items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <div className="font-medium">{point?.tooltipLabel ?? point?.sampledAt ?? ""}</div>
      {visiblePayload.map((entry) => {
        const rank = typeof entry.value === "number" ? entry.value : Number(entry.value);
        return (
          <div key={String(entry.dataKey ?? entry.name)} className="flex w-full items-center gap-2">
            <span className="h-3 w-1 shrink-0 rounded-[2px]" style={{ backgroundColor: entry.color ?? rankColors[scope] }} />
            <span className="text-muted-foreground">{entry.name ?? `${rankLabels[scope]} rank`}</span>
            <span className="ml-auto font-mono font-medium tabular-nums text-foreground">{formatRank(Number.isFinite(rank) ? rank : null)}</span>
          </div>
        );
      })}
      <div className="flex w-full items-center gap-2 text-muted-foreground">
        <span>Playing</span>
        <span className="ml-auto font-mono tabular-nums text-foreground">{formatCompactNumber(players)}</span>
      </div>
    </div>
  );
}

export type StatsRankChartPlotProps = {
  points: RankPoint[];
  previousPoints: RankPoint[];
  comparisons: RankComparison[];
  eventAnnotations: ChartAnnotation[];
  updateAnnotations: ChartAnnotation[];
  scope: RankScopeKey;
  range: RangeKey;
  resolution: ResolutionKey;
  showPrevious: boolean;
  showEvents: boolean;
  showUpdates: boolean;
  startsAtOne: boolean;
};

/** Recharts part of StatsRankChartPanel. It fills the fixed-height box the panel gives it. */
export function StatsRankChartPlot({
  points,
  previousPoints,
  comparisons,
  eventAnnotations,
  updateAnnotations,
  scope,
  range,
  resolution,
  showPrevious,
  showEvents,
  showUpdates,
  startsAtOne
}: StatsRankChartPlotProps) {
  const dataKey = rankDataKeys[scope];
  const activePointCount = usablePointCount(points, scope);
  const chartPoints = useMemo<RankPointForRender[]>(
    () =>
      points.map((point, index) => ({
        ...point,
        tooltipLabel: formatTooltipTimestamp(point.sampledAt, resolution),
        previousValue: numberValue(previousPoints[index]?.[dataKey]),
        comparison0Value: numberValue(comparisons[0]?.points[index]?.[dataKey]),
        comparison1Value: numberValue(comparisons[1]?.points[index]?.[dataKey])
      })),
    [comparisons, dataKey, resolution, points, previousPoints]
  );
  const yDomain = useMemo(() => rankDomain(chartPoints, scope, startsAtOne), [chartPoints, scope, startsAtOne]);

  return (
    <ChartContainer config={rankConfig} className="h-full w-full min-w-0">
      <LineChart data={chartPoints} margin={{ left: 0, right: 8, top: 10, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="sampledAt"
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          tickMargin={8}
          tickFormatter={(value: unknown) => formatAxisTick(String(value), range)}
        />
        <YAxis
          reversed
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          width={42}
          domain={yDomain}
          allowDecimals={false}
          tickFormatter={(value: unknown) => formatRank(Number(value))}
        />
        <ChartTooltip cursor={false} content={<StatsRankTooltip scope={scope} />} />
        {showEvents
          ? eventAnnotations.map((annotation) => {
              const startAt = closestSampledAt(chartPoints, annotation.startAt);
              const endAt = annotation.endAt ? closestSampledAt(chartPoints, annotation.endAt) : null;
              if (endAt && endAt !== startAt) {
                return (
                  <ReferenceArea
                    key={annotation.id}
                    x1={startAt}
                    x2={endAt}
                    fill="rgb(var(--color-accent))"
                    fillOpacity={0.08}
                    strokeOpacity={0}
                  />
                );
              }
              return (
                <ReferenceLine
                  key={annotation.id}
                  x={startAt}
                  stroke="rgb(var(--color-accent))"
                  strokeDasharray="3 3"
                  strokeOpacity={0.45}
                />
              );
            })
          : null}
        {showUpdates
          ? updateAnnotations.map((annotation) => (
              <ReferenceLine
                key={annotation.id}
                x={closestSampledAt(chartPoints, annotation.startAt)}
                stroke="#f59e0b"
                strokeDasharray="2 4"
                strokeOpacity={0.6}
              />
            ))
          : null}
        <Line
          type="linear"
          dataKey={dataKey}
          stroke={rankColors[scope]}
          strokeWidth={2.5}
          dot={activePointCount === 1 ? { r: 4 } : false}
          name={`${rankLabels[scope]} rank`}
          activeDot={{ r: 4 }}
        />
        {showPrevious ? (
          <Line
            type="linear"
            dataKey="previousValue"
            stroke={rankColors[scope]}
            strokeWidth={2}
            strokeDasharray="5 5"
            strokeOpacity={0.6}
            dot={false}
            name="Previous period"
            activeDot={{ r: 3 }}
          />
        ) : null}
        {comparisons[0] ? (
          <Line
            type="linear"
            dataKey="comparison0Value"
            stroke={comparisonColors[0]}
            strokeWidth={2}
            dot={false}
            name={comparisons[0].name}
            activeDot={{ r: 3 }}
          />
        ) : null}
        {comparisons[1] ? (
          <Line
            type="linear"
            dataKey="comparison1Value"
            stroke={comparisonColors[1]}
            strokeWidth={2}
            dot={false}
            name={comparisons[1].name}
            activeDot={{ r: 3 }}
          />
        ) : null}
      </LineChart>
    </ChartContainer>
  );
}
