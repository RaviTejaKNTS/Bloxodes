"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Activity, BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatFullNumber, formatPercent } from "@/lib/stats-format";
import type { StatsVisitShareChartData, StatsVisitShareRange, StatsVisitShareSeries } from "@/lib/stats-visit-share";
import { cn } from "@/lib/utils";
import { chartTabsListClass, chartTabsTriggerClass } from "./stats-chart-styles";

// Recharts loads after the page. The fixed-height box around it keeps the layout still.
const StatsVisitShareChartPlot = dynamic(() => import("./StatsVisitShareChartPlot").then((module) => module.StatsVisitShareChartPlot), { ssr: false });

type VisitShareRange = Extract<StatsVisitShareRange, "7d" | "14d" | "30d" | "90d">;

const rangeOptions: Array<{ value: VisitShareRange; label: string }> = [
  { value: "7d", label: "7D" },
  { value: "14d", label: "14D" },
  { value: "30d", label: "30D" },
  { value: "90d", label: "90D" }
];

function visitShareCacheKey(range: VisitShareRange) {
  return range;
}

function SeriesLegendItem({ series }: { series: StatsVisitShareSeries }) {
  const content = (
    <>
      <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: series.color }} />
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">{series.name}</span>
      <span className="font-mono text-[11px] tabular-nums text-muted">{formatPercent(series.sharePercent)}</span>
    </>
  );

  if (series.slug && !series.isGroup) {
    return (
      <Link
        href={`/stats/games/${series.slug}`}
        className="flex min-w-0 items-center gap-2 rounded-md border border-border/60 bg-background/35 px-2.5 py-2 transition hover:border-accent/60 hover:bg-background/70"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-md border border-border/60 bg-background/35 px-2.5 py-2">
      {content}
    </div>
  );
}

export function StatsVisitShareChartPanel({ initialChart }: { initialChart: StatsVisitShareChartData }) {
  const initialRange = rangeOptions.some((option) => option.value === initialChart.range) ? (initialChart.range as VisitShareRange) : "30d";
  const [range, setRange] = useState<VisitShareRange>(initialRange);
  // A server render that couldn't load the chart retries once from the browser.
  const [chartCache, setChartCache] = useState<Record<string, StatsVisitShareChartData>>(() =>
    initialChart.unavailable ? {} : { [visitShareCacheKey(initialRange)]: initialChart }
  );
  const [lastRenderedChart, setLastRenderedChart] = useState<StatsVisitShareChartData>(initialChart);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const activeKey = visitShareCacheKey(range);
  const loadedChart = chartCache[activeKey];
  const displayChart = loadedChart ?? lastRenderedChart;
  const hasRenderableData = displayChart.series.length > 0 && displayChart.points.length > 1;
  const isShowingPreviousChart = Boolean(isLoading && !loadedChart && hasRenderableData);

  useEffect(() => {
    if (loadedChart) setLastRenderedChart(loadedChart);
  }, [loadedChart]);

  useEffect(() => {
    if (chartCache[activeKey]) return;
    const controller = new AbortController();
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    fetch(`/api/stats/visit-share?range=${encodeURIComponent(range)}`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`Chart request failed (${response.status})`);
        return response.json() as Promise<StatsVisitShareChartData>;
      })
      .then((payload) => {
        setChartCache((cache) => ({ ...cache, [activeKey]: payload }));
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadError(error instanceof Error ? error.message : "Chart request failed");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeKey, chartCache, range]);

  return (
    <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none" data-stats-visit-share-panel data-stats-visit-share-range={range} data-stats-visit-share-loaded-range={displayChart.range}>
      <CardHeader className="flex flex-col gap-3 border-b border-border/60 p-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-accent" aria-hidden />
            <CardTitle className="m-0 text-base font-semibold text-foreground">Top games visit share</CardTitle>
          </div>
          <p className="mt-1 text-xs font-medium text-muted">
            Daily new visits split across {formatFullNumber(displayChart.denominatorGameCount)} tracked games.
          </p>
        </div>
        <Tabs value={range} onValueChange={(value) => setRange(value as VisitShareRange)}>
          <TabsList className={chartTabsListClass}>
            {rangeOptions.map((item) => (
              <TabsTrigger key={item.value} value={item.value} className={chartTabsTriggerClass}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent className="p-4">
        {!hasRenderableData ? (
          <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-border/70 bg-background/35 text-center">
            <div className="max-w-sm px-6">
              <Activity className="mx-auto h-5 w-5 text-muted" aria-hidden />
              <p className="mt-3 text-sm font-semibold text-foreground">
                {isLoading ? "Loading chart" : displayChart.unavailable ? "Chart didn't load" : "Not enough visit history yet"}
              </p>
              <p className="mt-1 text-xs text-muted">
                {loadError ??
                  (displayChart.unavailable
                    ? "Visit numbers are taking too long right now. Try again in a few minutes."
                    : "This chart needs daily visit-delta rows before it can compare game share.")}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative space-y-4">
            <div className={cn("relative", isLoading && "opacity-75")}>
              <div className="h-[300px] w-full min-w-0">
                <StatsVisitShareChartPlot chart={displayChart} range={range} />
              </div>
              {isShowingPreviousChart ? (
                <div className="pointer-events-none absolute right-2 top-2 rounded-md border border-border/70 bg-background/85 px-2 py-1 text-[11px] font-semibold text-muted shadow-sm">
                  Loading {range.toUpperCase()}
                </div>
              ) : null}
            </div>
            {loadError ? <p className="text-xs font-medium text-red-500">{loadError}</p> : null}
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4" data-stats-visit-share-legend>
              {displayChart.series.map((series) => (
                <SeriesLegendItem key={series.key} series={series} />
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
