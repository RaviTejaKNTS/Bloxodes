"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { BookOpen, CalendarDays, ChevronRight, HelpCircle, ListChecks, Calculator, Ticket, type LucideIcon } from "lucide-react";
import { CardImage } from "@/components/CardImage";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { formatCompactNumber } from "@/lib/stats-format";
import { cn } from "@/lib/utils";
import type { HomeGamePanel } from "@/lib/home-page-data";

const STATUS_LABEL = { current: "Live now", upcoming: "Starting soon", past: "Ended" } as const;

function PanelRow({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="group -mx-2 flex items-center gap-3 rounded-md px-2 py-2.5 text-sm text-foreground transition-colors hover:bg-surface-muted/55">
        <Icon className="h-4 w-4 shrink-0 text-muted transition-colors group-hover:text-accent" strokeWidth={1.75} aria-hidden />
        <span className="flex min-w-0 flex-1 items-center gap-2 font-medium transition-colors group-hover:text-accent">{children}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted/60 transition-colors group-hover:text-foreground" aria-hidden />
      </Link>
    </li>
  );
}

function GamePanel({ game }: { game: HomeGamePanel }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border/75 bg-card lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Link href={game.wiki?.href ?? game.codes?.href ?? "/wiki"} className="relative block aspect-video bg-surface-muted lg:aspect-auto lg:min-h-[16rem]" tabIndex={-1}>
        <span className="absolute inset-0">
          <CardImage src={game.cover} alt={game.name} />
        </span>
      </Link>
      <div className="p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h3 className="mb-0 text-xl font-semibold tracking-[-0.02em] text-foreground sm:text-2xl">{game.name}</h3>
          {typeof game.playing === "number" ? (
            <p className="inline-flex items-center gap-1.5 text-xs tabular-nums text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
              <b className="font-semibold text-foreground">{formatCompactNumber(game.playing)}</b> playing
              {typeof game.rating === "number" ? ` · ${game.rating.toFixed(0)}% rating` : null}
            </p>
          ) : null}
        </div>

        {game.codes ? (
          <div className="mt-4 rounded-md border border-border/60 bg-background/70 p-3">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
                <Ticket className="h-3.5 w-3.5 text-accent" aria-hidden />
                <span className="font-semibold tabular-nums text-foreground">{game.codes.activeCount}</span>{" "}
                active {game.codes.activeCount === 1 ? "code" : "codes"}
              </p>
              <Link href={game.codes.href} className="text-xs font-medium text-muted transition-colors hover:text-accent">
                All codes →
              </Link>
            </div>
            {game.codes.latest.length ? (
              <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {game.codes.latest.map((code) => (
                  <CopyCodeButton
                    key={code}
                    code={code}
                    variant="bar"
                    label={`Copy ${game.name} code ${code}`}
                    analytics={{ event: "copy_code", params: { code, source: "home_game_switcher" } }}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <ul className="mt-3 divide-y divide-border/60">
          {game.wiki ? (
            <PanelRow href={game.wiki.href} icon={BookOpen}>
              <span className="truncate">{game.wiki.label}</span>
            </PanelRow>
          ) : null}
          {game.checklist ? (
            <PanelRow href={game.checklist.href} icon={ListChecks}>
              <span className="truncate">{game.checklist.tasks ? `${game.checklist.tasks}-task 100% checklist` : game.checklist.label}</span>
            </PanelRow>
          ) : null}
          {game.event ? (
            <PanelRow href={game.event.href} icon={CalendarDays}>
              <span className="truncate">{game.event.label}</span>
              <span
                className={cn(
                  "shrink-0 text-xs font-medium tabular-nums",
                  game.event.status === "current" && "text-emerald-600 dark:text-emerald-400",
                  game.event.status === "upcoming" && "text-accent",
                  game.event.status === "past" && "text-muted"
                )}
              >
                {game.event.timeLabel ?? STATUS_LABEL[game.event.status]}
              </span>
            </PanelRow>
          ) : null}
          {game.quiz ? (
            <PanelRow href={game.quiz.href} icon={HelpCircle}>
              <span className="truncate">{game.quiz.label}</span>
            </PanelRow>
          ) : null}
          {game.tool ? (
            <PanelRow href={game.tool.href} icon={Calculator}>
              <span className="truncate">{game.tool.count > 1 ? `${game.tool.count} ${game.name} tools` : game.tool.label}</span>
            </PanelRow>
          ) : null}
        </ul>
      </div>
    </div>
  );
}

/** Interactive game hub switcher. Every panel renders in SSR HTML; only the selected one shows. */
export function HomeGameSwitcher({ games, className }: { games: HomeGamePanel[]; className?: string }) {
  const [active, setActive] = useState(0);
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  if (!games.length) return null;

  // Arrow keys, Home and End move between tabs (one Tab stop for the whole list).
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = games.length - 1;
    const next =
      event.key === "ArrowRight" ? (active === last ? 0 : active + 1)
      : event.key === "ArrowLeft" ? (active === 0 ? last : active - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <section className={className}>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="mb-0 text-lg font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-xl">Pick your game</h2>
        <Link href="/wiki" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-muted transition-colors hover:text-accent">
          <span>All games</span>
          <span aria-hidden>→</span>
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="Games"
        onKeyDown={handleKeyDown}
        className="mb-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {games.map((game, index) => {
          const selected = index === active;
          return (
            <button
              key={game.universeId}
              ref={(element) => {
                tabRefs.current[index] = element;
              }}
              type="button"
              role="tab"
              tabIndex={selected ? 0 : -1}
              id={`${baseId}-tab-${index}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${index}`}
              onClick={() => setActive(index)}
              className={cn(
                "relative flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "border-border bg-card text-foreground"
                  : "border-transparent bg-transparent text-muted hover:bg-surface-muted/70 hover:text-foreground"
              )}
            >
              <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border/50 bg-surface-muted text-xs font-semibold text-muted">
                {game.icon && !game.icon.endsWith("/Bloxodes.png") ? (
                  <CardImage src={game.icon} alt="" fallback="/android-chrome-192x192.png" />
                ) : (
                  game.name.trim().charAt(0).toUpperCase() || "G"
                )}
              </span>
              <span className="min-w-0">
                <span className="block max-w-[9.5rem] truncate text-[0.84rem] font-semibold leading-tight">{game.name}</span>
                {typeof game.playing === "number" ? (
                  <span className="mt-0.5 block text-[11px] tabular-nums text-muted">{formatCompactNumber(game.playing)} playing</span>
                ) : null}
              </span>
              {selected ? <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent" /> : null}
            </button>
          );
        })}
      </div>

      {games.map((game, index) => (
        <div
          key={game.universeId}
          role="tabpanel"
          id={`${baseId}-panel-${index}`}
          aria-labelledby={`${baseId}-tab-${index}`}
          hidden={index !== active}
        >
          <GamePanel game={game} />
        </div>
      ))}
    </section>
  );
}
