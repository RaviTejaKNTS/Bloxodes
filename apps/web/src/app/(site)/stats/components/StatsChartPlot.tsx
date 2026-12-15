"use client";

import { useMemo } from "react";
import { Area } from "recharts/es6/cartesian/Area";
import { CartesianGrid } from "recharts/es6/cartesian/CartesianGrid";
import { Line } from "recharts/es6/cartesian/Line";
import { XAxis } from "recharts/es6/cartesian/XAxis";
import { YAxis } from "recharts/es6/cartesian/YAxis";
import { AreaChart } from "recharts/es6/chart/AreaChart";
import { LineChart } from "recharts/es6/chart/LineChart";
import { ReferenceArea, ReferenceLine } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatCompactNumber, formatPercent } from "@/lib/stats-format";
import {
  comparisonColors,
  metricLabels,
  usablePointCount,
  type ChartAnnotation,
  type ChartComparison,
  type ChartPoint,
  type MetricKey,
  type RangeKey,
  type ResolutionKey
} from "./stats-chart-model";

type ChartPointForRender = ChartPoint & {
  chartResolution: ResolutionKey;
  tooltipLabel: string;
  previousValue?: number | null;
  comparison0Value?: number | null;
  comparison1Value?: number | null;
};

const metricConfig: ChartConfig = {
  players: { label: "Playing", color: "rgb(var(--color-accent))" },
  visits: { label: "Visits", color: "#22c55e" },
  favorites: { label: "Favorites", color: "#f59e0b" },
  rating: { label: "Rating", color: "#38bdf8" }
};

function formatMetricValue(metric: MetricKey, value?: number | null) {
  if (metric === "rating") return formatPercent(value);
  return formatCompactNumber(value);
}

function axisTick(value: unknown) {
  return formatCompactNumber(typeof value === "number" ? value : Number(value), 0);
}

function formatAxisTick(sampledAt: string, range: RangeKey) {
  const date = new Date(sampledAt);
  if (!Number.isFinite(date.getTime())) return sampledAt;
  if (range === "1d") {
    return date.toLocaleTimeString("en-US", { hour: "numeric", hour12: true });
  }
  if (range === "90d") {
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatTooltipTimestamp(sampledAt: string, resolution: ResolutionKey) {
  const date = new Date(resolution === "daily" && /^\d{4}-\d{2}-\d{2}$/.test(sampledAt) ? `${sampledAt}T00:00:00.000Z` : sampledAt);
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
  if (resolution === "monthly") {
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function StatsTooltip({
  active,
  payload,
  metric
}: {
  active?: boolean;
  payload?: Array<{ color?: string; name?: string; value?: unknown; dataKey?: string | number; payload?: Partial<ChartPointForRender> }>;
  metric: MetricKey;
}) {
  if (!active || !payload?.length) return null;
  const visiblePayload = payload.filter((item) => item.value != null && Number.isFinite(Number(item.value)));
  if (!visiblePayload.length) return null;
  const item = visiblePayload[0];
  const point = item.payload;
  const label = point?.tooltipLabel ?? point?.sampledAt ?? "";
  return (
    <div className="grid min-w-[10rem] items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <div className="font-medium">{label}</div>
      {visiblePayload.map((entry) => {
        const value = typeof entry.value === "number" ? entry.value : Number(entry.value);
        return (
          <div key={String(entry.dataKey ?? entry.name)} className="flex w-full items-center gap-2">
            <span className="h-3 w-1 shrink-0 rounded-[2px]" style={{ backgroundColor: entry.color ?? `var(--color-${metric})` }} />
            <span className="text-muted-foreground">{entry.name ?? metricLabels[metric]}</span>
            <span className="ml-auto font-mono font-medium tabular-nums text-foreground">{formatMetricValue(metric, Number.isFinite(value) ? value : null)}</span>
          </div>
        );
      })}
    </div>
  );
}

function chartDomain(points: ChartPointForRender[], metric: MetricKey, startsAtZero: boolean): [number | "auto", number | "auto"] {
  if (startsAtZero) return metric === "rating" ? [0, 100] : [0, "auto"];

  const values = points
    .flatMap((point) => [point[metric], point.previousValue, point.comparison0Value, point.comparison1Value])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));

  if (!values.length) return ["auto", "auto"];

  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min;
  const padding = spread > 0 ? spread * 0.12 : metric === "rating" ? 1 : Math.max(Math.abs(max) * 0.02, 1);
  const lower = metric === "rating" ? Math.max(0, min - padding) : Math.max(0, min - padding);
  const upper = metric === "rating" ? Math.min(100, max + padding) : max + padding;

  return [lower, upper];
}

function closestSampledAt(points: ChartPointForRender[], value: string) {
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

function compactAnnotationLabel(annotation: ChartAnnotation) {
  return annotation.type === "update" ? "Update" : annotation.label;
}

export type StatsChartPlotProps = {
  points: ChartPoint[];
  previousPoints: ChartPoint[];
  comparisons: ChartComparison[];
  eventAnnotations: ChartAnnotation[];
  updateAnnotations: ChartAnnotation[];
  metric: MetricKey;
  range: RangeKey;
  resolution: ResolutionKey;
  showPrevious: boolean;
  showEvents: boolean;
  showUpdates: boolean;
  startsAtZero: boolean;
  area: boolean;
};

/** Recharts part of StatsChartPanel. It fills the fixed-height box the panel gives it. */
export function StatsChartPlot({
  points,
  previousPoints,
  comparisons,
  eventAnnotations,
  updateAnnotations,
  metric,
  range,
  resolution,
  showPrevious,
  showEvents,
  showUpdates,
  startsAtZero,
  area
}: StatsChartPlotProps) {
  const Chart = area ? AreaChart : LineChart;
  const activePointCount = usablePointCount(points, metric);
  const chartPoints = useMemo<ChartPointForRender[]>(
    () =>
      points.map((point, index) => ({
        ...point,
        chartResolution: resolution,
        tooltipLabel: formatTooltipTimestamp(point.sampledAt, resolution),
        previousValue: previousPoints[index]?.[metric] ?? null,
        comparison0Value: comparisons[0]?.points[index]?.[metric] ?? null,
        comparison1Value: comparisons[1]?.points[index]?.[metric] ?? null
      })),
    [comparisons, metric, points, previousPoints, resolution]
  );
  const yDomain = useMemo(() => chartDomain(chartPoints, metric, startsAtZero), [chartPoints, metric, startsAtZero]);

  return (
    <ChartContainer config={metricConfig} className="h-full w-full min-w-0">
      <Chart data={chartPoints} margin={{ left: 0, right: 8, top: 10, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="sampledAt"
          tickLine={false}
          axisLine={false}
          minTickGap={24}
          tickMargin={8}
          tickFormatter={(value: unknown) => formatAxisTick(String(value), range)}
        />
        <YAxis tickLine={false} axisLine={false} tickMargin={8} width={42} domain={yDomain} tickFormatter={axisTick} />
        <ChartTooltip cursor={false} content={<StatsTooltip metric={metric} />} />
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
                label={{ value: compactAnnotationLabel(annotation), position: "top", fill: "#f59e0b", fontSize: 10 }}
              />
            ))
          : null}
        {area ? (
          <Area
            type="monotone"
            dataKey={metric}
            stroke={`var(--color-${metric})`}
            fill={`var(--color-${metric})`}
            fillOpacity={0.12}
            strokeWidth={2.5}
            dot={activePointCount === 1 ? { r: 4 } : false}
            name={metric}
          />
        ) : (
          <>
            <Line
              type="monotone"
              dataKey={metric}
              stroke={`var(--color-${metric})`}
              strokeWidth={2.5}
              dot={activePointCount === 1 ? { r: 4 } : false}
              name={metricLabels[metric]}
              activeDot={{ r: 4 }}
            />
            {showPrevious ? (
              <Line
                type="monotone"
                dataKey="previousValue"
                stroke={`var(--color-${metric})`}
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
                type="monotone"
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
                type="monotone"
                dataKey="comparison1Value"
                stroke={comparisonColors[1]}
                strokeWidth={2}
                dot={false}
                name={comparisons[1].name}
                activeDot={{ r: 3 }}
              />
            ) : null}
          </>
        )}
      </Chart>
    </ChartContainer>
  );
}
