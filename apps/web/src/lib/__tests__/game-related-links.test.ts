import { beforeEach, expect, it, vi } from "vitest";

type Row = { id: string; game_id: string; title: string; canonical_path: string; cover_image?: string | null };
const mocks = vi.hoisted(() => ({
  rows: {} as Record<string, unknown[]>,
  tables: [] as string[],
  images: vi.fn(async (page: { id: string }) => [`https://example.com/${page.id}.png`]),
  artwork: vi.fn(async () => ({ cover_image: "https://example.com/game.png", hero_image: null }))
}));
vi.mock("server-only", () => ({}));
vi.mock("../game-artwork", () => ({ readGameArtwork: mocks.artwork }));
vi.mock("../shared-game-reader", () => ({ createGameReader: () => ({ listPublishedSharedGameWikiCollectionImageUrls: mocks.images }) }));
vi.mock("../supabase", () => ({ supabaseAdmin: () => ({ from: (table: string) => {
  mocks.tables.push(table);
  const query = {
    select: () => query, eq: () => query, not: () => query,
    order: async () => ({ data: mocks.rows[table] ?? [], error: null })
  };
  return query;
} }) }));

import { listGameRelatedLinks } from "../game-registry";

const rows = (prefix: string, count: number, extra: Partial<Row> = {}): Row[] => Array.from({ length: count }, (_, index) => ({
  id: `${prefix}-${index + 1}`, game_id: "game", title: `${prefix} ${index + 1}`, canonical_path: `/${prefix}/${index + 1}`, ...extra
}));

beforeEach(() => {
  mocks.tables.length = 0;
  mocks.images.mockClear();
  mocks.artwork.mockClear();
  mocks.rows = {
    game_wiki_pages_view: rows("wiki", 2, { cover_image: "https://example.com/wiki.png" }),
    game_collection_pages_view: rows("items", 11),
    game_code_pages_view: rows("codes", 1)
  };
});

it("shows one page of each kind first, then fills up to six without the current page", async () => {
  const links = await listGameRelatedLinks("example", undefined, "/wiki/1");
  expect(links.map((link) => link.href)).toEqual(["/wiki/2", "/codes/1", "/items/1", "/items/2", "/items/3", "/items/4"]);
  expect(links.map((link) => link.image)).toEqual([
    "https://example.com/wiki.png", "https://example.com/game.png",
    "https://example.com/items-1.png", "https://example.com/items-2.png", "https://example.com/items-3.png", "https://example.com/items-4.png"
  ]);
});

it("reads each page table once and loads images only for the links it shows", async () => {
  await listGameRelatedLinks("example", undefined, "/wiki/1");
  expect(mocks.tables).toHaveLength(9);
  expect(new Set(mocks.tables).size).toBe(9);
  expect(mocks.images).toHaveBeenCalledTimes(4);
  // Only the codes page has no image of its own.
  expect(mocks.artwork).toHaveBeenCalledTimes(1);
});
