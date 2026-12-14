"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Calculator,
  Gamepad2,
  Gift,
  HelpCircle,
  Image as ImageIcon,
  ListChecks,
  Map as MapIcon,
  Music,
  Package,
  Shirt,
  Ticket,
  type LucideIcon
} from "lucide-react";
import type { HomeSuggestionGroup, HomeSuggestionIcon } from "@/lib/home-page-data";
import { cn } from "@/lib/utils";

const SUGGESTION_ICONS: Record<HomeSuggestionIcon, LucideIcon> = {
  image: ImageIcon,
  music: Music,
  gift: Gift,
  package: Package,
  shirt: Shirt,
  map: MapIcon,
  calculator: Calculator,
  book: BookOpen,
  ticket: Ticket,
  checklist: ListChecks,
  quiz: HelpCircle,
  stats: BarChart3,
  gamepad: Gamepad2
};

export function HomeSuggestions({ groups }: { groups: HomeSuggestionGroup[] }) {
  const [activeId, setActiveId] = useState(groups[0]?.id ?? "popular");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  if (!groups.length) return null;

  const activeIndex = Math.max(
    0,
    groups.findIndex((group) => group.id === activeId)
  );
  const activeGroup = groups[activeIndex] ?? groups[0];

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % groups.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + groups.length) % groups.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = groups.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextGroup = groups[nextIndex];
    if (!nextGroup) return;
    setActiveId(nextGroup.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <section aria-labelledby="home-suggestions-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="home-suggestions-heading"
          className="mb-0 text-lg font-semibold leading-tight tracking-[-0.02em] text-foreground sm:text-[1.1875rem]"
        >
          Start exploring
        </h2>

        <div
          role="tablist"
          aria-label="Content suggestions"
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-border/75 bg-surface-muted/60 p-1"
        >
          {groups.map((group, index) => {
            const isActive = group.id === activeGroup.id;
            const tabId = `home-suggestions-tab-${group.id}`;
            const panelId = `home-suggestions-panel-${group.id}`;
            return (
              <button
                key={group.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={panelId}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveId(group.id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isActive
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted hover:text-foreground"
                )}
              >
                {group.label}
              </button>
            );
          })}
        </div>
      </div>

      {groups.map((group) => {
        const isActive = group.id === activeGroup.id;
        return (
          <div
            key={group.id}
            id={`home-suggestions-panel-${group.id}`}
            role="tabpanel"
            aria-labelledby={`home-suggestions-tab-${group.id}`}
            hidden={!isActive}
            className={cn(
              "home-tab-fade grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4",
              isActive ? "grid" : "hidden"
            )}
          >
            {group.items.map((item) => {
              const Icon = SUGGESTION_ICONS[item.icon] ?? BookOpen;
              return (
                <Link
                  key={`${group.id}:${item.href}`}
                  href={item.href}
                  prefetch={false}
                  className="home-lift group flex flex-col justify-between rounded-lg border border-border/75 bg-card p-4 hover:border-foreground/25 hover:bg-surface-muted/30"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background text-muted transition-colors group-hover:border-accent/40 group-hover:text-accent">
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    </span>
                    <div className="flex items-center gap-1.5">
                      {item.badge ? (
                        <span className="rounded-full border border-border/70 bg-surface-muted/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted">
                          {item.badge}
                        </span>
                      ) : null}
                      <ArrowUpRight
                        className="h-3.5 w-3.5 text-muted/50 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
                        aria-hidden
                      />
                    </div>
                  </div>

                  <div className="mt-4 space-y-1">
                    <h3 className="mb-0 text-[0.95rem] font-semibold leading-snug tracking-[-0.01em] text-foreground transition-colors group-hover:text-accent">
                      {item.title}
                    </h3>
                    <p className="mb-0 line-clamp-2 text-xs leading-relaxed text-muted">
                      {item.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        );
      })}
    </section>
  );
}
