import Link from "next/link";
import { BadgeCheck, BarChart3, Clock3, ExternalLink, Heart, ShoppingBag } from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StatsContentLayout } from "./StatsContentLayout";
import { StatsItemChartPanel } from "./StatsItemChartPanel";
import { type StatsItemDetailData } from "@/lib/stats";
import { formatCompactNumber, formatDelta, formatFullNumber } from "@/lib/stats-format";
import {
  DeltaPill,
  MetricCard,
  formatRelativeStatsDate,
  itemImage,
  itemPriceLabel,
  itemStatsHref,
  prettyStatsItemLabel
} from "./StatsViewPrimitives";

export function StatsItemDetailView({ data }: { data: StatsItemDetailData }) {
  const { item } = data;
  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Stats", href: "/stats" },
    { label: "Items", href: "/stats/items" },
    { label: item.name, href: null }
  ];

  return (
    <div className="stats-surface space-y-6">
      <header className="space-y-4">
        <PageBreadcrumb items={breadcrumbItems} className="text-xs uppercase tracking-[0.22em] text-muted" />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            {itemImage(item, 86, "eager")}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="rounded-md">{prettyStatsItemLabel(item.category)}</Badge>
                <Badge variant="outline" className="rounded-md">{prettyStatsItemLabel(item.subcategory)}</Badge>
                {item.itemStatsTier ? <Badge className="rounded-md">{item.itemStatsTier}</Badge> : null}
              </div>
              <h1 className="mt-3 mb-0 text-3xl font-semibold leading-tight text-foreground md:text-4xl">{item.name}</h1>
              <p className="mt-2 max-w-3xl text-sm text-muted">{item.description || `${item.name} Roblox marketplace stats, price signals, resale history, and favorites tracked by Bloxodes.`}</p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
                <span>{item.itemType} #{item.assetId}</span>
                <span>{item.creatorName}</span>
                {item.creatorHasVerifiedBadge ? <span className="inline-flex items-center gap-1 text-accent"><BadgeCheck className="h-4 w-4" aria-hidden />Verified</span> : null}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button asChild variant="outline" className="rounded-md">
              <Link href="/stats/items">All items</Link>
            </Button>
            <Button asChild className="rounded-md">
              <Link href={item.robloxUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" aria-hidden />Roblox
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <StatsContentLayout title={item.name} canonicalPath={itemStatsHref(item)}>
      <section id="article-body" className="stats-stream">

      <div className="stats-metrics grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Favorites" value={formatFullNumber(item.favoriteCount)} detail={item.favoriteChange24h != null ? `${formatDelta(item.favoriteChange24h)} in 24h` : "Current tracked count"} icon={Heart} />
        <MetricCard label="Price" value={itemPriceLabel(item.priceRobux)} detail={item.priceChange24h != null ? `${formatDelta(item.priceChange24h)} in 24h` : item.priceStatus || "Marketplace price"} icon={ShoppingBag} />
        <MetricCard label="Lowest resale" value={item.hasResellers ? itemPriceLabel(item.lowestResalePriceRobux) : "No resale"} detail={item.resaleChange24h != null ? `${formatDelta(item.resaleChange24h)} in 24h` : "Reseller floor price"} icon={BarChart3} />
        <MetricCard label="Refreshed" value={formatRelativeStatsDate(item.lastItemStatsRefreshedAt ?? item.lastSeenAt)} detail={item.lastResaleDataFetchedAt ? `Resale ${formatRelativeStatsDate(item.lastResaleDataFetchedAt)}` : "Stats refresh status"} icon={Clock3} />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none">
          <CardHeader><CardTitle className="text-base">Ranks</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><span className="text-muted">Favorites rank</span><span className="font-semibold">{item.globalFavoritesRank ? `#${formatFullNumber(item.globalFavoritesRank)}` : "Not indexed"}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted">Resale rank</span><span className="font-semibold">{item.globalResaleRank ? `#${formatFullNumber(item.globalResaleRank)}` : "Not indexed"}</span></div>
          </CardContent>
        </Card>
        <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none">
          <CardHeader><CardTitle className="text-base">24h movement</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <DeltaPill value={item.favoriteChange24h} />
            <DeltaPill value={item.priceChange24h} />
            <DeltaPill value={item.resaleChange24h} />
          </CardContent>
        </Card>
        <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none">
          <CardHeader><CardTitle className="text-base">Supply</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><span className="text-muted">Total quantity</span><span className="font-semibold">{formatFullNumber(item.totalQuantity)}</span></div>
            <div className="flex justify-between gap-3"><span className="text-muted">Available</span><span className="font-semibold">{formatFullNumber(item.unitsAvailableForConsumption)}</span></div>
          </CardContent>
        </Card>
      </div>

      <StatsItemChartPanel hourlyPoints={data.hourlyPoints} dailyPoints={data.dailyPoints} resalePoints={data.resalePoints} />

      {data.similarItems.length ? (
        <Card className="rounded-lg border-border/70 bg-surface/80 shadow-none">
          <CardHeader><CardTitle className="text-base">Similar items</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.similarItems.map((similar) => (
              <Link key={similar.assetId} href={itemStatsHref(similar)} className="flex min-w-0 gap-3 rounded-lg border border-border/70 bg-background/40 p-3 hover:border-accent/50">
                {itemImage(similar, 44)}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-foreground">{similar.name}</span>
                  <span className="mt-1 block text-xs text-muted">{formatCompactNumber(similar.favoriteCount)} favorites</span>
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      ) : null}
      </section>
      </StatsContentLayout>
    </div>
  );
}
