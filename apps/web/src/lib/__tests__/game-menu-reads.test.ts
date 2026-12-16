import { beforeEach, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({ game: {} as Record<string, unknown>, wikis: [] as Array<Record<string, unknown>>, selects: [] as Array<[string, string]>, ranges: [] as Array<[string, number]> }));
const root = { id: "root", namespace: "example", slug: "example", kind: "franchise", title: "Example", cover_image: "/root.webp", hero_image: null };
const child = { id: "child", namespace: "example", slug: "example-two", kind: "game", title: "Example Two", cover_image: "/child.webp", hero_image: null };

vi.mock("server-only", () => ({}));
vi.mock("../shared-game-reader", () => ({ createGameReader: () => ({}) }));
vi.mock("../site-route-page", () => ({ getLiveSiteRoute: async () => ({ source: "game", page_type: "wiki", page_id: "page", game_id: state.game.id }) }));
vi.mock("../supabase", () => ({ supabaseAdmin: () => ({ from: (table: string) => {
  const filters: Row = {};
  let offset = 0, limit = 1000;
  const rows = () => (table === "game_wiki_pages_view" ? state.wikis : []).filter(row => !filters.game_id || row.game_id === filters.game_id).slice(offset, offset + limit);
  const query = {
    select: (fields: string) => { state.selects.push([table, fields]); return query; },
    eq: (key: string, value: unknown) => { filters[key] = value; return query; },
    is: () => query, not: () => query, order: () => query,
    range: (from: number, to: number) => { state.ranges.push([table, from]); offset = from; limit = to - from + 1; return query; },
    maybeSingle: async () => ({ data: filters.id ? state.game : root, error: null }),
    then: (resolve: (value: unknown) => unknown) => resolve({ data: rows(), error: null })
  };
  return query;
} }) }));

import { getGameMenuForPath } from "../game-site-data";

const wiki = (gameId: string, path: string) => ({ id: path, namespace: "example", game_id: gameId, title: path, canonical_path: path });

beforeEach(() => {
  state.game = root;
  state.wikis = [wiki("root", "/wiki/b"), wiki("child", "/wiki/a")];
  state.selects.length = 0;
  state.ranges.length = 0;
});

it("builds a franchise menu in path order from the sidebar's page reads", async () => {
  const menu = await getGameMenuForPath("/games/example");
  expect(menu).toMatchObject({ title: "Example", href: "/games/example", image: "/root.webp" });
  expect(menu?.pages.map(page => page.href)).toEqual(["/wiki/a", "/wiki/b"]);
  expect(state.ranges).toEqual([]);
  expect(state.selects.some(([table]) => table === "game_collection_pages_view")).toBe(false);
});

it("gives one game its own title, home and pages with the franchise artwork", async () => {
  state.game = child;
  const menu = await getGameMenuForPath("/wiki/a");
  expect(menu).toMatchObject({ title: "Example Two", href: "/wiki/example-two", image: "/root.webp" });
  expect(menu?.pages.map(page => page.href)).toEqual(["/wiki/a"]);
});

it("pages through a list too long for one read", async () => {
  state.wikis = Array.from({ length: 1001 }, (_, index) => wiki("root", `/wiki/${index}`));
  expect((await getGameMenuForPath("/games/example"))?.pages).toHaveLength(1001);
  expect(state.ranges).toEqual([["game_wiki_pages_view", 0], ["game_wiki_pages_view", 1000]]);
});
