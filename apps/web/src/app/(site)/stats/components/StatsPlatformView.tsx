import Link from "next/link";
import { Fragment } from "react";
import { Clock3, Eye, ExternalLink, Gamepad2, Users } from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsContentLayout } from "./StatsContentLayout";
import { StatsChartPanel } from "./StatsChartPanel";
import { type StatsPlatformPageData } from "@/lib/stats";
import { formatCompactNumber, formatFullNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import { compactStatsChart } from "./compact-chart";
import {
  GameListPanel,
  MetricCard,
  formatRelativeStatsDate
} from "./StatsViewPrimitives";

export function StatsPlatformView({ data }: { data: StatsPlatformPageData }) {
  const breadcrumbItems = [
    { label: "Stats", href: "/stats" },
    { label: "Roblox Platform" }
  ];
  return (
    <div className="stats-surface space-y-6">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-3xl">
          <PageBreadcrumb items={breadcrumbItems} className="mb-3 text-[11px] uppercase tracking-[0.16em] text-muted" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Platform Stats</p>
          <h1 className="mb-0 mt-2 text-3xl font-semibold leading-tight text-foreground md:text-4xl">Roblox platform stats</h1>
          <p className="mt-3 text-sm font-medium leading-6 text-muted">
            Aggregate Roblox activity across games tracked by Bloxodes, with current players, visits, genre mix, and mover lists.
          </p>
        </div>
        <Button asChild variant="outline" className="h-10 rounded-md border-border/70 bg-surface shadow-none">
          <Link href="/stats/games">
            Browse games
            <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden />
          </Link>
        </Button>
      </header>

      <StatsContentLayout title="Roblox platform stats" canonicalPath="/stats/roblox-platform">
      <section id="article-body" className="stats-stream">

      <div className="stats-metrics grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Platform CCU"
          value={formatCompactNumber(data.totals.livePlayers)}
          detail="Latest tracked-game total"
          icon={Users}
        />
        <MetricCard
          label="Tracked games"
          value={formatFullNumber(data.totals.trackedGames)}
          detail="Public stats index"
          icon={Gamepad2}
          href="/stats/games"
        />
        <MetricCard
          label="Platform visits"
          value={formatCompactNumber(data.totals.totalVisits)}
          detail="Tracked-game total visits"
          icon={Eye}
          href="/stats/games?sort=visits"
        />
        <MetricCard
          label="Freshness"
          value={formatRelativeStatsDate(data.totals.lastUpdatedAt)}
          detail="Latest stats index refresh"
          icon={Clock3}
        />
      </div>

      <StatsChartPanel
        title="Roblox platform trend"
        subtitle="Aggregate tracked-game players, visits, favorites, and rating"
        initialChart={compactStatsChart(data.chart)}
        chartEndpoint="/api/stats/platform/chart"
        defaultMetric="players"
        defaultRange="1d"
        area
      />

      <Fragment>
        <GameListPanel title="Top games right now" subtitle="Largest contributors to platform CCU." games={data.topGames} metric="playing" href="/stats/games" />
        <GameListPanel title="Fastest risers" subtitle="Games adding the most players over the last 24 hours." games={data.risers} metric="playing" href="/stats/games?sort=growth_24h" />
      </Fragment>

      <Fragment>
        {Array.from({ length: Math.max(1, Math.ceil(data.genres.length / 5)) }, (_, groupIndex) => (
        <Card key={groupIndex} hidden={groupIndex > 0 && data.genres.length <= groupIndex * 5} className={cn("stats-list-chunk rounded-lg border-border/70 bg-surface/80 shadow-none", groupIndex === 0 && "stats-chunk-first", (groupIndex + 1) * 5 >= data.genres.length && "stats-chunk-last")}>
          {groupIndex === 0 ? (
          <CardHeader className="border-b border-border/60 p-4">
            <CardTitle className="m-0 text-base font-semibold text-foreground">Platform genre mix</CardTitle>
            <p className="mt-1 text-xs font-medium text-muted">Current players grouped by tracked Roblox genre.</p>
          </CardHeader>
          ) : null}
          <CardContent className="stats-list-content stats-genre-content space-y-3 p-4">
            {data.genres.slice(groupIndex * 5, (groupIndex + 1) * 5).map((genre) => (
              <Link key={genre.slug} href={`/stats/games?genre=${encodeURIComponent(genre.genre)}`} className="block rounded-lg border border-border/60 bg-background/35 p-3 transition hover:border-accent/70">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{genre.genre}</p>
                    <p className="text-xs text-muted">{genre.games} tracked games</p>
                  </div>
                  <p className="text-sm font-semibold text-foreground">{formatCompactNumber(genre.playing)}</p>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border/50">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, Math.max(5, genre.playing / Math.max(1, data.genres[0]?.playing ?? 1) * 100))}%` }} />
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>
        ))}
        <GameListPanel title="Most visited games" subtitle="Long-running traffic leaders in the tracked game index." games={data.mostVisited} metric="visits" href="/stats/games?sort=visits" />
      </Fragment>
      </section>
      </StatsContentLayout>
    </div>
  );
}
