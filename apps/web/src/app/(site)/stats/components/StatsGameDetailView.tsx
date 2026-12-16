import Image from "next/image";
import {
  InsightPair,
  MonthlyPlayersCard,
  UpdateImpactsCard,
  VotesCard,
  SessionsCard,
  GenreScatterCard,
  BadgesCard,
  PassPricesCard
} from "./StatsInsightCards";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Clock3,
  Eye,
  ExternalLink,
  IdCard,
  Layers,
  Play,
  Star,
  Trophy,
  Users
} from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsContentLayout } from "./StatsContentLayout";
import { StatsChartPanel } from "./StatsChartPanel";
import { StatsRankChartPanel } from "./StatsRankChartPanel";
import { type StatsGame, type StatsGameDetailData, type StatsRelatedLink, robloxGameUrl } from "@/lib/stats";
import { formatCompactNumber, formatFullNumber, formatPercent } from "@/lib/stats-format";
import { compactStatsChart, compactStatsRankChart } from "./compact-chart";
import {
  GameListPanel,
  formatRelativeStatsDate,
  formatStatsDate,
  gameImage
} from "./StatsViewPrimitives";

function HeaderStat({
  label,
  value,
  icon: Icon
}: {
  label: string;
  value: ReactNode;
  icon: typeof Users;
}) {
  return (
    <div className="flex min-w-[96px] shrink-0 flex-col items-center justify-center gap-0.5 border-r border-white/10 px-4 py-1 last:border-r-0">
      <p className="whitespace-nowrap text-center text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">{label}</p>
      <div className="flex max-w-[150px] items-center justify-center gap-1 text-center text-[13px] font-semibold text-white">
        <Icon className="h-3 w-3 shrink-0 text-white/60" aria-hidden />
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}

function GameDetailStatCard({
  label,
  value,
  icon: Icon
}: {
  label: string;
  value: ReactNode;
  icon: typeof Users;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-border/70 bg-surface/80 px-3 py-3 shadow-none">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-background/70 text-muted">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <p className="mb-0 text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted">{label}</p>
        <p className="mt-1 truncate text-lg font-semibold leading-none text-foreground">{value}</p>
      </div>
    </div>
  );
}

function GameDetailStatsRow({ game }: { game: StatsGame }) {
  const stats = [
    { icon: Users, label: game.playing == null ? "Current players" : "Playing now", value: game.playing == null ? "Unavailable" : formatCompactNumber(game.playing) },
    { icon: Eye, label: "Total visits", value: formatCompactNumber(game.visits) },
    { icon: Star, label: "Favorites", value: formatCompactNumber(game.favorites) }
  ];

  return (
    <section aria-label={`${game.name} headline stats`} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {stats.map((stat) => (
        <GameDetailStatCard key={stat.label} {...stat} />
      ))}
    </section>
  );
}

function RelatedLinks({ links }: { links: StatsRelatedLink[] }) {
  if (!links.length) {
    return <p className="rounded-lg border border-dashed border-border/70 p-4 text-sm text-muted">No linked Bloxodes pages yet.</p>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((link) => (
        <Button
          key={`${link.type}-${link.href}`}
          asChild
          variant="outline"
          size="sm"
          className="h-auto min-h-8 max-w-full justify-start whitespace-normal rounded-md py-1.5 text-left leading-snug"
        >
          <Link href={link.href} target={link.href.startsWith("http") ? "_blank" : undefined} rel={link.href.startsWith("http") ? "noopener noreferrer" : undefined}>
            {link.label}
            {link.href.startsWith("http") ? <ExternalLink className="ml-1.5 h-3.5 w-3.5" aria-hidden /> : null}
          </Link>
        </Button>
      ))}
    </div>
  );
}

export function StatsGameDetailView({ data }: { data: StatsGameDetailData }) {
  const { game } = data;
  const wikiLink = data.relatedLinks.find((link) => link.type === "wiki");
  const globalRank = game.rank;
  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Stats", href: "/stats" },
    { label: "Games", href: "/stats/games" }
  ];
  return (
    <div className="stats-surface space-y-5">
      <header className="relative left-1/2 -mt-6 w-screen -translate-x-1/2 overflow-hidden border-b border-border/60 bg-surface pt-6 shadow-none md:-mt-8 md:w-[calc(100vw-var(--rail-width))] md:pt-8 xl:-mt-10 xl:pt-10">
        {game.thumbnailUrls[0] || game.iconUrl ? (
          <div className="absolute inset-0">
            <Image src={game.thumbnailUrls[0] ?? game.iconUrl ?? ""} alt="" fill sizes="100vw" className="object-cover opacity-50 blur-[1px] saturate-75" priority />
          </div>
        ) : null}
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(6_8_12)_0%,rgba(6,8,12,0.94)_28%,rgba(6,8,12,0.74)_62%,rgb(6_8_12)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-background/80 to-transparent" />

        <div className="relative mx-auto max-w-[1800px] px-4 pb-4 pt-0 md:px-6">
          <PageBreadcrumb items={breadcrumbItems} className="mb-4 text-[11px] uppercase tracking-[0.16em] text-white/50" />
          <div className="flex min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {gameImage(game, 52, "eager")}
              <div className="min-w-0">
                <h1 className="mb-0 truncate text-2xl font-semibold leading-tight text-white md:text-4xl">{game.name}</h1>
                <p className="mt-0.5 truncate text-xs font-semibold text-white/55 md:text-sm">{game.creatorName ? game.creatorName : "Creator not tracked"}</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              {wikiLink ? (
                <Button asChild variant="outline" size="sm" className="h-8 rounded-md border-white/15 bg-white/8 px-3 text-white shadow-none hover:bg-white/15">
                  <Link href={wikiLink.href}>
                    Wiki
                    <BookOpen className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                  </Link>
                </Button>
              ) : null}
              <Button asChild size="sm" className="h-8 rounded-md px-3">
                <Link href={robloxGameUrl(game)} target="_blank" rel="noopener noreferrer">
                  Play
                  <Play className="ml-1.5 h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            </div>
          </div>

          <div className="-mx-4 mt-3 overflow-x-auto px-4 md:-mx-6 md:px-6">
            <div className="flex min-w-max items-center justify-center xl:min-w-0">
              <HeaderStat label="Global rank" value={globalRank ? `#${formatFullNumber(globalRank)}` : "Not tracked"} icon={Trophy} />
              <HeaderStat label="24h peak" value={formatCompactNumber(game.peak24h)} icon={ArrowUpRight} />
              <HeaderStat label="Rating" value={game.ratingPercent != null ? formatPercent(game.ratingPercent) : "Unrated"} icon={Star} />
              <HeaderStat label="Updated" value={formatRelativeStatsDate(game.updatedAtApi)} icon={Clock3} />
              <HeaderStat label="Created" value={formatStatsDate(game.createdAtApi)} icon={CalendarDays} />
              <HeaderStat label="Genre" value={game.genre ?? "Not tracked"} icon={Layers} />
              <HeaderStat label="Subgenre" value={game.subgenre ?? "Not tracked"} icon={Layers} />
              <HeaderStat label="Maturity" value={game.ageRating ?? "Not tracked"} icon={IdCard} />
            </div>
          </div>
        </div>
      </header>

      <StatsContentLayout title={game.name} canonicalPath={`/stats/games/${game.slug}`}>
      <section id="article-body" className="stats-stream">

      <GameDetailStatsRow game={game} />

      <StatsChartPanel
        title={`${game.name} chart`}
        universeId={game.universeId}
        initialChart={compactStatsChart(data.initialChart)}
        defaultMetric="players"
      />

      {data.insights.trackedSince && data.insights.months.length >= 2 && data.insights.months[0].month === "last30" ? (
        <MonthlyPlayersCard data={data.insights} />
      ) : null}

      <StatsRankChartPanel
        title={`${game.name} rank history`}
        universeId={game.universeId}
        initialChart={compactStatsRankChart(data.initialRankChart)}
      />

      <InsightPair>
        {data.insights.updates.length ? <UpdateImpactsCard data={data.insights} /> : null}
        {data.insights.votes.length ? <VotesCard data={data.insights} /> : null}
      </InsightPair>
      <InsightPair>
        {data.insights.sessions.slice(-30).filter(p => p.minutes !== null).length >= 5 ? <SessionsCard data={data.insights} /> : null}
        {data.insights.scatter ? <GenreScatterCard data={data.insights.scatter} /> : null}
      </InsightPair>
      <InsightPair>
        {data.insights.badges.length >= 2 ? <BadgesCard data={data.insights} /> : null}
        {data.insights.passes.length ? <PassPricesCard data={data.insights} /> : null}
      </InsightPair>

      <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none">
        <CardHeader className="border-b border-border/60 p-4">
          <CardTitle className="m-0 text-base font-semibold text-foreground">Bloxodes pages for this game</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <RelatedLinks links={data.relatedLinks} />
        </CardContent>
      </Card>

      {data.similarGames.length || data.sameCreator.length ? (
        <Fragment>
          {data.similarGames.length ? <GameListPanel title="Similar games" games={data.similarGames} /> : null}
          {data.sameCreator.length ? <GameListPanel title="Same creator" games={data.sameCreator} /> : null}
        </Fragment>
      ) : null}
      </section>
      </StatsContentLayout>
    </div>
  );
}
