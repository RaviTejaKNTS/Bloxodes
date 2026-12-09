"use client";

import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { NITRO_HEAD_STUB, NITRO_PLACEMENT_IDS, NITRO_SCRIPT_SRC } from "@/config/nitro";
import { inContentSizesForWidth, planInContentSlots, type ArticleChildMetrics } from "@/lib/ads/in-content-slots";

// Nitro (NitroPay) ads. Rendered only when NEXT_PUBLIC_AD_PROVIDER=nitro in a production build.
//
// Hydration: like Mediavine, nothing may touch #article-body or the rail before React has
// hydrated (see bloxodes-docs/operations/ads.md). The script loads afterInteractive, and every
// placement is created from an effect that also waits for the window load event and an idle
// moment. Placements never change the URL.
//
// Client navigation: the script runs with data-spa="auto", so Nitro refreshes the ads that
// persist across pages (anchor and floating video). The per-page placements (sidebar stack and
// in-content slots) are our own elements: on every pathname change we remove them and create
// them again for the new page, which is the cleanup Nitro documents for SPAs.

type NitroAdOptions = Record<string, unknown>;

type NitroAdsGlobal = {
  createAd: (id: string, options: NitroAdOptions) => unknown;
  addUserToken?: (...args: unknown[]) => void;
  queue?: unknown[];
};

declare global {
  interface Window {
    nitroAds?: NitroAdsGlobal;
  }
}

const SIDEBAR_MEDIA_QUERY = "(min-width: 1024px)";
const SIDEBAR_MIN_HEIGHT = 600;
const PAGE_WAIT_MS = 6_000;
// Gives client-filtered pages (such as filtered catalogs) time to swap in their final content
// before in-content slots are measured.
const PAGE_SETTLE_MS = 600;
// Nitro's own default shows the anchor on mobile only; this query keeps it on every screen size.
const ANCHOR_MEDIA_QUERY = "(min-width: 0px)";
const REPORT_OPTIONS = { enabled: true, icon: true, wording: "Report Ad", position: "top-right" };

function ensureNitroStub() {
  if (window.nitroAds) return;
  // Same stub as NITRO_HEAD_STUB, in case a placement runs before the inline tag.
  const queue: unknown[] = [];
  window.nitroAds = {
    createAd(...args: unknown[]) {
      return new Promise(resolve => {
        queue.push(["createAd", args, resolve]);
      });
    },
    addUserToken(...args: unknown[]) {
      queue.push(["addUserToken", args]);
    },
    queue
  };
}

function createNitroAd(id: string, options: NitroAdOptions) {
  ensureNitroStub();
  try {
    const result = window.nitroAds?.createAd(id, options);
    if (result && typeof (result as Promise<unknown>).catch === "function") {
      (result as Promise<unknown>).catch(() => undefined);
    }
  } catch {
    // An ad that fails to create must never break the page.
  }
}

/** Runs `callback` after the window load event and an idle moment. Returns a cancel function. */
function afterPageSettles(callback: () => void, delayMs = 0): () => void {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let idle: number | undefined;

  const run = () => {
    if (cancelled) return;
    timer = setTimeout(() => {
      if (cancelled) return;
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(() => {
          if (!cancelled) callback();
        }, { timeout: 1_000 });
      } else {
        callback();
      }
    }, delayMs);
  };

  if (document.readyState === "complete") run();
  else window.addEventListener("load", run, { once: true });

  return () => {
    cancelled = true;
    window.removeEventListener("load", run);
    if (timer) clearTimeout(timer);
    if (idle !== undefined && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
  };
}

/** Waits for the new page's content (it may stream in after the pathname changes). */
function waitForPageContent(callback: () => void): () => void {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const startedAt = Date.now();
  const check = () => {
    if (cancelled) return;
    const ready = document.getElementById("article-body") || document.querySelector("aside#sidebar");
    if (ready || Date.now() - startedAt > PAGE_WAIT_MS) {
      callback();
      return;
    }
    timer = setTimeout(check, 250);
  };
  check();
  return () => {
    cancelled = true;
    if (timer) clearTimeout(timer);
  };
}

function isDisplayed(element: HTMLElement) {
  if (element.hidden) return false;
  const style = window.getComputedStyle(element);
  return style.display !== "none" && style.visibility !== "hidden";
}

function siteHeaderOffset() {
  const header = document.querySelector<HTMLElement>("header.site-header");
  return Math.round((header?.getBoundingClientRect().height ?? 0) + 16);
}

function sidebarSizes(width: number): [number, number][] {
  const sizes: [number, number][] = [[300, 250]];
  if (width >= 320) sizes.push([320, 100], [320, 50]);
  return sizes;
}

// Sticky stack at the end of the page rail (aside#sidebar from PageSidebar), desktop only.
// Nitro needs the container's height to be set before createAd, so it fills the rest of the rail.
function createSidebarStack(demo: boolean): HTMLElement | null {
  if (!window.matchMedia(SIDEBAR_MEDIA_QUERY).matches) return null;
  const aside = document.querySelector<HTMLElement>("aside#sidebar");
  if (!aside || aside.offsetParent === null || !isDisplayed(aside)) return null;
  const width = aside.clientWidth;
  if (width < 300) return null;

  const asideRect = aside.getBoundingClientRect();
  const visibleChildren = Array.from(aside.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement && isDisplayed(child)
  );
  const last = visibleChildren[visibleChildren.length - 1];
  const contentBottom = last ? last.getBoundingClientRect().bottom : asideRect.top;
  // PageSidebar spaces its children 1rem apart; keep a few px spare so the rail never grows.
  const height = Math.floor(asideRect.bottom - contentBottom - 16 - 4);
  if (height < SIDEBAR_MIN_HEIGHT) return null;

  const container = document.createElement("div");
  container.id = NITRO_PLACEMENT_IDS.sidebar;
  container.dataset.nitroSlot = "sidebar";
  container.style.height = `${height}px`;
  container.style.width = "100%";
  aside.appendChild(container);

  createNitroAd(container.id, {
    format: "sticky-stack",
    sizes: sidebarSizes(width),
    stickyStackSpace: 1.5,
    stickyStackOffset: siteHeaderOffset(),
    mediaQuery: SIDEBAR_MEDIA_QUERY,
    report: REPORT_OPTIONS,
    ...(demo ? { demo: true } : {})
  });
  return container;
}

// Standard display slots between the direct children of #article-body, about one per
// viewport height. The class reuses the existing ad-slot CSS in apps/web/src/styles/ads-*.css.
function createInContentSlots(demo: boolean): HTMLElement[] {
  const body = document.getElementById("article-body");
  if (!body || !isDisplayed(body)) return [];

  const children = Array.from(body.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
  const bodyTop = body.getBoundingClientRect().top;
  const metrics: ArticleChildMetrics[] = children.map(child => {
    const rect = child.getBoundingClientRect();
    return {
      top: rect.top - bodyTop,
      bottom: rect.bottom - bodyTop,
      heading: /^H[1-6]$/.test(child.tagName),
      hidden: rect.height === 0 || !isDisplayed(child)
    };
  });

  const sizes = inContentSizesForWidth(body.clientWidth);
  return planInContentSlots(metrics, { viewportHeight: window.innerHeight }).map((childIndex, slotIndex) => {
    const slot = document.createElement("div");
    slot.id = `${NITRO_PLACEMENT_IDS.inContentPrefix}-${slotIndex + 1}`;
    slot.className = "adunitwrapper nitro-incontent";
    slot.dataset.nitroSlot = "incontent";
    slot.style.cssText = "width:100%;margin:1.5rem auto;text-align:center;min-height:50px;";
    children[childIndex].after(slot);
    createNitroAd(slot.id, {
      sizes,
      renderVisibleOnly: true,
      report: REPORT_OPTIONS,
      ...(demo ? { demo: true } : {})
    });
    return slot;
  });
}

function NitroPlacements({ demo }: { demo: boolean }) {
  const pathname = usePathname();

  // Anchor and floating video live for the whole visit; Nitro refreshes them on navigation.
  useEffect(() => {
    const ids = [NITRO_PLACEMENT_IDS.anchor, NITRO_PLACEMENT_IDS.video];
    const cancel = afterPageSettles(() => {
      const demoOption = demo ? { demo: true } : {};
      createNitroAd(NITRO_PLACEMENT_IDS.anchor, {
        format: "anchor",
        anchor: "bottom",
        anchorPersistClose: false,
        mediaQuery: ANCHOR_MEDIA_QUERY,
        ...demoOption
      });
      createNitroAd(NITRO_PLACEMENT_IDS.video, { format: "floating", ...demoOption });
    });
    return () => {
      cancel();
      for (const id of ids) document.getElementById(id)?.remove();
    };
  }, [demo]);

  // Sidebar stack and in-content slots belong to one page.
  useEffect(() => {
    const created: HTMLElement[] = [];
    let cancelSettle: (() => void) | undefined;
    const cancelWait = waitForPageContent(() => {
      cancelSettle = afterPageSettles(() => {
        const sidebar = createSidebarStack(demo);
        if (sidebar) created.push(sidebar);
        created.push(...createInContentSlots(demo));
      }, PAGE_SETTLE_MS);
    });
    return () => {
      cancelWait();
      cancelSettle?.();
      for (const element of created) element.remove();
    };
  }, [pathname, demo]);

  return null;
}

// Demo builds only (staging): Nitro's demo mode can return no placeholder, and then it hides
// the slot, so reviewers see blank space. Draw our own labelled box behind every slot so the
// layout stays visible. A real ad, when one fills, covers the box.
const DEMO_SLOT_CSS = `
.nitro-incontent[data-nitro-slot],
[id^="bloxodes-sidebar__"],
#bloxodes-anchor,
#bloxodes-video {
  outline: 2px dashed #3b82f6;
  outline-offset: -2px;
  background: repeating-linear-gradient(45deg, rgba(59,130,246,.10) 0 12px, rgba(59,130,246,.18) 12px 24px);
}
.nitro-incontent[data-nitro-slot],
[id^="bloxodes-sidebar__"] { position: relative; min-width: 300px; min-height: 250px !important; }
.nitro-incontent[data-nitro-slot]::before,
[id^="bloxodes-sidebar__"]::before,
#bloxodes-anchor::before,
#bloxodes-video::before {
  content: "Ad slot: " attr(id);
  position: absolute; top: 6px; left: 8px; z-index: 0;
  font: 600 12px/1.2 system-ui, sans-serif; color: #93c5fd; pointer-events: none;
}
`;

export function NitroAds({ demo = false }: { demo?: boolean }) {
  return (
    <>
      {demo ? <style id="nitro-demo-slots">{DEMO_SLOT_CSS}</style> : null}
      <Script
        id="nitro-ads-stub"
        strategy="afterInteractive"
        data-cfasync="false"
        dangerouslySetInnerHTML={{ __html: NITRO_HEAD_STUB }}
      />
      <Script
        id="nitro-ads-script"
        strategy="afterInteractive"
        async
        src={NITRO_SCRIPT_SRC}
        data-cfasync="false"
        data-spa="auto"
        {...(demo ? { "data-demo": "true" } : {})}
      />
      <NitroPlacements demo={demo} />
    </>
  );
}
