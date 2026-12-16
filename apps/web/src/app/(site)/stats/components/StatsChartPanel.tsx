"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { Activity, BarChart3, CalendarDays, GitCompare, Maximize2, Minimize2, Plus, RefreshCw, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatCompactNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import {
  comparisonColors,
  metricKeys,
  metricLabels,
  usablePointCount,
  type ChartComparison,
  type ChartData,
  type ChartPoint,
  type MetricKey,
  type RangeKey,
  type ResolutionKey
} from "./stats-chart-model";
import { chartTabsListClass, chartTabsTriggerClass } from "./stats-chart-styles";

// Recharts loads after the page. The fixed-height box around it keeps the layout still.
const StatsChartPlot = dynamic(() => import("./StatsChartPlot").then((module) => module.StatsChartPlot), { ssr: false });

const defaultChartRange: RangeKey = "14d";
const defaultChartResolution: ResolutionKey = "hourly";

type SearchResult = {
  universeId: number;
  name: string;
  slug: string;
  iconUrl: string | null;
  playing: number | null;
  visits: number | null;
};

const resolutionLabels: Record<ResolutionKey, string> = {
  hourly: "Hourly",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly"
};

function chartCacheKey(range: RangeKey, resolution: ResolutionKey, previous: boolean, compareIds: number[]) {
  return `${range}:${resolution}:${previous ? "previous" : "current"}:${compareIds.join(",")}`;
}

export function StatsChartPanel({
  title,
  subtitle,
  chart,
  initialChart,
  universeId,
  chartEndpoint,
  defaultMetric = "players",
  defaultRange,
  autoDailyForMultiDayRange = false,
  compact = false,
  area = false
}: {
  title: string;
  subtitle?: string | null;
  chart?: ChartPoint[];
  initialChart?: ChartData;
  universeId?: number;
  chartEndpoint?: string;
  defaultMetric?: MetricKey;
  defaultRange?: RangeKey;
  autoDailyForMultiDayRange?: boolean;
  compact?: boolean;
  area?: boolean;
}) {
  const initialRange = defaultRange ?? initialChart?.range ?? defaultChartRange;
  const [metric, setMetric] = useState<MetricKey>(defaultMetric);
  const [range, setRange] = useState<RangeKey>(initialRange);
  const [resolution, setResolution] = useState<ResolutionKey>(initialChart?.requestedResolution ?? defaultChartResolution);
  const [showPrevious, setShowPrevious] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [showUpdates, setShowUpdates] = useState(false);
  const [selectedComparisons, setSelectedComparisons] = useState<ChartComparison[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareQuery, setCompareQuery] = useState("");
  const [compareResults, setCompareResults] = useState<SearchResult[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [chartCache, setChartCache] = useState<Record<string, ChartData>>(() =>
    // A server render that couldn't load the chart retries once from the browser.
    initialChart && !initialChart.unavailable
      ? { [chartCacheKey(initialChart.range, initialChart.requestedResolution, false, [])]: initialChart }
      : {}
  );
  const [lastRenderedChart, setLastRenderedChart] = useState<ChartData | undefined>(initialChart);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [startsAtZero, setStartsAtZero] = useState(false);
  const compareIds = useMemo(() => selectedComparisons.map((item) => item.universeId).sort((a, b) => a - b), [selectedComparisons]);
  const resolvedChartEndpoint = chartEndpoint ?? (universeId ? `/api/stats/games/${universeId}/chart` : null);
  const initialChartKey = initialChart ? chartCacheKey(initialChart.range, initialChart.requestedResolution, false, []) : null;
  const activeKey = chartCacheKey(range, resolution, showPrevious, compareIds);
  const loadedChart = chartCache[activeKey] ?? (initialChartKey === activeKey ? initialChart : undefined);
  const displayChart = loadedChart ?? lastRenderedChart;
  const points = useMemo(() => (initialChart ? displayChart?.points ?? [] : chart ?? []), [chart, displayChart, initialChart]);
  const previousPoints = displayChart?.previousPoints ?? [];
  const comparisons = displayChart?.comparisons ?? [];
  const annotations = displayChart?.annotations ?? [];
  const eventAnnotations = annotations.filter((annotation) => annotation.type === "event");
  const updateAnnotations = annotations.filter((annotation) => annotation.type === "update");
  const usableMetrics = useMemo(
    () => new Set(metricKeys.filter((item) => usablePointCount(points, item) >= 1)),
    [points]
  );
  const hasRenderableData = usablePointCount(points, metric) >= 1;
  const resolvedResolution = displayChart?.resolution ?? resolution;
  const resolutionOptions: ResolutionKey[] = autoDailyForMultiDayRange && range !== "1d" ? ["daily", "weekly", "monthly"] : ["hourly", "daily", "weekly", "monthly"];
  const isLoading = loadingKey === activeKey;
  const isShowingPreviousChart = Boolean(isLoading && !loadedChart && hasRenderableData);

  function handleRangeChange(value: string) {
    const nextRange = value as RangeKey;
    setRange(nextRange);
    if (!autoDailyForMultiDayRange) return;
    if (nextRange !== "1d" && resolution === "hourly") {
      setResolution("daily");
    } else if (nextRange === "1d" && resolution === "daily") {
      setResolution("hourly");
    }
  }

  useEffect(() => {
    if (loadedChart) {
      setLastRenderedChart(loadedChart);
    }
  }, [loadedChart]);

  useEffect(() => {
    if (usableMetrics.has(metric)) return;
    const fallbackMetric = metricKeys.find((item) => usableMetrics.has(item));
    if (fallbackMetric) {
      setMetric(fallbackMetric);
    }
  }, [metric, usableMetrics]);

  useEffect(() => {
    if (!initialChart || !resolvedChartEndpoint || chartCache[activeKey]) return;
    let cancelled = false;
    setLoadingKey(activeKey);
    setLoadError(null);
    const params = new URLSearchParams({
      range,
      resolution,
      annotations: "1"
    });
    if (showPrevious) params.set("previous", "1");
    if (compareIds.length) params.set("compare", compareIds.join(","));
    fetch(`${resolvedChartEndpoint}?${params.toString()}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`Chart request failed (${response.status})`);
        return (await response.json()) as ChartData;
      })
      .then((data) => {
        if (cancelled) return;
        setChartCache((cache) => ({ ...cache, [activeKey]: data }));
      })
      .catch((error) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Chart request failed");
      })
      .finally(() => {
        if (!cancelled) setLoadingKey((key) => (key === activeKey ? null : key));
      });
    return () => {
      cancelled = true;
    };
  }, [activeKey, chartCache, compareIds, initialChart, range, resolution, resolvedChartEndpoint, showPrevious]);

  useEffect(() => {
    if (!compareOpen || !universeId || compareQuery.trim().length < 2) {
      setCompareResults([]);
      return;
    }
    let cancelled = false;
    const timeout = window.setTimeout(() => {
      setCompareLoading(true);
      const exclude = [universeId, ...selectedComparisons.map((item) => item.universeId)].join(",");
      const params = new URLSearchParams({ q: compareQuery.trim(), exclude });
      fetch(`/api/stats/games/search?${params.toString()}`)
        .then(async (response) => {
          if (!response.ok) throw new Error(`Search failed (${response.status})`);
          return (await response.json()) as { games?: SearchResult[] };
        })
        .then((data) => {
          if (!cancelled) setCompareResults(data.games ?? []);
        })
        .catch(() => {
          if (!cancelled) setCompareResults([]);
        })
        .finally(() => {
          if (!cancelled) setCompareLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [compareOpen, compareQuery, selectedComparisons, universeId]);

  function addComparison(game: SearchResult) {
    if (selectedComparisons.some((item) => item.universeId === game.universeId) || selectedComparisons.length >= 2) return;
    setSelectedComparisons((items) => [
      ...items,
      {
        universeId: game.universeId,
        name: game.name,
        slug: game.slug,
        iconUrl: game.iconUrl,
        points: []
      }
    ]);
    setCompareQuery("");
    setCompareOpen(false);
  }

  return (
    <Card className={cn("overflow-hidden rounded-lg border-border/70 bg-surface/80 shadow-none", compact ? "min-h-[230px]" : "min-h-[360px]")}>
      <CardHeader className="flex flex-col gap-3 border-b border-border/60 p-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-accent" aria-hidden />
            <CardTitle className="m-0 text-base font-semibold text-foreground">{title}</CardTitle>
          </div>
          {subtitle ? <p className="mt-1 text-xs font-medium text-muted">{subtitle}</p> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 xl:justify-end">
          {!compact ? (
            <Tabs value={metric} onValueChange={(value) => setMetric(value as MetricKey)}>
              <TabsList className={chartTabsListClass}>
                {metricKeys.map((item) => (
                  <TabsTrigger key={item} value={item} disabled={!usableMetrics.has(item)} className={chartTabsTriggerClass}>
                    {metricLabels[item]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : null}
          {initialChart ? (
            <Tabs value={range} onValueChange={handleRangeChange}>
              <TabsList className={chartTabsListClass}>
                {(["1d", "7d", "14d", "30d", "90d"] as RangeKey[]).map((item) => (
                  <TabsTrigger key={item} value={item} className={chartTabsTriggerClass}>
                    {item}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="p-4">
        {!hasRenderableData ? (
          <div className={cn("flex items-center justify-center rounded-lg border border-dashed border-border/70 bg-background/35 text-center", compact ? "h-[190px]" : "h-[300px]")}>
            <div className="max-w-sm px-6">
              <Activity className="mx-auto h-5 w-5 text-muted" aria-hidden />
              <p className="mt-3 text-sm font-semibold text-foreground">
                {isLoading ? "Loading chart" : displayChart?.unavailable ? "Chart didn't load" : "Not enough history yet"}
              </p>
              <p className="mt-1 text-xs text-muted">
                {loadError ??
                  (displayChart?.unavailable
                    ? "Player numbers are taking too long right now. Try again in a few minutes."
                    : "This chart needs a few history samples before it can render cleanly.")}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative">
            <div className={compact ? "h-[190px] w-full min-w-0" : "h-[300px] w-full min-w-0"}>
              <StatsChartPlot
                points={points}
                previousPoints={previousPoints}
                comparisons={comparisons}
                eventAnnotations={eventAnnotations}
                updateAnnotations={updateAnnotations}
                metric={metric}
                range={range}
                resolution={resolvedResolution}
                showPrevious={showPrevious}
                showEvents={showEvents}
                showUpdates={showUpdates}
                startsAtZero={startsAtZero}
                area={area}
              />
            </div>
            {isShowingPreviousChart ? (
              <div className="pointer-events-none absolute right-2 top-2 rounded-md border border-border/70 bg-background/85 px-2 py-1 text-[11px] font-semibold text-muted shadow-sm">
                Loading
              </div>
            ) : null}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
          {initialChart && universeId ? (
            <Popover open={compareOpen} onOpenChange={setCompareOpen}>
              <TooltipProvider delayDuration={150}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={selectedComparisons.length >= 2}
                        aria-label="Compare games"
                        className="h-8 rounded-md border-border/70 bg-background/80 px-2.5 text-xs font-semibold text-muted shadow-none"
                      >
                        <span>Compare games</span>
                        <GitCompare className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="top">Compare games</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <PopoverContent align="end" className="w-[300px] p-2">
                <Input
                  value={compareQuery}
                  onChange={(event) => setCompareQuery(event.target.value)}
                  placeholder="Search games"
                  className="h-9 rounded-md border-border/70 bg-background text-sm shadow-none"
                />
                <div className="mt-2 max-h-[260px] overflow-y-auto">
                  {compareQuery.trim().length < 2 ? (
                    <p className="px-2 py-4 text-center text-xs text-muted">Type at least 2 characters</p>
                  ) : compareLoading ? (
                    <p className="px-2 py-4 text-center text-xs text-muted">Searching...</p>
                  ) : compareResults.length ? (
                    <div className="space-y-1">
                      {compareResults.map((game) => (
                      <button
                        key={game.universeId}
                        type="button"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm text-foreground hover:bg-secondary/70"
                        onClick={() => addComparison(game)}
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
                        {game.iconUrl ? (
                          <img
                            src={game.iconUrl}
                            alt=""
                            loading="lazy"
                            className="h-8 w-8 shrink-0 rounded-md border border-border/60 bg-surface object-cover"
                          />
                        ) : (
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/60 bg-secondary/60 text-xs font-semibold text-muted">
                            {game.name.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <span className="min-w-0 flex-1 truncate">{game.name}</span>
                        <span className="font-mono text-[11px] text-muted">{formatCompactNumber(game.playing)}</span>
                      </button>
                      ))}
                    </div>
                  ) : (
                    <p className="px-2 py-4 text-center text-xs text-muted">No games found</p>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          ) : null}
          {selectedComparisons.map((item, index) => (
            <span key={item.universeId} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border/70 bg-background/80 px-2 text-xs font-semibold text-muted">
              <span className="h-4 w-1.5 shrink-0 rounded-[2px]" style={{ backgroundColor: comparisonColors[index] ?? comparisonColors[0] }} aria-hidden />
              {item.name}
              <button
                type="button"
                className="rounded-sm text-muted hover:text-foreground"
                aria-label={`Remove ${item.name} comparison`}
                onClick={() => setSelectedComparisons((items) => items.filter((candidate) => candidate.universeId !== item.universeId))}
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          {initialChart ? (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    aria-pressed={showPrevious}
                    aria-label={showPrevious ? "Hide previous period" : "Show previous period"}
                    className={cn(
                      "h-8 rounded-md border-border/70 bg-background/80 px-2.5 text-xs font-semibold text-muted shadow-none",
                      showPrevious && "bg-accent text-accent-foreground hover:bg-accent/90 hover:text-accent-foreground"
                    )}
                    onClick={() => setShowPrevious((value) => !value)}
                  >
                    <span>Compare previous</span>
                    <RotateCcw className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">{showPrevious ? "Hide previous period" : "Show previous period"}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
          {eventAnnotations.length ? (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-pressed={showEvents}
                    aria-label={showEvents ? "Hide events" : "Show events"}
                    className={cn(
                      "h-8 w-8 rounded-md border-border/70 bg-background/80 text-muted shadow-none",
                      showEvents && "bg-accent text-accent-foreground hover:bg-accent/90 hover:text-accent-foreground"
                    )}
                    onClick={() => setShowEvents((value) => !value)}
                  >
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">{showEvents ? "Hide events" : "Show events"}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
          {updateAnnotations.length ? (
            <TooltipProvider delayDuration={150}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-pressed={showUpdates}
                    aria-label={showUpdates ? "Hide updates" : "Show updates"}
                    className={cn(
                      "h-8 w-8 rounded-md border-border/70 bg-background/80 text-muted shadow-none",
                      showUpdates && "bg-accent text-accent-foreground hover:bg-accent/90 hover:text-accent-foreground"
                    )}
                    onClick={() => setShowUpdates((value) => !value)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">{showUpdates ? "Hide updates" : "Show updates"}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : null}
          {initialChart ? (
            <Select value={resolution} onValueChange={(value) => setResolution(value as ResolutionKey)}>
              <SelectTrigger className="h-8 w-[110px] rounded-md border-border/70 bg-background/80 text-xs font-semibold text-muted shadow-none">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {resolutionOptions.map((item) => (
                  <SelectItem key={item} value={item}>
                    {resolutionLabels[item]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-pressed={startsAtZero}
                  aria-label={startsAtZero ? "Use zoomed y-axis" : "Start y-axis at zero"}
                  className="h-8 w-8 rounded-md border-border/70 bg-background/80 text-muted shadow-none"
                  onClick={() => setStartsAtZero((value) => !value)}
                >
                  {startsAtZero ? <Minimize2 className="h-3.5 w-3.5" aria-hidden /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden />}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{startsAtZero ? "Use zoomed y-axis" : "Start y-axis at zero"}</TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      </CardContent>
    </Card>
  );
}
