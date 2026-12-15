"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { StatsItemChartPoint } from "@/lib/stats";
import type { StatsItemSeriesKey as SeriesKey } from "./StatsItemChartPlot";

// Recharts loads after the page. The fixed-height box around it keeps the layout still.
const StatsItemChartPlot = dynamic(() => import("./StatsItemChartPlot").then((module) => module.StatsItemChartPlot), { ssr: false });

type SourceKey = "hourly" | "daily" | "resale";

export function StatsItemChartPanel({
  hourlyPoints,
  dailyPoints,
  resalePoints
}: {
  hourlyPoints: StatsItemChartPoint[];
  dailyPoints: StatsItemChartPoint[];
  resalePoints: StatsItemChartPoint[];
}) {
  const [source, setSource] = useState<SourceKey>(hourlyPoints.length ? "hourly" : resalePoints.length ? "resale" : "daily");
  const points = source === "hourly" ? hourlyPoints : source === "daily" ? dailyPoints : resalePoints;
  const series = useMemo<SeriesKey[]>(() => {
    const keys: SeriesKey[] = source === "resale"
      ? ["lowestResalePriceRobux", "resaleVolume"]
      : ["priceRobux", "lowestResalePriceRobux", "favoriteCount", "availableUnits"];
    return keys.filter((key) => points.some((point) => typeof point[key] === "number"));
  }, [points, source]);

  return (
    <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none">
      <CardHeader className="flex flex-col gap-3 space-y-0 md:flex-row md:items-center md:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <BarChart3 className="h-4 w-4 text-accent" aria-hidden />
          Item history
        </CardTitle>
        <Tabs value={source} onValueChange={(value) => setSource(value as SourceKey)}>
          <TabsList className="h-auto min-h-9 flex-wrap justify-start gap-1 rounded-md border border-border/70 bg-background/80 p-1 text-muted shadow-none">
            <TabsTrigger value="hourly" className="h-7 rounded-sm px-2.5 text-xs font-semibold">Hourly</TabsTrigger>
            <TabsTrigger value="daily" className="h-7 rounded-sm px-2.5 text-xs font-semibold">Daily</TabsTrigger>
            <TabsTrigger value="resale" className="h-7 rounded-sm px-2.5 text-xs font-semibold">Resale</TabsTrigger>
          </TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        {points.length > 0 && series.length > 0 ? (
          <div className="h-[320px] w-full">
            <StatsItemChartPlot points={points} series={series} />
          </div>
        ) : (
          <div className="flex h-[220px] items-center justify-center rounded-lg border border-dashed border-border/70 text-sm text-muted">
            No item history has been captured yet.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
