"use client";

import { Suspense, useEffect, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { PagePagination } from "@/components/PagePagination";
import { WikiCard } from "@/components/WikiCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WikiListEntry } from "@/lib/wiki";
import { selectWikiIndexPages, WIKI_PAGE_SIZE, wikiIndexOptions, wikiIndexQuery, type WikiSearchParams } from "@/lib/wiki-index-options";

type Props = {
  /** Server-rendered cards for this page, shown until a filter is applied. */
  cards: ReactNode[];
  /** Lean rows for every wiki, so filters run here and the page stays cached. */
  entries: WikiListEntry[];
  genres: string[];
  basePath: string;
  currentPage: number;
  totalPages: number;
};

const FILTER_KEYS = ["q", "genre", "sort"] as const;
const FRAGMENT = "#game-wikis";

function queryFrom(read: (key: string) => FormDataEntryValue | null): string {
  const params: WikiSearchParams = {};
  for (const key of FILTER_KEYS) {
    const value = read(key);
    if (typeof value === "string") params[key] = value;
  }
  return wikiIndexQuery(wikiIndexOptions(params));
}

/**
 * Only this reader waits for the URL. The directory around it renders on the
 * server, so hydration never replaces the cards and ads inside #article-body.
 */
function WikiFilterParams({ onChange }: { onChange: (query: string) => void }) {
  const params = useSearchParams();
  const query = queryFrom((key) => params.get(key));
  useEffect(() => onChange(query), [onChange, query]);
  return null;
}

/**
 * Renders direct #article-body children: heading, filters, one wrapper per card slot, the empty
 * notice and the pagination. Mediavine inserts ads between them, so their number and order never
 * change. Filters swap what is inside the wrappers and hide the unused ones.
 */
export function WikiIndexBrowser({ cards, entries, genres, basePath, currentPage, totalPages }: Props) {
  const [query, setQuery] = useState("");
  const options = wikiIndexOptions(Object.fromEntries(new URLSearchParams(query)));
  const matching = query ? selectWikiIndexPages(entries, options) : entries;
  const total = matching.length;
  const visibleTotalPages = query ? Math.max(1, Math.ceil(total / WIKI_PAGE_SIZE)) : totalPages;
  const visiblePage = Math.min(currentPage, visibleTotalPages);
  const visibleCards = query
    ? matching.slice((visiblePage - 1) * WIKI_PAGE_SIZE, visiblePage * WIKI_PAGE_SIZE).map((page) => <WikiCard key={page.id} page={page} />)
    : cards;
  const slots = Array.from({ length: WIKI_PAGE_SIZE }, (_, index) => visibleCards[index] ?? null);

  function navigate(nextQuery: string) {
    const target = `${basePath}${nextQuery ? `?${nextQuery}` : ""}${FRAGMENT}`;
    if (window.location.pathname === basePath) {
      // Next's History API integration updates useSearchParams without a request.
      window.history.pushState(null, "", target);
    } else {
      // A numbered page needs page one's server content.
      window.location.assign(target);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    navigate(queryFrom((key) => data.get(key)));
  }

  function clear(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate("");
  }

  const selectClass = "h-10 w-full rounded-md border border-border/70 bg-background px-3 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
  return <>
    <div className="flex flex-wrap items-baseline justify-between gap-3"><h2 id="game-wikis" className="scroll-mt-24 text-2xl font-semibold leading-tight text-foreground md:text-3xl">Roblox game wikis</h2><p className="text-sm text-muted">{total.toLocaleString("en-US")} {query ? "matching " : ""}game{total === 1 ? "" : "s"}</p></div>
    <form onSubmit={submit} action={`${basePath}${FRAGMENT}`} method="get" role="search" aria-label="Find a game wiki" className="hubs-wiki-tight grid grid-cols-2 items-end gap-3 xl:grid-cols-[minmax(12rem,1fr)_minmax(10rem,0.65fr)_minmax(9rem,0.6fr)_auto]">
      <label className="col-span-2 space-y-2 text-sm font-medium text-foreground xl:col-span-1">Game name<Input key={options.q} name="q" type="search" maxLength={100} defaultValue={options.q} placeholder="Search game wikis" className="h-10 border-border/70 bg-background" /></label>
      <label className="space-y-2 text-sm font-medium text-foreground">Genre<select key={options.genre} name="genre" defaultValue={options.genre} className={selectClass}><option value="">All genres</option>{options.genre && !genres.includes(options.genre) ? <option value={options.genre}>{options.genre}</option> : null}{genres.map((genre) => <option key={genre} value={genre}>{genre}</option>)}</select></label>
      <label className="space-y-2 text-sm font-medium text-foreground">Sort by<select key={options.sort} name="sort" defaultValue={options.sort} className={selectClass}><option value="updated">Recently updated</option><option value="name">Game name A–Z</option><option value="players">Current players</option></select></label>
      <Button type="submit" className="col-span-2 h-10 xl:col-span-1"><Search className="mr-2 h-4 w-4" aria-hidden />Find games</Button>
      {query ? <p className="col-span-full text-sm text-muted"><a href={`${basePath}${FRAGMENT}`} onClick={clear} className="rounded-sm underline decoration-border underline-offset-4 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">Clear search and filters</a></p> : null}
      <Suspense fallback={null}><WikiFilterParams onChange={setQuery} /></Suspense>
    </form>
    {slots.map((card, index) => <div key={index} data-journey-item hidden={!card}>{card}</div>)}
    <div data-wiki-empty hidden={visibleCards.length > 0}>
      {visibleCards.length ? null : <p className="rounded-lg border border-dashed border-border/70 p-6 text-muted">{query ? "No game wikis match these filters. Try another name or choose all genres." : "No game wikis have been published yet."}</p>}
    </div>
    <div data-wiki-pagination hidden={visibleTotalPages <= 1}>
      <PagePagination basePath={basePath} currentPage={visiblePage} totalPages={visibleTotalPages} query={query ? `${query}${FRAGMENT}` : ""} firstPageDocumentNavigation />
    </div>
  </>;
}
