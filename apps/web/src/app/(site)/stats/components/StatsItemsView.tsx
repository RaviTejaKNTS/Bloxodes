import Link from "next/link";
import { BadgeCheck, BarChart3, ChevronDown, ExternalLink, Search } from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatsTableScrollSync } from "./StatsTableScrollSync";
import { StatsGamesAutoSubmit } from "./StatsGamesAutoSubmit";
import {
  STATS_ITEM_CATEGORY_OPTIONS,
  STATS_ITEM_CREATOR_OPTIONS,
  STATS_ITEM_SALE_OPTIONS,
  STATS_ITEM_SORT_OPTIONS,
  STATS_ITEM_SUBCATEGORY_OPTIONS,
  type StatsItem,
  type StatsItemSortKey,
  type StatsItemsPageData
} from "@/lib/stats";
import { formatCompactNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import {
  formatRelativeStatsDate,
  itemImage,
  itemPriceLabel,
  itemStatsHref,
  prettyStatsItemLabel,
  statsChunks
} from "./StatsViewPrimitives";

function itemPageHref(
  data: StatsItemsPageData,
  page: number,
  overrides: Partial<Pick<StatsItemsPageData["filters"], "sort" | "category" | "subcategory" | "sale" | "creator">> = {}
) {
  const params = new URLSearchParams();
  if (data.filters.q) params.set("q", data.filters.q);
  const sort = overrides.sort ?? data.filters.sort;
  const category = overrides.category ?? data.filters.category;
  const subcategory = overrides.subcategory ?? data.filters.subcategory;
  const sale = overrides.sale ?? data.filters.sale;
  const creator = overrides.creator ?? data.filters.creator;
  if (sort !== "favorites") params.set("sort", sort);
  if (category) params.set("category", category);
  if (subcategory) params.set("subcategory", subcategory);
  if (sale !== "all") params.set("sale", sale);
  if (creator !== "all") params.set("creator", creator);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/stats/items?${query}` : "/stats/items";
}

function StatsItemSortableTableHead({
  data,
  sort,
  label,
  className,
  continuation = false
}: {
  data: StatsItemsPageData;
  sort: StatsItemSortKey;
  label: string;
  className?: string;
  continuation?: boolean;
}) {
  if (continuation) return <TableHead className={className}>{label}</TableHead>;
  const active = sort === data.filters.sort;
  return (
    <TableHead className={className}>
      <Link
        prefetch={false}
        href={itemPageHref(data, 1, { sort })}
        className={cn(
          "inline-flex w-full items-center justify-end gap-1 rounded-sm text-muted transition hover:text-foreground focus:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          active && "text-foreground"
        )}
        aria-label={`Sort by ${label}`}
      >
        <span>{label}</span>
        {active ? <ChevronDown className="h-3.5 w-3.5" aria-hidden /> : null}
      </Link>
    </TableHead>
  );
}

function StatsItemMobileCard({ item }: { item: StatsItem }) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/35 px-3 py-3">
      <div className="flex items-start gap-3">
        <span className="w-7 shrink-0 pt-1 text-center text-xs font-bold text-muted">#{item.rank ?? "-"}</span>
        {itemImage(item, 44)}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link prefetch={false} href={itemStatsHref(item)} className="mb-0 truncate text-sm font-semibold text-foreground hover:text-accent">
              {item.name}
            </Link>
            {item.creatorHasVerifiedBadge ? <Badge variant="secondary" className="rounded-md px-1.5 py-0 text-[10px]"><BadgeCheck className="mr-1 h-3 w-3" aria-hidden />Verified</Badge> : null}
          </div>
          <p className="mt-0.5 text-xs text-muted">{prettyStatsItemLabel(item.category)} / {prettyStatsItemLabel(item.subcategory)}</p>
          <p className="mt-1 truncate text-xs text-muted">{item.creatorName}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="mb-0 text-sm font-semibold text-foreground">{formatCompactNumber(item.favoriteCount)}</p>
          <p className="text-[11px] font-medium text-muted">favorites</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/50 pt-3 text-xs sm:grid-cols-3">
        <span>
          <span className="block font-medium uppercase tracking-[0.08em] text-muted">Price</span>
          <span className="mt-1 block font-semibold text-foreground">{itemPriceLabel(item.priceRobux)}</span>
        </span>
        <span>
          <span className="block font-medium uppercase tracking-[0.08em] text-muted">Resale</span>
          <span className="mt-1 block font-semibold text-foreground">{item.hasResellers ? itemPriceLabel(item.lowestResalePriceRobux) : "-"}</span>
        </span>
        <span>
          <span className="block font-medium uppercase tracking-[0.08em] text-muted">Seen</span>
          <span className="mt-1 block font-semibold text-foreground">{formatRelativeStatsDate(item.lastSeenAt)}</span>
        </span>
      </div>
      <Button asChild variant="outline" className="mt-3 h-9 w-full rounded-md">
        <Link prefetch={false} href={itemStatsHref(item)}>
          <BarChart3 className="mr-2 h-4 w-4" aria-hidden />Stats
        </Link>
      </Button>
    </div>
  );
}

export function StatsItemsView({ data }: { data: StatsItemsPageData }) {
  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Stats", href: "/stats" },
    { label: "Items", href: null }
  ];
  const formStateKey = [data.filters.q, data.filters.sort, data.filters.category, data.filters.subcategory, data.filters.sale, data.filters.creator].join("\u0002");
  const subcategoryOptions = data.filters.category
    ? STATS_ITEM_SUBCATEGORY_OPTIONS[data.filters.category] ?? []
    : Object.values(STATS_ITEM_SUBCATEGORY_OPTIONS).flat();

  return (
    <form action="/stats/items" className="stats-surface space-y-5" data-stats-games-form>
      <StatsGamesAutoSubmit />
      <StatsTableScrollSync />
      <header key={`${formStateKey}-header`} className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <PageBreadcrumb items={breadcrumbItems} className="text-xs uppercase tracking-[0.22em] text-muted" />
          <div>
            <h1 className="mb-0 text-3xl font-semibold leading-tight text-foreground md:text-4xl">Roblox item stats</h1>
            <p className="mt-2 text-sm font-medium text-muted">
              Search Roblox marketplace items by favorites, price, resale, category, creator, and recent catalog sightings.
            </p>
          </div>
        </div>
        <div className="flex w-full max-w-xl gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" type="search" defaultValue={data.filters.q} placeholder="Search items" className="h-10 rounded-md border-0 bg-surface pl-9 shadow-none" />
          </div>
          <Button type="submit" className="h-10 rounded-md px-4">Search</Button>
        </div>
      </header>

      <div key={`${formStateKey}-filters`} className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Category</label>
            <Select name="category" defaultValue={data.filters.category || "all"}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {STATS_ITEM_CATEGORY_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Type</label>
            <Select name="subcategory" defaultValue={data.filters.subcategory || "all"}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Item type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {subcategoryOptions.map((option) => <SelectItem key={`${option.value}-${option.label}`} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Sale</label>
            <Select name="sale" defaultValue={data.filters.sale}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Sale state" />
              </SelectTrigger>
              <SelectContent>
                {STATS_ITEM_SALE_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Creator</label>
            <Select name="creator" defaultValue={data.filters.creator}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Creator" />
              </SelectTrigger>
              <SelectContent>
                {STATS_ITEM_CREATOR_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Sort by</label>
            <Select name="sort" defaultValue={data.filters.sort}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                {STATS_ITEM_SORT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button asChild type="button" variant="ghost" className="h-10 rounded-md px-4">
          <Link prefetch={false} href="/stats/items" data-stats-games-reset>Reset</Link>
        </Button>
      </div>

      <section id="article-body" className="stats-stream">
        {statsChunks(data.items, 17).map((rows, index, chunks) => {
          return (
            <div key={`table-${index}`} hidden={index > 0 && !rows.length} className={cn("stats-ranking-chunk", index === 0 && "stats-chunk-first", (index === chunks.length - 1 || (index + 1) * 17 >= data.items.length) && "stats-chunk-last")}>
          <Table aria-label="Roblox items rankings" className="min-w-[1240px] table-fixed">
            <colgroup>{[64, 340, 180, 120, 110, 110, 170, 112, 96].map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-center">Rank</TableHead>
                <TableHead className="min-w-[340px] text-left">Item</TableHead>
                <TableHead className="min-w-[180px] text-left">Creator</TableHead>
                <StatsItemSortableTableHead continuation={index > 0} data={data} sort="favorites" label="Favorites" className="min-w-[120px] text-right" />
                <StatsItemSortableTableHead continuation={index > 0} data={data} sort="price_high" label="Price" className="min-w-[110px] text-right" />
                <StatsItemSortableTableHead continuation={index > 0} data={data} sort="resale_low" label="Resale" className="min-w-[110px] text-right" />
                <TableHead className="min-w-[170px] text-left">Category</TableHead>
                <StatsItemSortableTableHead continuation={index > 0} data={data} sort="updated" label="Seen" className="min-w-[112px] text-right" />
                <TableHead className="min-w-[96px] text-right">Roblox</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((item) => (
                <TableRow key={item.assetId} className="border-border/60 hover:bg-background/40">
                  <TableCell className="w-16 text-center font-mono text-xs text-muted">#{item.rank ?? "-"}</TableCell>
                  <TableCell className="min-w-[340px] align-middle">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link prefetch={false} href={itemStatsHref(item)} aria-label={`Open stats for ${item.name}`}>
                        {itemImage(item, 42)}
                      </Link>
                      <div className="min-w-0">
                        <Link prefetch={false} href={itemStatsHref(item)} className="block truncate text-sm font-semibold text-foreground hover:text-accent">
                          {item.name}
                        </Link>
                        <p className="mt-0.5 truncate text-xs text-muted">{item.itemType} #{item.assetId}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="min-w-[180px]">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm text-foreground">{item.creatorName}</span>
                      {item.creatorHasVerifiedBadge ? <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden /> : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-semibold">{formatCompactNumber(item.favoriteCount)}</TableCell>
                  <TableCell className="text-right">{itemPriceLabel(item.priceRobux)}</TableCell>
                  <TableCell className="text-right">{item.hasResellers ? itemPriceLabel(item.lowestResalePriceRobux) : <span className="text-muted">-</span>}</TableCell>
                  <TableCell className="min-w-[170px]">
                    <span className="block text-sm text-foreground">{prettyStatsItemLabel(item.category)}</span>
                    <span className="text-xs text-muted">{prettyStatsItemLabel(item.subcategory)}</span>
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted">{formatRelativeStatsDate(item.lastSeenAt)}</TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="ghost" size="sm" className="h-8 rounded-md px-2">
                      <Link href={item.robloxUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${item.name} on Roblox`}>
                        <ExternalLink className="h-4 w-4" aria-hidden />
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
              {index === 0 && !rows.length ? <div className="p-8 text-center text-sm text-muted">No items match the current filters.</div> : null}
            </div>
          );
        })}
        {statsChunks(data.items, 3).map((rows, index, chunks) => {
          return (
            <div key={`cards-${index}`} hidden={index > 0 && !rows.length} className={cn("stats-mobile-chunk", index === 0 && "stats-chunk-first", (index === chunks.length - 1 || (index + 1) * 3 >= data.items.length) && "stats-chunk-last")}>
              <div className="space-y-2 p-3" role="list">
                {rows.map(item => <div key={item.assetId} role="listitem"><StatsItemMobileCard item={item} /></div>)}
              </div>
              {index === 0 && !rows.length ? <div className="p-8 text-center text-sm text-muted">No items match the current filters.</div> : null}
            </div>
          );
        })}

      <div hidden={data.totalPages <= 1}>
      {data.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>Page {data.page} of {data.totalPages}</span>
          <div className="flex gap-2">
            <Button asChild variant="outline" className="rounded-md" aria-disabled={data.page <= 1}>
              <Link prefetch={false} href={itemPageHref(data, Math.max(1, data.page - 1))}>Previous</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-md" aria-disabled={data.page >= data.totalPages}>
              <Link prefetch={false} href={itemPageHref(data, Math.min(data.totalPages, data.page + 1))}>Next</Link>
            </Button>
          </div>
        </div>
      ) : null}
      </div>
      </section>
    </form>
  );
}
