"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Search } from "lucide-react";
import { AccountSheetButton } from "@/components/AccountSheetButton";
import { GlobalSearchOverlay } from "@/components/GlobalSearchOverlay";
import { SiteLogo } from "@/components/SiteLogo";
import { SiteMoreDrawer } from "@/components/SiteMoreDrawer";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useGameMenus } from "@/lib/game-menu-store";
import { isNavLinkActive, siteNavLinks, type SidebarAccount } from "@/lib/site-navigation";
import { cn } from "@/lib/utils";
import styles from "@/components/shell.module.css";

type SiteHeaderProps = {
  account: SidebarAccount;
  linkPaths?: Record<string, string>;
};

export const SITE_MORE_DRAWER_ID = "site-more-drawer";

/**
 * Primary navigation frame:
 * - Desktop (>=768px): fixed 56px left icon rail (never an <aside>, so Mediavine's right rail
 *   stays the only aside on the page) that expands as an overlay on hover or keyboard focus.
 * - Mobile (<768px): sticky top bar + More bottom sheet, keeping the bottom edge clear for
 *   Mediavine and Nitro bottom anchor ads.
 */
export function SiteHeader({ account, linkPaths = {} }: SiteHeaderProps) {
  const pathname = usePathname() ?? "/";
  const gameMenus = useGameMenus(pathname);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const closeMore = useCallback(() => setMoreOpen(false), [setMoreOpen]);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  return (
    <>
      <div className={styles.rail} data-site-rail>
        <div className={styles.railHeader}>
          <SiteLogo variant="rail" />
        </div>

        <div className={styles.divider} />

        <div className={styles.railScroll}>
          <div className="mb-1">
            <button
              type="button"
              data-search-trigger
              aria-label="Search"
              aria-haspopup="dialog"
              aria-keyshortcuts="Control+K Meta+K"
              title="Search (Ctrl+K)"
              className={styles.item}
            >
              <Search aria-hidden className={styles.icon} strokeWidth={1.75} />
              <span className={styles.label}>Search</span>
              <kbd aria-hidden className={styles.kbd}>⌘K</kbd>
            </button>
          </div>

          <nav aria-label="Primary">
            <ul className={styles.list}>
              {siteNavLinks.map((link) => {
                const active = isNavLinkActive(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      prefetch={false}
                      data-site-nav-link
                      data-active={active ? "true" : "false"}
                      aria-current={active ? "page" : undefined}
                      title={link.label}
                      className={styles.item}
                    >
                      <link.icon aria-hidden className={styles.icon} strokeWidth={1.75} />
                      <span className={styles.label}>{link.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className={styles.divider} />

        <div className={styles.railFooter}>
          <ul className={styles.list}>
            <li>
              <ThemeToggle variant="rail" />
            </li>
            <li>
              <AccountSheetButton account={account} variant="rail" />
            </li>
          </ul>
        </div>
      </div>

      <header className={cn("site-header sticky top-0 md:hidden", styles.mobileHeader)}>
        <div className={styles.mobileHeaderInner}>
          <SiteLogo className="h-7" eager />
          <div className={styles.mobileActions}>
            <button
              type="button"
              data-search-trigger
              aria-label="Search"
              aria-haspopup="dialog"
              aria-keyshortcuts="Control+K Meta+K"
              title="Search (Ctrl+K)"
              className={styles.iconButton}
            >
              <Search aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </button>
            <AccountSheetButton account={account} variant="icon" />
            <button
              ref={moreButtonRef}
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-label="More"
              title="More"
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              aria-controls={SITE_MORE_DRAWER_ID}
              className={cn(styles.iconButton, "md:hidden")}
            >
              <Menu aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      <SiteMoreDrawer
        id={SITE_MORE_DRAWER_ID}
        open={moreOpen}
        onClose={closeMore}
        pathname={pathname}
        returnFocusRef={moreButtonRef}
      />
      <GlobalSearchOverlay linkPaths={linkPaths} gameMenus={gameMenus} />
    </>
  );
}
