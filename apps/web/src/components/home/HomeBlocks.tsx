import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calculator,
  ChevronRight,
  Gift,
  Image as ImageIcon,
  LayoutGrid,
  Map as MapIcon,
  Music,
  Package,
  Palette,
  Search,
  Shirt,
  Smile,
  Sparkles,
  Terminal,
  Ticket,
  Type,
  Wrench,
  type LucideIcon
} from "lucide-react";
import { CardImage } from "@/components/CardImage";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { FeaturedQuizCard } from "@/components/home/FeaturedQuizCard";
import { HomeChecklistProgress } from "@/components/home/HomeChecklistProgress";
import type { CatalogIconKey } from "@/lib/catalog-card-meta";
import { formatCompactNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import type { HomeCatalogCard, HomeEvent, HomePageData } from "@/lib/home-page-data";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const CATALOG_ICONS: Record<CatalogIconKey, LucideIcon> = {
  music: Music,
  gift: Gift,
  package: Package,
  shirt: Shirt,
  image: ImageIcon,
  palette: Palette,
  terminal: Terminal,
  type: Type,
  smile: Smile,
  sparkles: Sparkles,
  wrench: Wrench
};

export const homeCardClass = "rounded-lg border border-border/75 bg-card";

function formatDay(value: string | null): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${MONTHS[Number(match[2]) - 1]} ${Number(match[3])}` : null;
}

function formatUtcTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} UTC`;
}

function count(value: number) {
  return value.toLocaleString("en-US");
}

function monogram(label?: string | null): string {
  const match = label?.trim().match(/[A-Za-z0-9]/);
  return match ? match[0].toUpperCase() : "B";
}

function isUsableThumb(src: string | null | undefined): src is string {
  if (!src) return false;
  const trimmed = src.trim();
  if (!trimmed) return false;
  return !trimmed.endsWith("/Bloxodes.png") && trimmed !== "Bloxodes.png";
}

export function SectionHead({
  title,
  href,
  label,
  aside
}: {
  title: string;
  href?: string;
  label?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 className="mb-0 text-lg font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-[1.1875rem]">
        {title}
      </h2>
      {href && label ? (
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-muted transition-colors hover:text-accent"
        >
          <span>{label}</span>
          <span aria-hidden>→</span>
        </Link>
      ) : (
        aside
      )}
    </div>
  );
}

/**
 * Compact thumbnail for homepage rows/icons. When a square icon has no artwork, renders a clean
 * monogram tile instead of cropping the 16:9 site banner into a square.
 */
export function HomeThumb({
  src,
  label,
  square = false,
  className
}: {
  src: string | null;
  label?: string;
  square?: boolean;
  className?: string;
}) {
  const usable = isUsableThumb(src);
  if (square && !usable) {
    return (
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center rounded-md border border-border/60 bg-surface-muted text-xs font-semibold text-muted select-none",
          className ?? "h-9 w-9"
        )}
      >
        {monogram(label)}
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative block shrink-0 overflow-hidden rounded-md border border-border/50 bg-surface-muted",
        className ?? "h-10 w-10"
      )}
    >
      <CardImage
        src={usable ? src : null}
        alt=""
        fallback={square ? "/android-chrome-192x192.png" : undefined}
      />
    </span>
  );
}

export function EventTag({ status }: { status: HomeEvent["status"] }) {
  const label = status === "current" ? "Live now" : status === "upcoming" ? "Starting soon" : "Recently ended";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        status === "current" && "text-emerald-600 dark:text-emerald-400",
        status === "upcoming" && "text-accent",
        status === "past" && "text-muted"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          status === "current" ? "bg-emerald-500" : status === "upcoming" ? "bg-accent" : "bg-muted/60"
        )}
        aria-hidden
      />
      {label}
    </span>
  );
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const coords = points.map((value, index) => ({
    x: Number(((index / (points.length - 1)) * 360).toFixed(1)),
    y: Number((50 - ((value - min) / range) * 40).toFixed(1))
  }));
  const line = coords.map((point) => `${point.x},${point.y}`).join(" ");
  const area = `0,59 ${line} 360,59`;
  const last = coords[coords.length - 1];
  return (
    <svg viewBox="0 0 360 60" preserveAspectRatio="none" className="h-12 w-full overflow-visible" aria-hidden>
      <defs>
        <linearGradient id="home-spark-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgb(var(--color-accent))" stopOpacity="0.16" />
          <stop offset="100%" stopColor="rgb(var(--color-accent))" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon fill="url(#home-spark-fill)" points={area} />
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        points={line}
        className="text-accent"
      />
      <line
        x1="0"
        y1="59.5"
        x2="360"
        y2="59.5"
        stroke="currentColor"
        className="text-border/80"
        vectorEffect="non-scaling-stroke"
      />
      {last ? <circle cx={last.x} cy={last.y} r="3" fill="currentColor" className="text-accent" /> : null}
    </svg>
  );
}

/** Hero: clear headline, command search, quick game jumps, and live Roblox stats telemetry. */
export function HomeHero({ data }: { data: HomePageData }) {
  const { counts, totals, topGames, platformPoints, gamePanels } = data;
  const updatedTime = formatUtcTime(totals.lastUpdatedAt);
  const quickGames = gamePanels.slice(0, 5);

  return (
    <section className="grid gap-6 border-b border-border/70 pb-8 lg:grid-cols-[minmax(0,1fr)_23.5rem] lg:items-center lg:gap-10">
      <div className="min-w-0">
        <h1 className="mb-0 text-3xl font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-4xl xl:text-[2.6rem]">
          Roblox codes, wikis and stats for the games you play
        </h1>
        <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-muted sm:text-[0.96rem]">
          <span className="font-medium tabular-nums text-foreground">{count(counts.codes)}</span> code pages
          <span aria-hidden className="mx-1.5 text-border">·</span>
          <span className="font-medium tabular-nums text-foreground">{count(counts.wiki)}</span> wikis
          <span aria-hidden className="mx-1.5 text-border">·</span>
          <span className="font-medium tabular-nums text-foreground">{count(counts.articles)}</span> guides
          <span aria-hidden className="mx-1.5 text-border">·</span>
          <span className="font-medium tabular-nums text-foreground">{count(totals.trackedGames)}</span> games tracked
        </p>

        <button
          type="button"
          data-search-trigger
          aria-haspopup="dialog"
          className="mt-6 flex h-12 w-full max-w-xl items-center gap-3 rounded-lg border border-border bg-card px-4 text-left text-[0.94rem] text-muted transition-colors hover:border-foreground/25 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Search className="h-[18px] w-[18px] shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate">Search games, codes, wikis and guides</span>
          <kbd
            aria-hidden
            className="hidden rounded border border-border/80 bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted sm:inline-block"
          >
            ⌘K
          </kbd>
        </button>

        {quickGames.length ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Popular:</span>
            {quickGames.map((game) => (
              <Link
                key={game.universeId}
                href={game.codes?.href ?? game.wiki?.href ?? "/wiki"}
                className="inline-flex items-center rounded-md border border-border/70 bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-foreground/25 hover:bg-surface-muted"
              >
                <span className="truncate">{game.name}</span>
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className={cn(homeCardClass, "p-4 sm:p-5")}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-muted">
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
              Live
            </span>
            {updatedTime ? <span className="tabular-nums">· {updatedTime}</span> : null}
          </span>
          <Link href="/stats" className="text-xs font-medium text-muted transition-colors hover:text-accent">
            Live stats →
          </Link>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2.5">
          <p className="text-3xl font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground sm:text-[2rem]">
            {formatCompactNumber(totals.livePlayers)}
          </p>
          <p className="text-xs text-muted">playing right now</p>
        </div>

        <div className="mt-3">
          <Sparkline points={platformPoints} />
          <p className="mt-1 text-[11px] text-muted">Last 14 days</p>
        </div>

        <ol className="mt-3 divide-y divide-border/60 border-t border-border/60 pt-1">
          {topGames.map((game, index) => (
            <li key={game.universeId}>
              <Link
                href={`/stats/games/${game.slug}`}
                className="group -mx-2 flex items-center gap-2.5 rounded-md px-2 py-2 transition-colors hover:bg-surface-muted/70"
              >
                <span className="w-5 font-mono text-[11px] tabular-nums text-muted">0{index + 1}</span>
                <HomeThumb src={game.iconUrl} label={game.displayName} square className="h-7 w-7 rounded-md" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground group-hover:text-accent">
                  {game.displayName}
                </span>
                <span className="text-sm font-semibold tabular-nums text-foreground">{formatCompactNumber(game.playing)}</span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** New codes: crisp live ledger with copyable codes in place. */
export function HomeNewCodes({ data, className }: { data: HomePageData; className?: string }) {
  if (!data.newCodes.length) return null;
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="New codes" href="/codes" label={`All ${count(data.counts.codes)} games`} />
      <div className={cn(homeCardClass, "flex flex-1 flex-col overflow-hidden")}>
        <div className="hidden grid-cols-[minmax(0,1fr)_13rem] items-center gap-3 border-b border-border/60 bg-surface-muted/40 px-4 py-2 text-[11px] font-medium text-muted sm:grid">
          <span>Game &amp; reward</span>
          <span>Code</span>
        </div>
        <ul className="flex-1 divide-y divide-border/60">
          {data.newCodes.map((code, index) => (
            <li
              key={code.href}
              className={cn(
                "grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 px-4 py-3 transition-colors hover:bg-surface-muted/35 sm:grid-cols-[2.25rem_minmax(0,1fr)_13rem]",
                index >= 5 && "hidden sm:grid"
              )}
            >
              <HomeThumb src={code.icon} label={code.gameName} square className="h-9 w-9 rounded-md" />
              <div className="min-w-0">
                <Link href={code.href} className="block truncate text-sm font-semibold text-foreground transition-colors hover:text-accent">
                  {code.gameName}
                </Link>
                <p className="truncate text-xs text-muted">{code.reward ?? "Free rewards"}</p>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <CopyCodeButton
                  code={code.code}
                  variant="bar"
                  label={`Copy ${code.gameName} code ${code.code}`}
                  analytics={{ event: "copy_code", params: { code: code.code, source: "home_new_codes" } }}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Roblox events: balanced up to 4 events grouped by live, upcoming, and recently ended. */
export function HomeEvents({ data, className }: { data: HomePageData; className?: string }) {
  const MAX_EVENTS = 4;
  let remaining = MAX_EVENTS;
  const groups = (["current", "upcoming", "past"] as const)
    .map((status) => {
      const items = data.eventGroups[status].slice(0, remaining);
      remaining -= items.length;
      return { status, items };
    })
    .filter((group) => group.items.length > 0);

  if (!groups.length) return null;
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="Roblox events" href="/events" label="Event calendar" />
      <div className={cn(homeCardClass, "flex-1 divide-y divide-border/60")}>
        {groups.map(({ status, items }) => (
          <div key={status} className="px-4 py-3.5">
            <EventTag status={status} />
            <ul className="mt-2 space-y-1">
              {items.map((event) => (
                <li key={event.slug}>
                  <Link
                    href={`/events/${event.slug}`}
                    className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-muted/55"
                  >
                    <HomeThumb src={event.image} className="h-[3.25rem] w-24 rounded-md" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                        {event.gameName}
                      </span>
                      <span className="block truncate text-xs tabular-nums text-muted">
                        {[event.eventName, event.timeLabel].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Homepage-only calm catalog metric tile (keeps shared CatalogCard.tsx untouched for /catalog). */
function HomeCatalogTile({ card }: { card: HomeCatalogCard }) {
  const Icon = card.iconKey ? CATALOG_ICONS[card.iconKey] : Sparkles;
  const hasCount = typeof card.count === "number" && Number.isFinite(card.count);

  return (
    <Link
      href={card.href}
      className={cn(
        homeCardClass,
        "group flex min-h-[7.75rem] flex-col justify-between p-4 transition-colors hover:border-foreground/25 hover:bg-surface-muted/35"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="flex h-8 w-8 items-center justify-center rounded-md border border-border/70 bg-background text-muted transition-colors group-hover:text-accent">
          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 text-muted/40 transition-colors group-hover:text-foreground" aria-hidden />
      </div>
      <div className="mt-4">
        <span className="block text-[1.35rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
          {hasCount ? card.count!.toLocaleString("en-US") : "Reference"}
        </span>
        <span className="mt-1.5 block truncate text-xs font-medium text-muted transition-colors group-hover:text-foreground">
          {card.title}
        </span>
      </div>
    </Link>
  );
}

/** Popular catalog pages: calm typographic metric tiles with real item counts. */
export function HomeCatalog({ data }: { data: HomePageData }) {
  if (!data.catalogCards.length) return null;
  return (
    <section>
      <SectionHead title="Roblox catalog" href="/catalog" label="All catalog pages" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {data.catalogCards.map((card) => (
          <HomeCatalogTile key={card.href} card={card} />
        ))}
      </div>
    </section>
  );
}

function GuideRow({ guide }: { guide: HomePageData["guides"][number] }) {
  return (
    <Link href={`/articles/${guide.slug}`} className="group flex gap-3.5 py-3.5 first:pt-0 last:pb-0">
      <HomeThumb src={guide.image} className="aspect-video h-auto w-28 rounded-md sm:w-32" />
      <span className="min-w-0">
        {guide.gameName ? <span className="block truncate text-xs font-medium text-muted">{guide.gameName}</span> : null}
        <span className="mt-0.5 line-clamp-2 text-[0.9375rem] font-medium leading-snug text-foreground transition-colors group-hover:text-accent">
          {guide.title}
        </span>
      </span>
    </Link>
  );
}

/** Latest guides: unboxed editorial layout with one lead guide and six beside it. */
export function HomeGuides({ data }: { data: HomePageData }) {
  const [lead, ...rest] = data.guides;
  if (!lead) return null;
  const columns = [rest.slice(0, 3), rest.slice(3, 6)].filter((column) => column.length);
  return (
    <section>
      <SectionHead title="Latest guides" href="/articles" label={`All ${count(data.counts.articles)} guides`} />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Link href={`/articles/${lead.slug}`} className="group block">
          <span className="relative block aspect-video overflow-hidden rounded-lg border border-border/60 bg-surface-muted">
            <CardImage src={lead.image} alt={lead.title} />
          </span>
          {lead.gameName ? <span className="mt-3 block text-xs font-medium text-muted">{lead.gameName}</span> : null}
          <span className="mt-1 block text-xl font-semibold leading-snug tracking-[-0.02em] text-foreground transition-colors group-hover:text-accent sm:text-2xl">
            {lead.title}
          </span>
        </Link>
        {columns.map((column, index) => (
          <div
            key={index}
            className={cn(
              "divide-y divide-border/60 xl:border-l xl:border-border/60 xl:pl-6",
              index > 0 && "hidden xl:block"
            )}
          >
            {column.map((guide) => (
              <GuideRow key={guide.slug} guide={guide} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Recently updated wikis (5 rows, paired evenly beside 5 checklists). */
export function HomeRecentWikis({ data, className }: { data: HomePageData; className?: string }) {
  if (!data.recentWikis.length) return null;
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="Recently updated wikis" href="/wiki" label={`All ${count(data.counts.wiki)} wikis`} />
      <ul className={cn(homeCardClass, "flex-1 divide-y divide-border/60")}>
        {data.recentWikis.slice(0, 5).map((wiki) => (
          <li key={wiki.slug}>
            <Link
              href={`/wiki/${wiki.slug}`}
              className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-muted/45"
            >
              <HomeThumb src={wiki.image} className="h-12 w-[5.35rem] rounded-md" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                  {wiki.title}
                </span>
                {wiki.updatedLabel ? (
                  <span className="mt-0.5 block text-xs tabular-nums text-muted">Updated {wiki.updatedLabel}</span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Beyond Roblox: top 3 published non-Roblox game hubs (1 crisp row, balanced beside puzzles). */
export function HomeFranchises({ data, className }: { data: HomePageData; className?: string }) {
  const featured = data.franchises.slice(0, 3);
  if (!featured.length) return null;
  const allLabel = data.totalFranchises > featured.length ? `All ${count(data.totalFranchises)} games` : "All games";
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="Beyond Roblox" href="/games" label={allLabel} />
      <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
        {featured.map((franchise) => (
          <div key={franchise.href} className={cn(homeCardClass, "flex min-w-0 flex-col overflow-hidden")}>
            <Link href={franchise.href} className="group block">
              <span className="relative block aspect-video bg-surface-muted">
                <CardImage src={franchise.image} alt={franchise.name} />
              </span>
              <span className="block truncate px-4 pt-3.5 text-base font-semibold tracking-[-0.01em] text-foreground transition-colors group-hover:text-accent">
                {franchise.name}
              </span>
            </Link>
            <ul className="mt-1.5 flex-1 divide-y divide-border/60 px-4 pb-2 text-xs">
              {franchise.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="group flex items-center justify-between gap-2 py-2 text-muted transition-colors hover:text-foreground"
                  >
                    <span className="min-w-0 truncate">{link.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted/50 transition-colors group-hover:text-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Today's puzzle answer pages (3x2 grid matched neatly beside Beyond Roblox). */
export function HomePuzzles({ data, className }: { data: HomePageData; className?: string }) {
  if (!data.puzzles.length) return null;
  const day = formatDay(data.today.puzzleDate);
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="Daily puzzle hints" href="/puzzles" label="All puzzles" />
      <div className={cn(homeCardClass, "flex flex-1 flex-col justify-between p-3")}>
        <div className="grid grid-cols-3 gap-1">
          {data.puzzles.map((puzzle) => (
            <Link
              key={puzzle.href}
              href={puzzle.href}
              className="flex flex-col items-center gap-2 rounded-md px-1.5 py-3 text-center text-xs font-medium text-foreground transition-colors hover:bg-surface-muted/70"
            >
              <HomeThumb src={puzzle.icon} label={puzzle.name} square className="h-11 w-11 rounded-lg" />
              <span className="line-clamp-1">{puzzle.name}</span>
            </Link>
          ))}
        </div>
        {day ? (
          <p className="mt-2 border-t border-border/60 pt-2.5 text-center font-mono text-[11px] text-muted">
            Updated for {day}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** Quiz of the day: full-width interactive card with first question playable in place. */
export function HomeQuiz({ data, className }: { data: HomePageData; className?: string }) {
  if (!data.quiz) return null;
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="Quiz of the day" href="/quizzes" label={`All ${count(data.counts.quizzes)} quizzes`} />
      <FeaturedQuizCard quiz={data.quiz} more={data.moreQuizzes} />
    </section>
  );
}

/** 100% checklists with local or account-saved progress (5 rows, paired beside recent wikis). */
export function HomeChecklists({ data, className }: { data: HomePageData; className?: string }) {
  if (!data.checklists.length) return null;
  return (
    <section className={cn("flex flex-col", className)}>
      <SectionHead title="100% checklists" href="/checklists" label={`All ${count(data.counts.checklists)} checklists`} />
      <ul className={cn(homeCardClass, "flex-1 divide-y divide-border/60")}>
        {data.checklists.slice(0, 5).map((checklist) => (
          <li key={checklist.slug}>
            <Link
              href={`/checklists/${checklist.slug}`}
              className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-muted/45"
            >
              <HomeThumb src={checklist.icon} label={checklist.gameName} square className="h-12 w-12 rounded-md" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                  {checklist.gameName}
                </span>
                <HomeChecklistProgress slug={checklist.slug} total={checklist.tasks} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const DIRECTORY_ICONS = {
  codes: Ticket,
  catalog: LayoutGrid,
  stats: BarChart3,
  tools: Calculator,
  wiki: BookOpen,
  map: MapIcon
} as const;

/** Directory: 8 balanced link groups (5 Roblox sections + top 3 franchises), unboxed with hairline top rule. */
export function HomeDirectory({ data }: { data: HomePageData }) {
  return (
    <section className="border-t border-border/70 pt-8">
      <SectionHead title="Explore Bloxodes" />
      <div className="grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4">
        {data.directory.map((group) => {
          const Icon = DIRECTORY_ICONS[group.icon];
          return (
            <div key={group.title} className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Icon className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} aria-hidden />
                {group.title}
              </p>
              <ul className="mt-2.5 space-y-2 text-[0.84rem]">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="block truncate text-muted transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  </li>
                ))}
                <li className="pt-0.5">
                  <Link href={group.more.href} className="font-medium text-accent transition-colors hover:underline">
                    {group.more.label} →
                  </Link>
                </li>
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
