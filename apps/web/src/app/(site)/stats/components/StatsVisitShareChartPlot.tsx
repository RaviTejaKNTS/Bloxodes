"use client";

import { useMemo } from "react";
import { Area } from "recharts/es6/cartesian/Area";
import { CartesianGrid } from "recharts/es6/cartesian/CartesianGrid";
import { XAxis } from "recharts/es6/cartesian/XAxis";
import { YAxis } from "recharts/es6/cartesian/YAxis";
import { AreaChart } from "recharts/es6/chart/AreaChart";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatCompactNumber, formatPercent } from "@/lib/stats-format";
import type { StatsVisitShareChartData, StatsVisitShareRange, StatsVisitShareSeries } from "@/lib/stats-visit-share";

type VisitShareChartPoint = {
  sampledAt: string;
  tooltipLabel: string;
  totalVisits: number;
} & Record<string, number | string>;

type TooltipPayloadItem = {
  color?: string;
  dataKey?: string | number;
  name?: string | number;
  value?: unknown;
  payload?: VisitShareChartPoint;
};

function formatAxisDate(value: string, range: StatsVisitShareRange) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: range === "90d" ? undefined : "numeric",
    timeZone: "UTC"
  });
}

function toChartPoints(chart: StatsVisitShareChartData): VisitShareChartPoint[] {
  return chart.points.map((point) => {
    const row: VisitShareChartPoint = {
      sampledAt: point.sampledAt,
      tooltipLabel: point.tooltipLabel,
      totalVisits: point.totalVisits
    };

    for (const series of chart.series) {
      row[series.key] = point.shares[series.key] ?? 0;
      row[`${series.key}Visits`] = point.visits[series.key] ?? 0;
    }

    return row;
  });
}

function chartConfig(series: StatsVisitShareSeries[]): ChartConfig {
  return series.reduce<ChartConfig>((config, item) => {
    config[item.key] = {
      label: item.name,
      color: item.color
    };
    return config;
  }, {});
}

function axisPercent(value: unknown) {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return "";
  return number === 0 ? "0" : `${number}%`;
}

function StatsVisitShareTooltip({
  active,
  payload
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
}) {
  if (!active || !payload?.length) return null;

  const point = payload[0]?.payload;
  const rows = payload
    .filter((item) => Number(item.value) > 0)
    .sort((a, b) => Number(b.value) - Number(a.value))
    .slice(0, 10);

  if (!point || !rows.length) return null;

  return (
    <div className="grid min-w-[14rem] max-w-[18rem] items-start gap-2 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <div>
        <div className="font-medium text-foreground">{point.tooltipLabel}</div>
        <div className="mt-0.5 text-[11px] text-muted">{formatCompactNumber(point.totalVisits)} tracked visits</div>
      </div>
      <div className="grid gap-1.5">
        {rows.map((item) => {
          const key = String(item.dataKey ?? item.name ?? "");
          const visits = typeof point[`${key}Visits`] === "number" ? (point[`${key}Visits`] as number) : 0;
          return (
            <div key={key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
              <span className="h-3 w-1 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color }} />
              <span className="truncate text-muted">{item.name}</span>
              <span className="text-right font-mono font-medium tabular-nums text-foreground">
                {formatPercent(Number(item.value))}
                <span className="ml-1 text-muted">({formatCompactNumber(visits, 1)})</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Recharts part of StatsVisitShareChartPanel. It fills the fixed-height box the panel gives it. */
export function StatsVisitShareChartPlot({ chart, range }: { chart: StatsVisitShareChartData; range: StatsVisitShareRange }) {
  const points = useMemo(() => toChartPoints(chart), [chart]);
  const config = useMemo(() => chartConfig(chart.series), [chart.series]);

  return (
    <ChartContainer config={config} className="h-full w-full min-w-0">
      <AreaChart data={points} margin={{ left: 0, right: 8, top: 10, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="sampledAt"
          tickLine={false}
          axisLine={false}
          minTickGap={28}
          tickMargin={8}
          tickFormatter={(value: unknown) => formatAxisDate(String(value), range)}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          width={42}
          domain={[0, 100]}
          ticks={[0, 20, 40, 60, 80, 100]}
          tickFormatter={axisPercent}
        />
        <ChartTooltip cursor={false} content={<StatsVisitShareTooltip />} />
        {chart.series.map((series) => (
          <Area
            key={series.key}
            type="monotone"
            dataKey={series.key}
            stackId="visit-share"
            stroke={series.color}
            fill={series.color}
            fillOpacity={0.72}
            strokeOpacity={0.82}
            strokeWidth={1.4}
            dot={false}
            activeDot={{ r: 3 }}
            name={series.name}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}
