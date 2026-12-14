"use client";

import { useEffect, useRef, type RefObject } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { isNavLinkActive, siteNavLinks } from "@/lib/site-navigation";
import styles from "@/components/shell.module.css";

type SiteMoreDrawerProps = {
  id: string;
  open: boolean;
  onClose: () => void;
  pathname: string;
  returnFocusRef: RefObject<HTMLElement | null>;
};

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep Tab inside `container` while focus is in it. Focus in a nested dialog is left alone. */
export function trapTabKey(event: KeyboardEvent, container: HTMLElement | null) {
  if (!container || !container.contains(document.activeElement)) return;
  // Skip elements taken out of the tab order (search results use tabindex="-1") and hidden ones.
  const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (element) => element.tabIndex >= 0 && (element.getClientRects().length > 0 || element === document.activeElement)
  );
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Mobile bottom sheet (right drawer on wide screens) listing every section link and theme switch.
 * Stays in the server HTML (hidden until opened) so crawlers see every section link on every page.
 */
export function SiteMoreDrawer({ id, open, onClose, pathname, returnFocusRef }: SiteMoreDrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const returnTo = returnFocusRef.current;
    closeRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      // A dialog opened on top (search or feedback) handles its own keys.
      if (event.defaultPrevented) return;
      const focused = document.activeElement;
      if (focused?.closest('[role="dialog"]') && !panelRef.current?.contains(focused)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      } else if (event.key === "Tab") {
        trapTabKey(event, panelRef.current);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      returnTo?.focus();
    };
  }, [open, onClose, returnFocusRef]);

  return (
    <div id={id} hidden={!open}>
      <div aria-hidden className="fixed inset-0 z-[100000] bg-black/55" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="More"
        className={styles.sheetPanel}
      >
        <div aria-hidden className={styles.sheetHandle} />
        <div className="flex items-center justify-between px-5 pb-2 pt-1">
          {open ? <h2 className="mb-0 text-sm font-semibold text-foreground">More</h2> : <span />}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={styles.iconButton}
          >
            <X aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </button>
        </div>

        <nav aria-label="Browse" className="pb-2">
          <ul className={styles.list}>
            {siteNavLinks.map((link) => {
              const active = isNavLinkActive(pathname, link.href);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={onClose}
                    data-active={active ? "true" : "false"}
                    aria-current={active ? "page" : undefined}
                    className={styles.sheetItem}
                  >
                    <link.icon aria-hidden className={styles.icon} strokeWidth={1.75} />
                    <span className="truncate">{link.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className={styles.divider} />

        <div className="pt-2">
          <div className="flex items-center justify-between px-5 py-1.5">
            <span className="text-sm font-medium text-muted">Theme</span>
            <ThemeToggle className="h-8 w-8 border-border/70 bg-transparent shadow-none hover:bg-sidebar-accent" />
          </div>
        </div>
      </div>
    </div>
  );
}
