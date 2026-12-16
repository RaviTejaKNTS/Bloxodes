import { WeeklyMoversCard, PlayersCalendarCard } from "./StatsInsightCards";
import Link from "next/link";
import { Fragment } from "react";
import { BookOpen, Gamepad2, Search, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatsChartPanel } from "./StatsChartPanel";
import { StatsVisitShareChartPanel } from "./StatsVisitShareChartPanel";
import { type StatsHomeData } from "@/lib/stats";
import { formatCompactNumber, formatFullNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import { compactStatsChart } from "./compact-chart";
import {
  GameListPanel,
  MetricCard
} from "./StatsViewPrimitives";

export function StatsHomeView({ data }: { data: StatsHomeData }) {
  return (
    <div className="stats-surface space-y-10">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">Roblox Stats</p>
          <h1 className="mb-0 mt-2 text-4xl font-semibold leading-tight text-foreground md:text-5xl">Live Roblox game stats</h1>
          <p className="mt-3 text-base leading-relaxed text-muted md:text-lg">
            Public Roblox game data tracked by Bloxodes, refreshed regularly for players and researchers.
          </p>
          <Link className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline" href="/stats/reports">
            <BookOpen className="h-4 w-4" aria-hidden />
            Monthly Roblox reports
          </Link>
        </div>
        <form action="/stats/games" className="flex w-full max-w-xl gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" type="search" placeholder="Search games" className="h-10 rounded-md bg-surface pl-9" />
          </div>
          <Button asChild className="rounded-md">
            <Link href="/stats/games">Games</Link>
          </Button>
        </form>
      </header>

      <section id="article-body" className="stats-stream">

      <div className="grid gap-6 journey-content-stream--index">
        <MetricCard
          label="Platform CCU"
          value={formatCompactNumber(data.totals.livePlayers)}
          detail={`Across ${formatFullNumber(data.totals.trackedGames)} tracked games`}
          icon={Users}
          href="/stats/roblox-platform"
        />
        <MetricCard label="Tracked games" value={formatFullNumber(data.totals.trackedGames)} detail="Public stats index" icon={Gamepad2} href="/stats/games" />
        <MetricCard
          label="Platform visits"
          value={formatCompactNumber(data.totals.totalVisits)}
          detail={`Across ${formatFullNumber(data.totals.trackedGames)} tracked games`}
          icon={Trophy}
          href="/stats/games?sort=visits"
        />
      </div>

      <Fragment>
        <GameListPanel title="Top games right now" subtitle="Ranked by latest current players; pill shows 24h movement." games={data.topGames} metric="playing" href="/stats/games" />
        <GameListPanel title="Fastest risers" subtitle="Ranked by 24h momentum across active games with meaningful gains." games={data.risers} metric="playing" href="/stats/games?sort=growth_24h" />
      </Fragment>

      <WeeklyMoversCard movers={data.weeklyMovers} />

      <div id="platform-ccu-trend" className="scroll-mt-24">
        <StatsChartPanel
          title="Platform CCU trend"
          subtitle="Tracked Roblox games"
          initialChart={compactStatsChart(data.platformChart)}
          chartEndpoint="/api/stats/platform/chart"
          defaultMetric="players"
          defaultRange="14d"
          autoDailyForMultiDayRange
          compact={false}
          area
        />
      </div>

      <PlayersCalendarCard weeks={data.playersCalendar} />

      <StatsVisitShareChartPanel initialChart={data.visitShareChart} />

      <Fragment>
        {Array.from({ length: Math.max(1, Math.ceil(data.genres.length / 5)) }, (_, groupIndex) => (
        <Card key={groupIndex} hidden={groupIndex > 0 && data.genres.length <= groupIndex * 5} className={cn("stats-list-chunk rounded-lg border-border/70 bg-surface/80 shadow-none", groupIndex === 0 && "stats-chunk-first", (groupIndex + 1) * 5 >= data.genres.length && "stats-chunk-last")}>
          {groupIndex === 0 ? (
          <CardHeader className="border-b border-border/60 p-4">
            <CardTitle className="m-0 text-base font-semibold text-foreground">Trending genres</CardTitle>
            <p className="mt-1 text-xs font-medium text-muted">Ranked by current players across top tracked games.</p>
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
        <GameListPanel title="Most visited games" games={data.mostVisited.slice(0, 8)} metric="visits" href="/stats/games?sort=visits" />
      </Fragment>
      </section>
    </div>
  );
}
