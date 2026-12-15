import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement, ReactNode } from "react";
import { GameMenuBridge } from "@/components/games/GameMenuBridge";
import { getGameRoot } from "@/lib/game-registry";
import { getGameMenuForPath } from "@/lib/game-site-data";
import { resolvePageTypeNamespace } from "@/lib/page-type-game-route-core";
import type { SharedGameGame } from "@/lib/shared-game-reader";
import { getLiveSiteRoute, type LiveSiteRoute } from "@/lib/site-route-page";

// Shared by every page-type resolver in this folder. Never import a page renderer
// or a stylesheet here: Next bundles them into every route that uses this file.

export type GameRoute = { render: () => Promise<ReactElement>; metadata: () => Promise<Metadata> };
export type GameRouteContext<Page> = { root: SharedGameGame; path: string; basePath: string; currentPage: number; page: Page };

type GameRouteDefinition<Page> = {
  pageType: LiveSiteRoute["page_type"];
  /** Only collections have `/page/N` URLs. */
  paginated?: boolean;
  byId: (namespace: string, id: string) => Promise<Page | null>;
  byPath: (namespace: string, path: string) => Promise<Page | null>;
  render: (context: GameRouteContext<Page>) => ReactNode | Promise<ReactNode>;
  metadata: (context: GameRouteContext<Page>) => Metadata | Promise<Metadata>;
};

async function loadContext<Page extends { canonical_path?: string | null }>(
  namespace: string,
  path: string,
  definition: GameRouteDefinition<Page>
): Promise<GameRouteContext<Page>> {
  const root = await getGameRoot(namespace);
  if (!root) notFound();
  const match = /\/page\/([1-9]\d*)$/.exec(path);
  const currentPage = match ? Number(match[1]) : 1;
  const basePath = match ? path.slice(0, match.index) : path;
  if (!Number.isSafeInteger(currentPage) || (/\/page\//.test(path) && !match)) notFound();
  if (match && !definition.paginated) notFound();

  const route = await getLiveSiteRoute(basePath);
  let page: Page | null = null;
  if (route === undefined) {
    page = await definition.byPath(namespace, basePath);
  } else if (route) {
    if (route.source !== "game" || route.page_type !== definition.pageType) notFound();
    page = await definition.byId(namespace, route.page_id);
    // By-path readers only match a page at its own canonical path; keep that guarantee for ID reads.
    if (page?.canonical_path && page.canonical_path !== basePath) page = null;
  }
  if (!page) notFound();
  return { root, path, basePath, currentPage, page };
}

/** Resolves one game page of one type, or null when no game owns the path. */
export async function resolveGameRoute<Page extends { canonical_path?: string | null }>(
  path: string,
  definition: GameRouteDefinition<Page>
): Promise<GameRoute | null> {
  const namespace = await resolvePageTypeNamespace(path);
  if (!namespace) return null;
  return {
    async render() {
      const context = await loadContext(namespace, path, definition);
      // Menu failure must never prevent the page itself from rendering.
      const menuPromise = getGameMenuForPath(context.basePath).catch(() => null);
      const page = await definition.render(context);
      const menu = await menuPromise;
      return <><GameMenuBridge path={path} menu={menu} />{page}</>;
    },
    async metadata() {
      return definition.metadata(await loadContext(namespace, path, definition));
    },
  };
}
