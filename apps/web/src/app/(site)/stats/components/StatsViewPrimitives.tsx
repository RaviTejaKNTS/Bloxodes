// Every stats view imports this file. Keep chart panels and Recharts out of it.
import { RemoteIcon } from "@/components/RemoteIcon";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import "@/styles/ads-stats.css";
import { StatsItemImage } from "./StatsItemImage";
import { type StatsGame, type StatsItem, STATS_PAGE_SIZE } from "@/lib/stats";
import {
  formatCompactNumber,
  formatDelta,
  formatDeltaPercent,
  formatFullNumber,
  formatPercent
} from "@/lib/stats-format";
import { cn } from "@/lib/utils";

/**
 * Split a page of ranking rows into fixed-size ad chunks. There are always enough chunks for a full
 * page, so filters that return fewer rows keep the same #article-body children (empty ones are hidden),
 * and a page with more rows than expected gets more chunks instead of losing rows.
 */
export function statsChunks<T>(rows: T[], size: number): T[][] {
  const count = Math.ceil(Math.max(rows.length, STATS_PAGE_SIZE, 1) / size);
  return Array.from({ length: count }, (_, index) => rows.slice(index * size, (index + 1) * size));
}

export function StatsPageShell({ children }: { children: ReactNode }) {
  return <div className="w-full">{children}</div>;
}

export function gameImage(game: Pick<StatsGame, "iconUrl" | "name">, size = 44, loading: "eager" | "lazy" = "lazy") {
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border/70 bg-background text-sm font-semibold text-muted" style={{ width: size, height: size }}>
      <RemoteIcon src={game.iconUrl} alt={`${game.name} icon`} size={size} loading={loading}
        className="h-full w-full object-cover" fallback={game.name.charAt(0)} />
    </span>
  );
}

export function itemImage(item: Pick<StatsItem, "thumbnailUrl" | "name">, size = 44, loading: "eager" | "lazy" = "lazy") {
  return (
    <StatsItemImage
      src={item.thumbnailUrl}
      alt={`${item.name} thumbnail`}
      size={size}
      loading={loading}
    />
  );
}

export function itemStatsHref(item: Pick<StatsItem, "assetId" | "itemType">) {
  const routeId = item.itemType === "Bundle" ? Math.abs(item.assetId) : item.assetId;
  return `/stats/items/${routeId}`;
}

/** A ranking page shows hundreds of these, so the arrow is text. An inline SVG icon here added about 78 KB of HTML. */
export function DeltaPill({ value, percent }: { value?: number | null; percent?: number | null }) {
  const positive = typeof value === "number" && value > 0;
  const negative = typeof value === "number" && value < 0;
  // U+FE0E keeps phones from swapping the arrows for emoji.
  const arrow = positive ? "\u2197\uFE0E" : negative ? "\u2198\uFE0E" : "\u2022";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold",
        positive && "bg-emerald-500/10 text-emerald-500",
        negative && "bg-rose-500/10 text-rose-500",
        !positive && !negative && "bg-secondary text-muted"
      )}
    >
      <span className="w-3.5 text-center leading-none" aria-hidden="true">{arrow}</span>
      {percent != null ? formatDeltaPercent(percent) : formatDelta(value)}
    </span>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  href
}: {
  label: string;
  value: ReactNode;
  detail?: string | null;
  icon: LucideIcon;
  href?: string;
}) {
  const card = (
    <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none transition hover:border-accent/70 hover:bg-surface">
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
          <Icon className="h-4 w-4 text-accent" aria-hidden />
        </div>
        <p className="mt-3 text-2xl font-semibold leading-none text-foreground">{value}</p>
        {detail ? <p className="mt-2 text-xs font-medium text-muted">{detail}</p> : null}
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link href={href} className="group block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background" aria-label={label}>
        {card}
      </Link>
    );
  }

  return card;
}

export function formatStatsDate(value?: string | null) {
  if (!value) return "Not tracked";
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatRelativeStatsDate(value?: string | null) {
  if (!value) return "Not tracked";
  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  if (!Number.isFinite(diffMs)) return "Not tracked";
  const minutes = Math.max(0, Math.round(diffMs / 60000));
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 60) return `${days}d ago`;
  return formatStatsDate(value);
}

function CompactGameRow({ game, rank, metric }: { game: StatsGame; rank?: number | null; metric?: "playing" | "trend" | "visits" }) {
  const primary = metric === "visits" ? formatCompactNumber(game.visits) : formatCompactNumber(game.playing);
  return (
    <Link
      prefetch={false}
      href={`/stats/games/${game.slug}`}
      className="group grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 rounded-lg border border-border/60 bg-background/35 px-3 py-3 transition hover:border-accent/70 hover:bg-background/65 sm:grid-cols-[auto_auto_minmax(0,1fr)_auto]"
    >
      <span className="w-7 shrink-0 text-center text-xs font-bold text-muted">#{rank ?? game.rank ?? "-"}</span>
      {gameImage(game, 40)}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground group-hover:text-accent">{game.name}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
          {game.genre ? <span>{game.genre}</span> : null}
          {game.ratingPercent != null ? <span>{formatPercent(game.ratingPercent)} rating</span> : null}
        </span>
      </span>
      <span className="col-span-3 flex min-w-0 items-center justify-between gap-3 rounded-md bg-surface/60 px-2 py-1.5 text-left sm:col-span-1 sm:block sm:bg-transparent sm:p-0 sm:text-right">
        <span className="block text-sm font-semibold text-foreground">{metric === "trend" ? game.trendScore : primary}</span>
        <span className="block sm:mt-1"><DeltaPill value={game.growth24h} percent={game.growth24hPercent} /></span>
      </span>
    </Link>
  );
}

export function GameListPanel({
  title,
  subtitle,
  games,
  metric,
  href
}: {
  title: string;
  subtitle?: string;
  games: StatsGame[];
  metric?: "playing" | "trend" | "visits";
  href?: string;
}) {
  return (
    <>
    {Array.from({ length: Math.max(1, Math.ceil(games.length / 5)) }, (_, groupIndex) => (
    <Card key={groupIndex} className={cn("stats-list-chunk rounded-lg border-border/70 bg-surface/80 shadow-none", groupIndex === 0 && "stats-chunk-first", (groupIndex + 1) * 5 >= games.length && "stats-chunk-last")}>
      {groupIndex === 0 ? (
      <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-border/60 p-4">
        <div className="min-w-0">
          <CardTitle className="m-0 text-base font-semibold text-foreground">{title}</CardTitle>
          {subtitle ? <p className="mt-1 text-xs font-medium text-muted">{subtitle}</p> : null}
        </div>
        {href ? (
          <Button asChild variant="outline" size="icon" className="h-8 w-8 shrink-0 rounded-md border-border/70 bg-background/80 text-muted shadow-none hover:border-accent/70 hover:text-accent">
            <Link href={href} aria-label={`View full ${title.toLowerCase()} list`}>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </Button>
        ) : null}
      </CardHeader>
      ) : null}
      <CardContent className="stats-list-content space-y-2 p-3">
        {games.length ? games.slice(groupIndex * 5, (groupIndex + 1) * 5).map((game, index) => <CompactGameRow key={game.universeId} game={game} rank={groupIndex * 5 + index + 1} metric={metric} />) : (
          <div className="rounded-lg border border-dashed border-border/70 p-6 text-center text-sm text-muted">Not enough hourly movement yet.</div>
        )}
      </CardContent>
    </Card>
    ))}
    </>
  );
}

export function prettyStatsItemLabel(value: string | null | undefined) {
  if (!value) return "All";
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\bT Shirt\b/g, "T-Shirt")
    .replace(/\bDress Skirt\b/g, "Dresses & skirts")
    .replace(/\bBody Parts Bundles\b/g, "Full bodies")
    .replace(/\bAvatar Animations\b/g, "Avatar animations")
    .trim();
}

export function itemPriceLabel(value: number | null | undefined) {
  if (value == null) return "-";
  if (value === 0) return "Free";
  return `R$ ${formatFullNumber(value)}`;
}
