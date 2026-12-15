import Link from "next/link";
import { BadgeCheck, ChevronDown, Search } from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatsContentLayout } from "./StatsContentLayout";
import { StatsTableScrollSync } from "./StatsTableScrollSync";
import { StatsGamesAutoSubmit } from "./StatsGamesAutoSubmit";
import {
  STATS_CREATOR_SORT_OPTIONS,
  type StatsCreator,
  type StatsCreatorSortKey,
  type StatsCreatorTypeFilter,
  type StatsCreatorsPageData
} from "@/lib/stats";
import { formatCompactNumber, formatFullNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import {
  formatRelativeStatsDate,
  gameImage,
  statsChunks
} from "./StatsViewPrimitives";

function creatorTypeLabel(value: StatsCreatorTypeFilter | string) {
  if (value === "group") return "Group";
  if (value === "user") return "User";
  return "All creators";
}

function creatorPageHref(data: StatsCreatorsPageData, page: number, overrides: { sort?: StatsCreatorSortKey; creatorType?: StatsCreatorTypeFilter } = {}) {
  const params = new URLSearchParams();
  const sort = overrides.sort ?? data.filters.sort;
  const creatorType = overrides.creatorType ?? data.filters.creatorType;
  if (page > 1) params.set("page", String(page));
  if (data.filters.q) params.set("q", data.filters.q);
  if (sort !== "playing") params.set("sort", sort);
  if (creatorType !== "all") params.set("type", creatorType);
  const query = params.toString();
  return query ? `/stats/creators?${query}` : "/stats/creators";
}

function CreatorSortableTableHead({
  data,
  sort,
  label,
  className,
  continuation = false
}: {
  data: StatsCreatorsPageData;
  sort: StatsCreatorSortKey;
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
        href={creatorPageHref(data, 1, { sort })}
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

function StatsCreatorMobileCard({ creator }: { creator: StatsCreator }) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/35 px-3 py-3">
      <div className="flex items-start gap-3">
        <span className="w-7 shrink-0 pt-1 text-center text-xs font-bold text-muted">#{creator.rank ?? "-"}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mb-0 truncate text-sm font-semibold text-foreground">{creator.creatorName}</p>
            {creator.hasVerifiedBadge ? <Badge variant="secondary" className="rounded-md px-1.5 py-0 text-[10px]"><BadgeCheck className="mr-1 h-3 w-3" aria-hidden />Verified</Badge> : null}
          </div>
          <p className="mt-0.5 text-xs text-muted">{creatorTypeLabel(creator.creatorType)} creator</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="mb-0 text-sm font-semibold text-foreground">{formatCompactNumber(creator.playing)}</p>
          <p className="text-[11px] font-medium text-muted">players</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/50 pt-3 text-xs sm:grid-cols-3">
        <span>
          <span className="block font-medium uppercase tracking-[0.08em] text-muted">Games</span>
          <span className="mt-1 block font-semibold text-foreground">{formatFullNumber(creator.gameCount)}</span>
        </span>
        <span>
          <span className="block font-medium uppercase tracking-[0.08em] text-muted">Visits</span>
          <span className="mt-1 block font-semibold text-foreground">{formatCompactNumber(creator.visits)}</span>
        </span>
        <span>
          <span className="block font-medium uppercase tracking-[0.08em] text-muted">Members</span>
          <span className="mt-1 block font-semibold text-foreground">{creator.memberCount == null ? "-" : formatCompactNumber(creator.memberCount)}</span>
        </span>
      </div>
      {creator.topGame ? (
        <Link prefetch={false} href={`/stats/games/${creator.topGame.slug}`} className="mt-3 flex items-center gap-2 rounded-md border border-border/50 bg-surface/60 p-2 transition hover:border-accent/70">
          {gameImage(creator.topGame, 32)}
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold text-foreground">{creator.topGame.name}</span>
            <span className="block text-[11px] text-muted">{formatCompactNumber(creator.topGame.playing)} players</span>
          </span>
        </Link>
      ) : null}
    </div>
  );
}

export function StatsCreatorsView({ data }: { data: StatsCreatorsPageData }) {
  const title =
    data.filters.creatorType === "group"
      ? "Roblox group creator stats"
      : data.filters.creatorType === "user"
        ? "Roblox user creator stats"
        : "Roblox creator stats";
  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Stats", href: "/stats" },
    { label: "Creators", href: data.filters.creatorType !== "all" ? "/stats/creators" : null },
    ...(data.filters.creatorType !== "all" ? [{ label: creatorTypeLabel(data.filters.creatorType), href: null }] : [])
  ];
  const formStateKey = [data.filters.q, data.filters.sort, data.filters.creatorType].join("\u0002");
  const typeOptions: Array<{ value: StatsCreatorTypeFilter; label: string }> = [
    { value: "all", label: "All creators" },
    { value: "group", label: "Groups" },
    { value: "user", label: "Users" }
  ];

  return (
    <StatsContentLayout title={title} canonicalPath="/stats/creators">
    <form action="/stats/creators" className="stats-surface space-y-5" data-stats-games-form>
      <StatsGamesAutoSubmit />
      <StatsTableScrollSync />
      <header key={`${formStateKey}-header`} className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <PageBreadcrumb items={breadcrumbItems} className="text-xs uppercase tracking-[0.22em] text-muted" />
          <div>
            <h1 className="mb-0 text-3xl font-semibold leading-tight text-foreground md:text-4xl">{title}</h1>
            <p className="mt-2 text-sm font-medium text-muted">
              Sort Roblox creators by live players, visits, favorites, tracked games, and group size.
            </p>
          </div>
        </div>
        <div className="flex w-full max-w-xl gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input name="q" type="search" defaultValue={data.filters.q} placeholder="Search creators" className="h-10 rounded-md border-0 bg-surface pl-9 shadow-none" />
          </div>
          <Button type="submit" className="h-10 rounded-md px-4">Search</Button>
        </div>
      </header>

      <div key={`${formStateKey}-filters`} className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="grid flex-1 gap-2 sm:grid-cols-2 md:max-w-2xl">
          <div className="space-y-1">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Type</label>
            <Select name="type" defaultValue={data.filters.creatorType}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Creator type" />
              </SelectTrigger>
              <SelectContent>
                {typeOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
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
                {STATS_CREATOR_SORT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Button asChild type="button" variant="ghost" className="h-10 rounded-md px-4">
          <Link prefetch={false} href="/stats/creators" data-stats-games-reset>Reset</Link>
        </Button>
      </div>

      <section id="article-body" className="stats-stream">
        {statsChunks(data.creators, 17).map((rows, index, chunks) => {
          return (
            <div key={`table-${index}`} hidden={index > 0 && !rows.length} className={cn("stats-ranking-chunk", index === 0 && "stats-chunk-first", (index === chunks.length - 1 || (index + 1) * 17 >= data.creators.length) && "stats-chunk-last")}>
          <Table aria-label="Roblox creators rankings" className="min-w-[1180px] table-fixed">
            <colgroup>{[64, 300, 110, 100, 120, 120, 260, 120, 112].map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 text-center">Rank</TableHead>
                <TableHead className="min-w-[300px] text-left">Creator</TableHead>
                <CreatorSortableTableHead continuation={index > 0} data={data} sort="playing" label="CCU" className="min-w-[110px] text-right" />
                <CreatorSortableTableHead continuation={index > 0} data={data} sort="games" label="Games" className="min-w-[100px] text-right" />
                <CreatorSortableTableHead continuation={index > 0} data={data} sort="visits" label="Visits" className="min-w-[120px] text-right" />
                <CreatorSortableTableHead continuation={index > 0} data={data} sort="favorites" label="Favorites" className="min-w-[120px] text-right" />
                <TableHead className="min-w-[260px] text-left">Top game</TableHead>
                <CreatorSortableTableHead continuation={index > 0} data={data} sort="members" label="Members" className="min-w-[120px] text-right" />
                <TableHead className="min-w-[112px] text-right">Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((creator) => (
                <TableRow key={creator.creatorKey} className="border-border/60 hover:bg-background/40">
                  <TableCell className="w-16 text-center font-mono text-xs text-muted">#{creator.rank ?? "-"}</TableCell>
                  <TableCell className="min-w-[300px] align-middle">
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-semibold text-foreground">{creator.creatorName}</span>
                        {creator.hasVerifiedBadge ? <Badge variant="secondary" className="rounded-md px-1.5 py-0 text-[10px]"><BadgeCheck className="mr-1 h-3 w-3" aria-hidden />Verified</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{creatorTypeLabel(creator.creatorType)} creator</p>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-semibold">{formatCompactNumber(creator.playing)}</TableCell>
                  <TableCell className="text-right">{formatFullNumber(creator.gameCount)}</TableCell>
                  <TableCell className="text-right">{formatCompactNumber(creator.visits)}</TableCell>
                  <TableCell className="text-right">{formatCompactNumber(creator.favorites)}</TableCell>
                  <TableCell className="min-w-[260px]">
                    {creator.topGame ? (
                      <Link prefetch={false} href={`/stats/games/${creator.topGame.slug}`} className="flex items-center gap-3">
                        {gameImage(creator.topGame, 34)}
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-foreground hover:text-accent">{creator.topGame.name}</span>
                          <span className="text-xs text-muted">{formatCompactNumber(creator.topGame.playing)} players</span>
                        </span>
                      </Link>
                    ) : (
                      <span className="text-sm text-muted">Not tracked</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">{creator.memberCount == null ? <span className="text-muted">-</span> : formatCompactNumber(creator.memberCount)}</TableCell>
                  <TableCell className="text-right text-xs text-muted">{formatRelativeStatsDate(creator.lastStatsRefreshedAt ?? creator.indexedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
              {index === 0 && !rows.length ? <div className="p-8 text-center text-sm text-muted">No creators match the current filters.</div> : null}
            </div>
          );
        })}
        {statsChunks(data.creators, 3).map((rows, index, chunks) => {
          return (
            <div key={`cards-${index}`} hidden={index > 0 && !rows.length} className={cn("stats-mobile-chunk", index === 0 && "stats-chunk-first", (index === chunks.length - 1 || (index + 1) * 3 >= data.creators.length) && "stats-chunk-last")}>
              <div className="space-y-2 p-3" role="list">
                {rows.map(creator => <div key={creator.creatorKey} role="listitem"><StatsCreatorMobileCard creator={creator} /></div>)}
              </div>
              {index === 0 && !rows.length ? <div className="p-8 text-center text-sm text-muted">No creators match the current filters.</div> : null}
            </div>
          );
        })}

      <div hidden={data.totalPages <= 1}>
      {data.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>Page {data.page} of {data.totalPages}</span>
          <div className="flex gap-2">
            <Button asChild variant="outline" className="rounded-md" aria-disabled={data.page <= 1}>
              <Link prefetch={false} href={creatorPageHref(data, Math.max(1, data.page - 1))}>Previous</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-md" aria-disabled={data.page >= data.totalPages}>
              <Link prefetch={false} href={creatorPageHref(data, Math.min(data.totalPages, data.page + 1))}>Next</Link>
            </Button>
          </div>
        </div>
      ) : null}
      </div>
      </section>
    </form>
    </StatsContentLayout>
  );
}
