import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { PageBreadcrumb } from "@/components/PageBreadcrumb";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatsTableScrollSync } from "./StatsTableScrollSync";
import { StatsGamesAutoSubmit } from "./StatsGamesAutoSubmit";
import {
  statsGamesSeoTitle,
  DEFAULT_STATS_GAME_COLUMNS,
  STATS_GAME_COLUMN_OPTIONS,
  STATS_SORT_OPTIONS,
  type StatsGame,
  type StatsGameColumnKey,
  type StatsGamesPageData,
  type StatsSortKey,
  type StatsSubgenreOption
} from "@/lib/stats";
import { formatCompactNumber, formatPercent } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import {
  DeltaPill,
  formatRelativeStatsDate,
  formatStatsDate,
  gameImage,
  statsChunks
} from "./StatsViewPrimitives";

function selectedSummary(selected: string[], fallback: string) {
  if (!selected.length) return fallback;
  if (selected.length === 1) return selected[0];
  return `${selected.length} selected`;
}

function MultiCheckboxPanel({
  label,
  name,
  summary,
  options,
  selected,
  emptyLabel
}: {
  label: string;
  name: string;
  summary: string;
  options: Array<{ value: string; label: string; detail?: string | null }>;
  selected: string[];
  emptyLabel: string;
}) {
  const selectedSet = new Set(selected);
  const stateKey = `${name}:${selected.join("\u0001")}`;
  return (
    <div key={stateKey} className="min-w-0 space-y-1">
      <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</label>
      <details className="group relative">
        <summary className="flex h-10 cursor-pointer list-none items-center justify-between gap-3 rounded-md border border-border/80 bg-surface/60 px-3 text-sm font-medium text-foreground shadow-none transition hover:border-border hover:bg-surface marker:hidden">
          <span className="truncate">{summary}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" aria-hidden />
        </summary>
        <div className="absolute z-30 mt-2 max-h-80 w-full min-w-[260px] overflow-y-auto rounded-md border border-border/80 bg-popover p-2 text-popover-foreground shadow-xl">
          {options.length ? options.map((option) => (
            <label key={`${name}-${option.value}-${option.detail ?? ""}`} className="flex cursor-pointer items-start gap-2 rounded-md px-2 py-2 text-sm hover:bg-secondary/70">
              <input
                type="checkbox"
                name={name}
                value={option.value}
                defaultChecked={selectedSet.has(option.value)}
                className="mt-0.5 h-4 w-4 rounded border-border bg-background accent-current"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground">{option.label}</span>
                {option.detail ? <span className="mt-0.5 block truncate text-xs text-muted">{option.detail}</span> : null}
              </span>
            </label>
          )) : (
            <p className="px-2 py-3 text-sm text-muted">{emptyLabel}</p>
          )}
        </div>
      </details>
    </div>
  );
}

function columnsEqual(left: StatsGameColumnKey[], right: StatsGameColumnKey[]) {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function columnHeaderLabel(column: StatsGameColumnKey) {
  if (column === "playing") return "CCU";
  if (column === "growth24h") return "24h";
  if (column === "growth7d") return "7d";
  if (column === "likes") return "Upvotes";
  if (column === "dislikes") return "Downvotes";
  if (column === "peak24h") return "24h peak";
  if (column === "peak7d") return "7d peak";
  if (column === "statsRefresh") return "Refresh";
  return STATS_GAME_COLUMN_OPTIONS.find((option) => option.value === column)?.label ?? column;
}

function isRightAlignedColumn(column: StatsGameColumnKey) {
  return !["rank", "genre", "subgenre", "creator", "ageRating"].includes(column);
}

function isCenterAlignedColumn(column: StatsGameColumnKey) {
  return column === "rank";
}

const STATS_GAME_COLUMN_WIDTHS: Record<StatsGameColumnKey, number> = {
  rank: 64,
  playing: 112,
  growth24h: 126,
  growth7d: 126,
  visits: 116,
  favorites: 120,
  rating: 96,
  likes: 112,
  dislikes: 124,
  genre: 160,
  subgenre: 190,
  creator: 220,
  ageRating: 120,
  peak24h: 112,
  peak7d: 112,
  created: 128,
  updated: 112,
  statsRefresh: 112
};

function statsGamesTableMinWidth(columns: StatsGameColumnKey[]) {
  const gameColumnWidth = 320;
  return Math.max(980, gameColumnWidth + columns.reduce((total, column) => total + STATS_GAME_COLUMN_WIDTHS[column], 0));
}

function statsColumnWidthClass(column: StatsGameColumnKey) {
  switch (column) {
    case "rank":
      return "w-16 min-w-16";
    case "playing":
      return "min-w-[112px]";
    case "growth24h":
    case "growth7d":
      return "min-w-[126px]";
    case "visits":
      return "min-w-[116px]";
    case "favorites":
      return "min-w-[120px]";
    case "rating":
      return "min-w-24";
    case "likes":
      return "min-w-[112px]";
    case "dislikes":
      return "min-w-[124px]";
    case "genre":
      return "min-w-40 max-w-[210px] whitespace-normal leading-snug";
    case "subgenre":
      return "min-w-[190px] max-w-[260px] whitespace-normal leading-snug";
    case "creator":
      return "min-w-[220px] max-w-[300px] whitespace-normal leading-snug";
    case "ageRating":
      return "min-w-[120px] whitespace-normal leading-snug";
    case "peak24h":
    case "peak7d":
      return "min-w-[112px]";
    case "created":
      return "min-w-32 whitespace-normal leading-snug";
    case "updated":
    case "statsRefresh":
      return "min-w-[112px]";
    default:
      return undefined;
  }
}

function statsColumnCellClass(column: StatsGameColumnKey) {
  const wraps = ["genre", "subgenre", "creator", "ageRating", "created"].includes(column);
  return cn(
    statsColumnWidthClass(column),
    "align-middle",
    wraps ? "whitespace-normal leading-snug" : "whitespace-nowrap",
    isCenterAlignedColumn(column) ? "text-center" : isRightAlignedColumn(column) ? "text-right" : "text-left"
  );
}

function sortForStatsColumn(column: StatsGameColumnKey): StatsSortKey | null {
  switch (column) {
    case "rank":
    case "playing":
      return "playing";
    case "growth24h":
      return "growth_24h";
    case "growth7d":
      return "growth_7d";
    case "visits":
      return "visits";
    case "favorites":
      return "favorites";
    case "rating":
      return "rating";
    case "likes":
      return "likes";
    case "dislikes":
      return "dislikes";
    case "peak24h":
    case "peak7d":
      return "peak";
    case "created":
      return "created";
    case "updated":
    case "statsRefresh":
      return "updated";
    default:
      return null;
  }
}

function SortableTableHead({
  data,
  column,
  label = columnHeaderLabel(column),
  className,
  continuation = false
}: {
  data: StatsGamesPageData;
  column: StatsGameColumnKey;
  label?: string;
  className?: string;
  continuation?: boolean;
}) {
  const sort = sortForStatsColumn(column);
  const active = sort === data.filters.sort;
  if (!sort || continuation) {
    return <TableHead className={className}>{label}</TableHead>;
  }
  return (
    <TableHead className={className}>
      <Link
        prefetch={false}
        href={statsPageHref(data, 1, { sort })}
        className={cn(
          "inline-flex w-full items-center gap-1 rounded-sm text-muted transition hover:text-foreground focus:outline-none focus-visible:ring-1 focus-visible:ring-ring",
          isRightAlignedColumn(column) && "justify-end",
          isCenterAlignedColumn(column) && "justify-center",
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

function renderStatsColumnValue(game: StatsGame, column: StatsGameColumnKey) {
  switch (column) {
    case "rank":
      return `#${game.rank ?? "-"}`;
    case "playing":
      return formatCompactNumber(game.playing);
    case "growth24h":
      return <DeltaPill value={game.growth24h} percent={game.growth24hPercent} />;
    case "growth7d":
      return <DeltaPill value={game.growth7d} percent={game.growth7dPercent} />;
    case "visits":
      return formatCompactNumber(game.visits);
    case "favorites":
      return formatCompactNumber(game.favorites);
    case "rating":
      return game.ratingPercent != null ? formatPercent(game.ratingPercent) : "Unrated";
    case "likes":
      return formatCompactNumber(game.likes);
    case "dislikes":
      return formatCompactNumber(game.dislikes);
    case "genre":
      return game.genre ?? <span className="text-muted">-</span>;
    case "subgenre":
      return game.subgenre ?? <span className="text-muted">-</span>;
    case "creator":
      return game.creatorName ?? "Not tracked";
    case "ageRating":
      return game.ageRating ?? "Not tracked";
    case "peak24h":
      return formatCompactNumber(game.peak24h);
    case "peak7d":
      return formatCompactNumber(game.peak7d);
    case "created":
      return formatStatsDate(game.createdAtApi);
    case "updated":
      return formatRelativeStatsDate(game.updatedAtApi);
    case "statsRefresh":
      return formatRelativeStatsDate(game.lastStatsRefreshedAt ?? game.lastPlayingRefreshedAt);
    default:
      return null;
  }
}

function StatsGameCardRow({ game, columns }: { game: StatsGame; columns: StatsGameColumnKey[] }) {
  const selected = new Set(columns);
  const detailColumns = columns.filter((column) => !["rank", "playing", "growth24h"].includes(column));
  return (
    <Link
      prefetch={false}
      href={`/stats/games/${game.slug}`}
      className="group block rounded-lg border border-border/60 bg-background/35 px-3 py-3 transition hover:border-accent/70 hover:bg-background/65"
    >
      <div className="flex items-center gap-3">
        {selected.has("rank") ? <span className="w-7 shrink-0 text-center text-xs font-bold text-muted">#{game.rank ?? "-"}</span> : null}
        {gameImage(game, 40)}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground group-hover:text-accent">{game.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
            {game.genre ? <span>{game.genre}</span> : null}
            {game.ratingPercent != null ? <span>{formatPercent(game.ratingPercent)} rating</span> : null}
          </span>
        </span>
        <span className="shrink-0 text-right">
          {selected.has("playing") ? <span className="block text-sm font-semibold text-foreground">{formatCompactNumber(game.playing)}</span> : null}
          {selected.has("growth24h") ? <span className="mt-1 block"><DeltaPill value={game.growth24h} percent={game.growth24hPercent} /></span> : null}
        </span>
      </div>
      {detailColumns.length ? (
        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/50 pt-3 text-xs sm:grid-cols-3">
          {detailColumns.map((column) => (
            <span key={column} className="min-w-0">
              <span className="block truncate font-medium uppercase tracking-[0.08em] text-muted">{columnHeaderLabel(column)}</span>
              <span className="mt-1 block truncate font-semibold text-foreground">{renderStatsColumnValue(game, column)}</span>
            </span>
          ))}
        </div>
      ) : null}
    </Link>
  );
}

export function StatsGamesView({ data }: { data: StatsGamesPageData }) {
  const activeGenres = data.filters.genres;
  const activeSubgenres = data.filters.subgenres;
  const activeGenre = activeGenres.length === 1 ? activeGenres[0] : null;
  const activeSubgenre = activeGenre && activeSubgenres.length === 1 ? activeSubgenres[0] : null;
  const genreParams = new URLSearchParams();
  if (activeGenre) genreParams.set("genre", activeGenre);
  const genreHref = activeGenre ? `/stats/games?${genreParams.toString()}` : null;
  const title = statsGamesSeoTitle(data.filters.sort, activeGenre, activeSubgenre)
    .replace(" (Live Player Counts)", "");
  const description = activeSubgenre
    ? `Compare ${activeSubgenre} Roblox games in the ${activeGenre} genre by current players, visits, rating, and tracked peaks.`
    : activeGenre
      ? `Sort ${activeGenre} Roblox games by current players, growth, visits, rating, and tracked peaks.`
      : "Sort public Roblox games by current players, growth, visits, rating, and tracked peaks.";
  const breadcrumbItems = [
    { label: "Home", href: "/" },
    { label: "Stats", href: "/stats" },
    { label: "Games", href: activeGenres.length ? "/stats/games" : null },
    ...(activeGenre
      ? [{ label: activeGenre, href: activeSubgenre ? genreHref : null }]
      : activeGenres.length
        ? [{ label: `${activeGenres.length} genres`, href: null }]
        : []),
    ...(activeSubgenre ? [{ label: activeSubgenre, href: null }] : [])
  ];
  const activeGenreSet = new Set(activeGenres);
  const showSubgenreFilter = activeGenres.length > 0;
  const subgenreOptions = showSubgenreFilter
    ? data.subgenres.filter((option) => activeGenreSet.has(option.genre) || activeSubgenres.includes(option.subgenre))
    : [];
  const subgenreChoices = subgenreOptions.map((option: StatsSubgenreOption) => ({
    value: option.subgenre,
    label: option.subgenre,
    detail: `${option.genre} • ${formatCompactNumber(option.playing)} players`
  }));
  const genreChoices = data.genres.map((genre) => ({ value: genre, label: genre }));
  const columnChoices = STATS_GAME_COLUMN_OPTIONS.map((option) => ({ value: option.value, label: option.label }));
  const visibleColumns = STATS_GAME_COLUMN_OPTIONS
    .map((option) => option.value)
    .filter((column) => data.filters.columns.includes(column));
  const dataColumns = visibleColumns.filter((column) => column !== "rank");
  const usesDefaultColumns = columnsEqual(data.filters.columns, DEFAULT_STATS_GAME_COLUMNS);
  const formStateKey = [
    data.filters.q,
    data.filters.sort,
    data.filters.minPlayers ?? "",
    activeGenres.join("\u0001"),
    activeSubgenres.join("\u0001"),
    data.filters.columns.join("\u0001")
  ].join("\u0002");
  return (
    <form action="/stats/games" className="stats-surface space-y-5" data-stats-games-form>
      <StatsGamesAutoSubmit />
      <StatsTableScrollSync />
      <header key={`${formStateKey}-header`} className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-3">
          <PageBreadcrumb items={breadcrumbItems} className="text-xs uppercase tracking-[0.22em] text-muted" />
          <div>
            <h1 className="mb-0 text-3xl font-semibold leading-tight text-foreground md:text-4xl">{title}</h1>
            <p className="mt-2 text-sm font-medium text-muted">{description}</p>
          </div>
        </div>
        <div className="flex w-full max-w-xl gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input id="stats-game-search" name="q" type="search" defaultValue={data.filters.q} placeholder="Search games" className="h-10 rounded-md border-0 bg-surface pl-9 shadow-none" />
          </div>
          <Button type="submit" className="h-10 rounded-md px-4">Search</Button>
        </div>
      </header>

      <div key={`${formStateKey}-filters`} className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="grid flex-1 gap-2 sm:grid-cols-2 md:grid-cols-[minmax(150px,1fr)_minmax(170px,1fr)_minmax(150px,0.9fr)]">
          <MultiCheckboxPanel
            label="Genre"
            name="genre"
            summary={selectedSummary(activeGenres, "All genres")}
            options={genreChoices}
            selected={activeGenres}
            emptyLabel="No genres available."
          />
          {showSubgenreFilter ? (
            <MultiCheckboxPanel
              label="Subgenre"
              name="subgenre"
              summary={selectedSummary(activeSubgenres, activeGenres.length === 1 ? `${activeGenres[0]} subgenres` : "Selected genre subgenres")}
              options={subgenreChoices}
              selected={activeSubgenres}
              emptyLabel="No subgenres in selected genres."
            />
          ) : null}
          <div className="space-y-1 md:hidden">
            <label className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Sort by</label>
            <Select name="sort" defaultValue={data.filters.sort}>
              <SelectTrigger className="h-10 rounded-md border-border/80 bg-surface/60 shadow-none hover:border-border hover:bg-surface">
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                {STATS_SORT_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <MultiCheckboxPanel
            label="Columns"
            name="column"
            summary={usesDefaultColumns ? "Default columns" : `${data.filters.columns.length} columns`}
            options={columnChoices}
            selected={data.filters.columns}
            emptyLabel="No columns available."
          />
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button asChild type="button" variant="ghost" className="h-10 rounded-md px-4">
            <Link prefetch={false} href="/stats/games" data-stats-games-reset>Reset</Link>
          </Button>
        </div>
      </div>

      <section id="article-body" className="stats-stream">
        {statsChunks(data.games, 18).map((rows, index, chunks) => {
          return (
            <div key={`table-${index}`} hidden={index > 0 && !rows.length} className={cn("stats-ranking-chunk", index === 0 && "stats-chunk-first", (index === chunks.length - 1 || (index + 1) * 18 >= data.games.length) && "stats-chunk-last")}>
          <Table aria-label="Roblox games rankings" className="table-fixed" style={{ minWidth: statsGamesTableMinWidth(visibleColumns) }}>
            <colgroup>
              {visibleColumns.includes("rank") ? <col style={{ width: STATS_GAME_COLUMN_WIDTHS.rank }} /> : null}
              <col style={{ width: 320 }} />
              {dataColumns.map(column => <col key={column} style={{ width: STATS_GAME_COLUMN_WIDTHS[column] }} />)}
            </colgroup>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                {visibleColumns.includes("rank") ? <SortableTableHead continuation={index > 0} data={data} column="rank" className={statsColumnCellClass("rank")} /> : null}
                <TableHead className="min-w-[320px] text-left align-middle">Game</TableHead>
                {dataColumns.map((column) => (
                  <SortableTableHead continuation={index > 0} key={column} data={data} column={column} className={statsColumnCellClass(column)} />
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((game) => (
                <TableRow key={game.universeId} className="border-border/60 hover:bg-background/40">
                  {visibleColumns.includes("rank") ? <TableCell className={cn(statsColumnCellClass("rank"), "font-mono text-xs text-muted")}>#{game.rank ?? "-"}</TableCell> : null}
                  <TableCell className="min-w-[320px] align-middle">
                    <Link prefetch={false} href={`/stats/games/${game.slug}`} className="flex items-center gap-3">
                      {gameImage(game, 38)}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-foreground hover:text-accent">{game.name}</span>
                        <span className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                          {game.genre ? <span>{game.genre}</span> : null}
                          {game.creatorName ? <span>{game.creatorName}</span> : null}
                        </span>
                      </span>
                    </Link>
                  </TableCell>
                  {dataColumns.map((column) => (
                    <TableCell key={`${game.universeId}-${column}`} className={cn(statsColumnCellClass(column), ["created", "updated", "statsRefresh"].includes(column) && "text-xs text-muted", column === "playing" && "font-semibold")}>
                      {renderStatsColumnValue(game, column)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
            </div>
          );
        })}
        {statsChunks(data.games, 3).map((rows, index, chunks) => {
          return (
            <div key={`cards-${index}`} hidden={index > 0 && !rows.length} className={cn("stats-mobile-chunk", index === 0 && "stats-chunk-first", (index === chunks.length - 1 || (index + 1) * 3 >= data.games.length) && "stats-chunk-last")}>
              <div className="space-y-2 p-3" role="list">
                {rows.map(game => <div key={game.universeId} role="listitem"><StatsGameCardRow game={game} columns={visibleColumns} /></div>)}
              </div>
            </div>
          );
        })}

      <div hidden={data.totalPages <= 1}>
      {data.totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
          <span>Page {data.page} of {data.totalPages}</span>
          <div className="flex gap-2">
            <Button asChild variant="outline" className="rounded-md" aria-disabled={data.page <= 1}>
              <Link prefetch={false} href={statsPageHref(data, Math.max(1, data.page - 1))}>Previous</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-md" aria-disabled={data.page >= data.totalPages}>
              <Link prefetch={false} href={statsPageHref(data, Math.min(data.totalPages, data.page + 1))}>Next</Link>
            </Button>
          </div>
        </div>
      ) : null}
      </div>
      </section>
    </form>
  );
}

function statsPageHref(data: StatsGamesPageData, page: number, overrides: { sort?: StatsSortKey } = {}) {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (data.filters.q) params.set("q", data.filters.q);
  for (const genre of data.filters.genres) params.append("genre", genre);
  for (const subgenre of data.filters.subgenres) params.append("subgenre", subgenre);
  const sort = overrides.sort ?? data.filters.sort;
  if (sort !== "playing") params.set("sort", sort);
  if (data.filters.minPlayers) params.set("minPlayers", String(data.filters.minPlayers));
  if (!columnsEqual(data.filters.columns, DEFAULT_STATS_GAME_COLUMNS)) {
    for (const column of data.filters.columns) params.append("column", column);
  }
  const query = params.toString();
  return query ? `/stats/games?${query}` : "/stats/games";
}
