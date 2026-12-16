"use client";

import dynamic from "next/dynamic";
import { SessionPeriodTabs } from "./SessionPeriodTabs";

// The insight cards use these instead of StatsInsightCharts, so Recharts loads after the page.
// Each placeholder is as tall as its chart, which keeps the layout (and the ad spacing) still.
const PlotSpace = () => <div className="h-[220px] w-full" aria-hidden />;

export const VotesChart = dynamic(() => import("./StatsInsightCharts").then((module) => module.VotesChart), {
  ssr: false,
  loading: PlotSpace
});

export const SessionChart = dynamic(() => import("./StatsInsightCharts").then((module) => module.SessionChart), {
  ssr: false,
  loading: () => (
    <>
      <SessionPeriodTabs days="30" />
      <PlotSpace />
    </>
  )
});

export const GenreScatterChart = dynamic(() => import("./StatsInsightCharts").then((module) => module.GenreScatterChart), {
  ssr: false,
  loading: PlotSpace
});

export const PassPriceChart = dynamic(() => import("./StatsInsightCharts").then((module) => module.PassPriceChart), {
  ssr: false,
  loading: () => <div className="h-[96px] w-full" aria-hidden />
});
