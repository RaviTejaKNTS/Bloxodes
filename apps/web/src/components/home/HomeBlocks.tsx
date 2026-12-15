import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Gamepad2,
  Gift,
  HelpCircle,
  Image as ImageIcon,
  ListChecks,
  Map as MapIcon,
  Music,
  Package,
  Palette,
  Puzzle,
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
import { ArticleCard } from "@/components/ArticleCard";
import { CardImage } from "@/components/CardImage";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { ToolCard } from "@/components/ToolCard";
import { WikiCard } from "@/components/WikiCard";
import type { CatalogIconKey } from "@/lib/catalog-card-meta";
import { cn } from "@/lib/utils";
import type { HomeCatalogCard, HomePageData } from "@/lib/home-page-data";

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

const QUICK_JUMPS = [
  { href: "/catalog/roblox-decal-ids", label: "Decal IDs", icon: ImageIcon },
  { href: "/catalog/roblox-music-ids", label: "Music IDs", icon: Music },
  { href: "/catalog/free-roblox-items", label: "Free Items", icon: Gift },
  { href: "/maps/gta5", label: "GTA 5 Map", icon: MapIcon },
  { href: "/codes", label: "Active Codes", icon: Ticket },
  { href: "/wiki", label: "Game Wikis", icon: BookOpen },
  { href: "/tools", label: "Tools", icon: Wrench },
  { href: "/games", label: "All Games", icon: Gamepad2 }
];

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

function SectionHead({
  id,
  title,
  href,
  label
}: {
  id?: string;
  title: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4">
      <h2 id={id} className="mb-0 text-lg font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-[1.1875rem]">
        {title}
      </h2>
      {href && label ? (
        <Link
          href={href}
          prefetch={false}
          className="group inline-flex shrink-0 items-center gap-1 text-sm font-medium text-muted transition-colors hover:text-accent"
        >
          <span>{label}</span>
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      ) : null}
    </div>
  );
}

function HomeThumb({
  src,
  label,
  className
}: {
  src: string | null;
  label?: string;
  className?: string;
}) {
  const usable = isUsableThumb(src);
  if (!usable) {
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
        className ?? "h-9 w-9"
      )}
    >
      <CardImage src={src} alt="" fallback="/android-chrome-192x192.png" maxWidth={80} />
    </span>
  );
}

/** Minimal command hero: clear multi-game headline, search trigger, and quick suggestions. */
export function HomeHero() {
  return (
    <section className="space-y-6 border-b border-border/65 pb-8 pt-2 sm:pb-10 sm:pt-4">
      <div className="home-reveal max-w-3xl space-y-3">
        <h1 className="mb-0 text-3xl font-semibold leading-[1.08] tracking-[-0.035em] text-foreground sm:text-4xl lg:text-[2.75rem]">
          Game wikis, active codes, catalogs, and tools
        </h1>
        <p className="mb-0 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          Search item catalogs, active Roblox codes, interactive maps, and guides across Roblox, GTA, Minecraft, and more.
        </p>
      </div>

      <div className="home-reveal home-reveal-delay-1 max-w-2xl">
        <button
          type="button"
          data-search-trigger
          aria-haspopup="dialog"
          className="group flex h-12 w-full items-center gap-3 rounded-xl border border-border/90 bg-card px-4 text-left text-[0.95rem] text-muted shadow-sm transition-all duration-200 hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-[3.25rem]"
        >
          <Search
            className="h-[18px] w-[18px] shrink-0 text-muted transition-colors group-hover:text-accent"
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate">Search games, codes, decals, wikis, and guides</span>
          <kbd
            aria-hidden
            className="hidden rounded-md border border-border/80 bg-surface-muted px-2 py-0.5 font-mono text-[11px] font-medium text-muted sm:inline-block"
          >
            ⌘K
          </kbd>
        </button>
      </div>

      <div className="home-reveal home-reveal-delay-2 flex flex-wrap items-center gap-2">
        {QUICK_JUMPS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            prefetch={false}
            className="home-lift inline-flex items-center gap-1.5 rounded-lg border border-border/75 bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-foreground/25 hover:bg-surface-muted/60"
          >
            <Icon className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} aria-hidden />
            <span>{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** Game wikis: 6 real WikiCards (Roblox + non-Roblox) in a clean 3x2 grid. */
export function HomeWikis({ data }: { data: HomePageData }) {
  if (!data.featuredWikis.length) return null;
  return (
    <section aria-labelledby="home-wikis-heading">
      <SectionHead
        id="home-wikis-heading"
        title="Game wikis"
        href="/wiki"
        label={data.totalWikis ? `All ${count(data.totalWikis)} wikis` : "All wikis"}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.featuredWikis.map((wiki) => (
          <div key={wiki.id} className="home-lift h-full">
            <WikiCard
              page={{
                slug: wiki.href.replace(/^\/wiki\//, ""),
                title: wiki.title,
                cover_image: wiki.image,
                updated_at: wiki.updatedAt
              }}
              href={wiki.href}
              image={wiki.image}
              prefetch={false}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Calm catalog metric tile with real item count and subtle hover lift. */
function HomeCatalogTile({ card }: { card: HomeCatalogCard }) {
  const Icon = card.iconKey ? CATALOG_ICONS[card.iconKey] : Sparkles;
  const hasCount = typeof card.count === "number" && Number.isFinite(card.count);

  return (
    <Link
      href={card.href}
      prefetch={false}
      className="home-lift group flex min-h-[7.5rem] flex-col justify-between rounded-lg border border-border/75 bg-card p-4 hover:border-foreground/25 hover:bg-surface-muted/35"
    >
      <div className="flex items-center justify-between">
        <span className="flex h-8 w-8 items-center justify-center rounded-md border border-border/70 bg-background text-muted transition-colors group-hover:border-accent/40 group-hover:text-accent">
          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        </span>
        <ArrowUpRight
          className="h-3.5 w-3.5 text-muted/45 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
          aria-hidden
        />
      </div>
      <div className="mt-4">
        <span className="block text-[1.35rem] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
          {hasCount ? card.count!.toLocaleString("en-US") : "Browse"}
        </span>
        <span className="mt-1.5 block truncate text-xs font-medium text-muted transition-colors group-hover:text-foreground">
          {card.title}
        </span>
      </div>
    </Link>
  );
}

/** Popular Roblox catalogs: 6 crisp metric tiles with real item counts. */
export function HomeCatalog({ data }: { data: HomePageData }) {
  if (!data.catalogCards.length) return null;
  return (
    <section aria-labelledby="home-catalog-heading">
      <SectionHead id="home-catalog-heading" title="Popular Roblox catalogs" href="/catalog" label="All catalog pages" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {data.catalogCards.map((card) => (
          <HomeCatalogTile key={card.href} card={card} />
        ))}
      </div>
    </section>
  );
}

/** Latest guides: 6 real ArticleCards in a clean 3x2 grid matching /articles. */
export function HomeGuides({ data }: { data: HomePageData }) {
  if (!data.featuredArticles.length) return null;
  return (
    <section aria-labelledby="home-guides-heading">
      <SectionHead
        id="home-guides-heading"
        title="Latest guides"
        href="/articles"
        label={data.counts.articles ? `All ${count(data.counts.articles)} guides` : "All guides"}
      />
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {data.featuredArticles.map((article) => (
          <div key={article.id ?? article.slug} className="home-lift h-full">
            <ArticleCard article={article} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Fresh Roblox codes: clean 2-column grid of copyable active codes. */
export function HomeNewCodes({ data }: { data: HomePageData }) {
  if (!data.newCodes.length) return null;
  return (
    <section aria-labelledby="home-codes-heading">
      <SectionHead
        id="home-codes-heading"
        title="Fresh Roblox codes"
        href="/codes"
        label={data.counts.codes ? `All ${count(data.counts.codes)} games` : "All codes"}
      />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {data.newCodes.map((entry) => (
          <div
            key={entry.href}
            className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 rounded-lg border border-border/75 bg-card px-4 py-3 transition-colors hover:border-foreground/20 sm:grid-cols-[2.5rem_minmax(0,1fr)_11.5rem]"
          >
            <HomeThumb src={entry.icon} label={entry.gameName} className="h-10 w-10 rounded-md" />
            <div className="min-w-0">
              <Link
                href={entry.href}
                prefetch={false}
                className="block truncate text-sm font-semibold text-foreground transition-colors hover:text-accent"
              >
                {entry.gameName}
              </Link>
              <p className="mb-0 truncate text-xs text-muted">{entry.reward ?? "Free in-game rewards"}</p>
            </div>
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <CopyCodeButton
                code={entry.code}
                variant="bar"
                label={`Copy ${entry.gameName} code ${entry.code}`}
                analytics={{ event: "copy_code", params: { code: entry.code, source: "home_new_codes" } }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Helpful tools & calculators (4 real ToolCards) + a calm one-row section bar for the rest of the site. */
export function HomeToolsAndMore({ data }: { data: HomePageData }) {
  const moreSections = [
    { href: "/games", label: "All games", meta: data.totalFranchises ? `${count(data.totalFranchises)} hubs` : null, icon: Gamepad2 },
    { href: "/games/roblox", label: "Roblox hub", meta: null, icon: BookOpen },
    { href: "/checklists", label: "Checklists", meta: data.totalChecklists ? `${count(data.totalChecklists)}` : null, icon: ListChecks },
    { href: "/quizzes", label: "Quizzes", meta: data.totalQuizzes ? `${count(data.totalQuizzes)}` : null, icon: HelpCircle },
    { href: "/events", label: "Events", meta: null, icon: CalendarDays },
    { href: "/puzzles", label: "Daily puzzles", meta: null, icon: Puzzle },
    { href: "/stats", label: "Live stats", meta: null, icon: BarChart3 }
  ];

  return (
    <section
      aria-labelledby={data.featuredTools.length ? "home-tools-heading" : undefined}
      aria-label={data.featuredTools.length ? undefined : "More sections"}
      className="space-y-6"
    >
      {data.featuredTools.length ? (
        <div>
          <SectionHead
            id="home-tools-heading"
            title="Tools & calculators"
            href="/tools"
            label={data.totalTools ? `All ${count(data.totalTools)} tools` : "All tools"}
          />
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {data.featuredTools.map((tool) => (
              <div key={tool.id ?? tool.href ?? tool.code} className="home-lift h-full">
                <ToolCard
                  tool={tool}
                  href={tool.href ?? `/tools/${tool.code}`}
                  eyebrow={tool.gameLabel}
                  titleAs="h3"
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="border-t border-border/60 pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-muted">More sections:</span>
          {moreSections.map(({ href, label, meta, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              className="home-lift inline-flex items-center gap-1.5 rounded-lg border border-border/75 bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-foreground/25 hover:bg-surface-muted/50"
            >
              <Icon className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} aria-hidden />
              <span>{label}</span>
              {meta ? <span className="tabular-nums text-muted">· {meta}</span> : null}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
