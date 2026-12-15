"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useLazyComponent } from "@/hooks/use-lazy-component";
import type { CatalogTopNavContext, GameTopNavContext, GameTopNavLink } from "@/lib/game-top-nav-types";
import { cn } from "@/lib/utils";

type SiteTopNavProps = {
  className?: string;
  catalogNav?: CatalogTopNavContext | null;
  gameNav?: GameTopNavContext | null;
  onNavigate?: () => void;
};

const gameNavOrder = {
  wiki: 0,
  stats: 1,
  articles: 2,
  codes: 3,
  events: 4,
  checklists: 5,
  map: 7,
  quizzes: 6
} satisfies Record<GameTopNavLink["type"], number>;

const tabLinkClass =
  "inline-flex h-11 shrink-0 items-center border-b-2 border-transparent px-1 text-[0.875rem] font-medium whitespace-nowrap text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

const loadToolsMenu = () => import("@/components/SiteToolsMenu").then((module) => module.SiteToolsMenu);

/**
 * Clean section bar inspired by stack127UI's SectionBar: game or catalog name,
 * crisp vertical divider, and horizontally scrollable flat bottom-underline tabs.
 */
export function SiteTopNav({ className, catalogNav = null, gameNav = null, onNavigate }: SiteTopNavProps) {
  const pathname = usePathname() ?? "";
  const trackRef = useRef<HTMLDivElement>(null);

  // On phones the tab row scrolls sideways; bring the current tab into view without moving the page.
  useEffect(() => {
    const box = trackRef.current;
    const active = box?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!box || !active) return;
    const outer = box.getBoundingClientRect();
    const link = active.getBoundingClientRect();
    if (link.right > outer.right) box.scrollLeft += link.right - outer.right + 16;
    else if (link.left < outer.left) box.scrollLeft += link.left - outer.left - 16;
  }, [pathname, gameNav, catalogNav]);

  if (gameNav) {
    const toolsActive = gameNav.toolsActive || gameNav.tools.some((tool) => pathname === tool.href);
    const orderedLinks = [...gameNav.links].sort((a, b) => gameNavOrder[a.type] - gameNavOrder[b.type]);

    return (
      <nav
        className={cn("flex min-w-0 flex-1 items-center gap-3.5", className)}
        aria-label={`${gameNav.gameName} pages`}
      >
        <div className="inline-flex h-11 min-w-0 max-w-[8rem] shrink-0 items-center gap-2 text-sm font-semibold text-foreground sm:max-w-[16rem]">
          {gameNav.thumbnailUrl ? (
            <span className="relative h-5 w-5 shrink-0 overflow-hidden rounded border border-border/70 bg-surface-muted">
              <Image src={gameNav.thumbnailUrl} alt="" fill sizes="20px" className="object-cover" />
            </span>
          ) : null}
          <span className="min-w-0 truncate">{gameNav.gameName}</span>
        </div>

        <span aria-hidden className="h-4 w-px shrink-0 bg-border" />

        <div
          ref={trackRef}
          className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {orderedLinks.map((link) => {
            const active = link.active || pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={false}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(tabLinkClass, active && "border-accent font-semibold text-foreground")}
              >
                {link.label}
              </Link>
            );
          })}

          {gameNav.tools.length ? (
            <ToolsDropdown gameNav={gameNav} toolsActive={toolsActive} onNavigate={onNavigate} />
          ) : null}
        </div>
      </nav>
    );
  }

  if (catalogNav) {
    return (
      <nav
        className={cn("flex min-w-0 flex-1 items-center gap-3.5", className)}
        aria-label={`${catalogNav.title} catalog`}
      >
        <div className="inline-flex h-11 min-w-0 max-w-[8rem] shrink-0 items-center text-sm font-semibold text-foreground sm:max-w-[16rem]">
          <span className="min-w-0 truncate">{catalogNav.title}</span>
        </div>

        <span aria-hidden className="h-4 w-px shrink-0 bg-border" />

        <div
          ref={trackRef}
          className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {catalogNav.links.map((link) => {
            const active = link.active || pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                prefetch={false}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={cn(tabLinkClass, active && "border-accent font-semibold text-foreground")}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </nav>
    );
  }

  return null;
}

function ToolsDropdown({
  gameNav,
  toolsActive,
  onNavigate
}: {
  gameNav: GameTopNavContext;
  toolsActive: boolean;
  onNavigate?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [Menu, requestMenu] = useLazyComponent(loadToolsMenu);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const triggerId = useId();

  const openMenu = () => {
    requestMenu();
    setOpen(true);
  };

  return (
    <span className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-current={toolsActive ? "page" : undefined}
        data-state={open ? "open" : "closed"}
        className={cn(tabLinkClass, "gap-1", toolsActive && "border-accent font-semibold text-foreground")}
        onPointerEnter={requestMenu}
        onFocus={requestMenu}
        onClick={openMenu}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          openMenu();
        }}
      >
        <span>Tools</span>
        <ChevronDown aria-hidden className="h-3.5 w-3.5" />
      </button>
      {Menu ? (
        <Menu
          tools={gameNav.tools}
          open={open}
          onOpenChange={setOpen}
          onNavigate={onNavigate}
          triggerId={triggerId}
          triggerRef={triggerRef}
        />
      ) : null}
    </span>
  );
}
