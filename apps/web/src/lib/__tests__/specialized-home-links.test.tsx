import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
const state = vi.hoisted(() => ({ moved: false, failWikis: false }));
vi.mock("server-only", () => ({}));
vi.mock("react", async original => ({ ...await original<typeof import("react")>(), cache: (fn: unknown) => fn }));
vi.mock("@/lib/game-landing", () => ({ getGameLandingForLinks: async (namespace: string) => ({ path: namespace === "gta" && state.moved ? "/games/gta" : `/${namespace}/wiki` }) }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => ({ from: () => {
  const query = { select: () => query, eq: () => query, gt: () => query, not: () => query, or: () => query, in: () => query, order: () => query, range: async () => ({ data: [], error: null }), limit: async () => ({ data: [], error: null }) };
  return query;
} }) }));
vi.mock("@/lib/db", () => ({ listPublishedArticles: async () => [], listPublishedChecklists: async () => [] }));
vi.mock("@/lib/tools", () => ({ listPublishedTools: async () => [], listAllPublishedTools: async () => [] }));
vi.mock("@/lib/stats", () => ({ getStatsHome: async () => ({ topGames: [], risers: [], totals: {}, platformChart: { points: [] } }) }));
vi.mock("@/lib/content-counts", () => ({ getContentCounts: async () => ({ codes: 0, wiki: 0, articles: 0, checklists: 0, quizzes: 0, tools: 0 }) }));
vi.mock("@/lib/wiki-index", () => ({
  listAllPublishedWikis: async () => {
    if (state.failWikis) throw new Error("wiki read failed");
    return [];
  }
}));
vi.mock("@/lib/engagement/directory", () => ({
  listPublishedNonRobloxChecklists: async () => [],
  listPublishedNonRobloxQuizzes: async () => []
}));
vi.mock("@/lib/catalog", () => ({ listPublishedTopLevelCatalogPages: async () => [] }));
import { loadHomePageData } from "../home-page-data";
import { hubsSidebarLinksFor, HubsSidebarLayout } from "@/components/hubs/HubsSidebar";
import GamesPage from "@/app/(site)/games/page";
const games = ["arc-raiders", "gta", "red-dead", "minecraft"].map(namespace => ({ namespace, title: namespace, href: `/games/${namespace}`, image: `https://media.bloxodes.com/${namespace}.webp`, pages: [{ kind: "wiki", gameId: "owner", title: `${namespace} wiki`, href: `/wiki/${namespace}-game` }] }));
vi.mock("@/lib/game-site-data", () => ({ listGameCards: async () => games, listGameMenus: async () => games }));
it("includes every published root with the same home card and directory contract", async () => {
  const home = await loadHomePageData();
  expect(home.franchises.map(game => game.name)).toEqual(games.map(game => game.title));
  for (const game of games) {
    expect(home.franchises.find(card => card.name === game.title)).toMatchObject({ href: game.href, image: game.image, links: [{ href: game.pages[0].href, label: game.pages[0].title }] });
    const sidebar = await hubsSidebarLinksFor(game.namespace);
    const markup = renderToStaticMarkup(await HubsSidebarLayout({ canonicalPath: game.href, title: game.title, ...sidebar, children: <p>Body</p> }));
    expect(markup).toContain(`href="${game.pages[0].href}"`);
  }
  const page = await GamesPage();
  const markup = renderToStaticMarkup(page);
  expect(markup).not.toContain("<aside");
  for (const game of games) expect(markup).toContain(`href="${game.href}"`);
});

it("rejects homepage load when the wiki directory read fails", async () => {
  state.failWikis = true;
  try {
    await expect(loadHomePageData()).rejects.toThrow("wiki read failed");
  } finally {
    state.failWikis = false;
  }
});
