import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildRedirectSnapshot } from "../site-route-resolver";

type Row = Record<string, unknown>;
const state = vi.hoisted(() => ({
  rows: {} as Record<string, Row[]>,
  queries: [] as Array<{ table: string; filters: Record<string, unknown> }>
}));
vi.mock("server-only", () => ({}));
vi.mock("../site-config", () => ({ SEARCH_INDEXING_ENABLED: true }));
vi.mock("../site-route-snapshot", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../site-route-snapshot")>()),
  readGameIndexPaths: async () => null,
  readRedirectSnapshot: async () => buildRedirectSnapshot([])
}));
vi.mock("../supabase-admin", () => ({
  supabaseAdmin: () => ({
    from(table: string) {
      const filters: Record<string, unknown> = {};
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => { filters[column] = value; return query; },
        order: () => query,
        limit: () => query,
        maybeSingle: async () => {
          state.queries.push({ table, filters: { ...filters } });
          const row = (state.rows[table] ?? []).find((candidate) =>
            Object.entries(filters).every(([column, value]) => candidate[column] === value)
          );
          return { data: row ?? null, error: null };
        }
      };
      return query;
    }
  })
}));

import { proxy } from "../../proxy";
import {
  createStatsGameRedirectResolver,
  statsGameCanonicalSlug,
  statsGameSlugFromPath,
  type StatsGameSlugRow
} from "../stats-game-slug";

const request = (path: string) => new NextRequest(`http://localhost:3000${path}`);

describe("stats game slugs", () => {
  it("builds the canonical slug from the stored slug or name plus the universe ID", () => {
    expect(statsGameCanonicalSlug({ universe_id: 10148749921, slug: "animal-hospital", name: "Animal Hospital" }))
      .toBe("animal-hospital-10148749921");
    expect(statsGameCanonicalSlug({ universe_id: 5, slug: null, name: "[UPD] Fish It!" })).toBe("upd-fish-it-5");
    expect(statsGameCanonicalSlug({ universe_id: 5, slug: "", name: null })).toBe("roblox-game-5");
  });

  it("reads the slug only from /stats/games/<slug>", () => {
    expect(statsGameSlugFromPath("/stats/games/animal-hospital")).toBe("animal-hospital");
    expect(statsGameSlugFromPath("/stats/games")).toBeNull();
    expect(statsGameSlugFromPath("/stats/games/a/b")).toBeNull();
    expect(statsGameSlugFromPath("/stats/games/%E0%A4%A")).toBeNull();
  });
});

describe("stats redirect resolver", () => {
  afterEach(() => vi.useRealTimers());
  const row = (universe_id: number, slug: string): StatsGameSlugRow => ({ universe_id, slug, name: null });

  it("redirects old and renamed slugs, keeps canonical and unknown ones, and caches each answer", async () => {
    const rows: Record<string, StatsGameSlugRow> = {
      "animal-hospital": row(10148749921, "animal-hospital"),
      "animal-hospital-10148749921": row(10148749921, "animal-hospital"),
      "old-name-42": row(42, "new-name")
    };
    const load = vi.fn(async (slug: string) => rows[slug] ?? null);
    const resolver = createStatsGameRedirectResolver(load);
    expect(await resolver.resolve("animal-hospital")).toBe("animal-hospital-10148749921");
    expect(await resolver.resolve("animal-hospital-10148749921")).toBeNull();
    expect(await resolver.resolve("old-name-42")).toBe("new-name-42");
    expect(await resolver.resolve("missing-game")).toBeNull();
    expect(await resolver.resolve("animal-hospital")).toBe("animal-hospital-10148749921");
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("shares one lookup between concurrent requests and refreshes after the TTL", async () => {
    let now = 0;
    const load = vi.fn(async () => row(7, "game"));
    const resolver = createStatsGameRedirectResolver(load, { now: () => now, ttl: 1_000 });
    expect(await Promise.all([resolver.resolve("game"), resolver.resolve("game")])).toEqual(["game-7", "game-7"]);
    expect(load).toHaveBeenCalledTimes(1);
    now = 1_001;
    await resolver.resolve("game");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("answers an expired slug from the old answer while one background lookup refreshes it", async () => {
    let now = 0;
    const rows = [row(7, "old"), row(7, "new")];
    const load = vi.fn(async () => rows.shift() ?? null);
    const background: Array<Promise<unknown>> = [];
    const resolver = createStatsGameRedirectResolver(load, { now: () => now, ttl: 1_000 });
    expect(await resolver.resolve("game")).toBe("old-7");
    now = 1_001;
    expect(await resolver.resolve("game", (work) => { background.push(work); })).toBe("old-7");
    expect(background).toHaveLength(1);
    await Promise.all(background);
    expect(await resolver.resolve("game")).toBe("new-7");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("falls through on a slow lookup, then answers from the finished lookup", async () => {
    vi.useFakeTimers();
    let finish!: (value: StatsGameSlugRow) => void;
    const load = vi.fn(() => new Promise<StatsGameSlugRow>((resolve) => { finish = resolve; }));
    const resolver = createStatsGameRedirectResolver(load, { timeout: 100 });
    const first = resolver.resolve("game");
    await vi.advanceTimersByTimeAsync(100);
    expect(await first).toBeNull();
    const second = resolver.resolve("game");
    finish(row(7, "game"));
    expect(await second).toBe("game-7");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not cache failures", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const load = vi.fn()
      .mockImplementationOnce(() => { throw new Error("connection reset"); })
      .mockResolvedValueOnce(row(7, "game"));
    const resolver = createStatsGameRedirectResolver(load);
    expect(await resolver.resolve("game")).toBeNull();
    expect(await resolver.resolve("game")).toBe("game-7");
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });

  it("keeps at most maxEntries answers", async () => {
    const load = vi.fn(async (slug: string) => row(Number(slug.slice(1)), "g"));
    const resolver = createStatsGameRedirectResolver(load, { maxEntries: 2 });
    for (const slug of ["g1", "g2", "g3", "g1"]) await resolver.resolve(slug);
    expect(load).toHaveBeenCalledTimes(4);
  });
});

describe("proxy redirects for ISR pages", () => {
  state.rows = {
    stats_game_current_index: [
      { universe_id: 10148749921, slug: "animal-hospital", name: "Animal Hospital" },
      { universe_id: 9792947201, slug: "slime-rng", name: "Slime RNG" },
      { universe_id: 123, slug: "new-name", name: "New Name" }
    ]
  };

  it("sends one permanent redirect with exactly one Location for an old stats slug", async () => {
    const response = await proxy(request("/stats/games/animal-hospital"));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe("http://localhost:3000/stats/games/animal-hospital-10148749921");
    expect([...response.headers].filter(([name]) => name === "location")).toHaveLength(1);
  });

  it("keeps the query string and redirects renamed games by universe ID", async () => {
    const old = await proxy(request("/stats/games/slime-rng?range=7d"));
    expect(old.headers.get("location")).toBe("http://localhost:3000/stats/games/slime-rng-9792947201?range=7d");
    const renamed = await proxy(request("/stats/games/old-name-123"));
    expect(renamed.status).toBe(308);
    expect(renamed.headers.get("location")).toBe("http://localhost:3000/stats/games/new-name-123");
  });

  it("passes canonical and unknown slugs to the cached page, asking the database once per slug", async () => {
    for (const path of ["/stats/games/slime-rng-9792947201", "/stats/games/not-a-game"]) {
      state.queries = [];
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await proxy(request(path));
        expect(response.headers.get("location")).toBeNull();
        expect(response.status).toBe(200);
      }
      expect(state.queries.length).toBeGreaterThan(0);
      const first = state.queries.length;
      await proxy(request(path));
      expect(state.queries).toHaveLength(first);
    }
  });

  it.each([
    ["/codes/page/1", "http://localhost:3000/codes"],
    ["/codes/page/1?sort=new", "http://localhost:3000/codes?sort=new"],
    ["/games/roblox/page/1", "http://localhost:3000/games/roblox"],
    ["/games/roblox/page/1?q=Fish+%26+friends&sort=name", "http://localhost:3000/games/roblox?q=Fish+%26+friends&sort=name"],
    ["/wiki/page/1", "http://localhost:3000/wiki"],
    ["/catalog/roblox-items-and-bundles/page/1", "http://localhost:3000/catalog/roblox-items-and-bundles"],
    ["/catalog/roblox-items-and-bundles/roblox-emotes/page/1?sort=newest", "http://localhost:3000/catalog/roblox-items-and-bundles/roblox-emotes?sort=newest"],
    ["/catalog/roblox-items-and-bundles/roblox-accessories/hair-accessories/page/1", "http://localhost:3000/catalog/roblox-items-and-bundles/roblox-accessories/hair-accessories"],
    ["/articles/slime-rng-beginner-guide/page/1", "http://localhost:3000/articles/slime-rng-beginner-guide"]
  ])("redirects page one %s permanently", async (path, location) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(location);
  });

  it("keeps filtered Roblox hub views out of search and leaves the hub itself indexable", async () => {
    for (const path of ["/games/roblox?q=fish", "/games/roblox/page/2?genre=RPG"]) {
      expect((await proxy(request(path))).headers.get("x-robots-tag")).toBe("noindex, follow");
    }
    for (const path of ["/games/roblox", "/games/roblox/page/2", "/games/roblox?utm_source=x"]) {
      expect((await proxy(request(path))).headers.get("x-robots-tag") ?? "").not.toBe("noindex, follow");
    }
  });

  it("marks only filtered Roblox hub requests for the private route", async () => {
    const mark = async (path: string, headers?: HeadersInit) => (await proxy(new NextRequest(`http://localhost:3000${path}`, { headers })))
      .headers.get("x-middleware-request-x-bloxodes-wiki-filter");
    for (const path of ["/games/roblox?q=fish", "/games/roblox?sort=name", "/games/roblox/page/2?genre=RPG"]) {
      expect(await mark(path), path).toBe("1");
    }
    const forged = { "x-bloxodes-wiki-filter": "1" };
    for (const path of ["/games/roblox", "/games/roblox?q=&genre=&sort=updated", "/games/roblox/page/0?q=fish", "/games/roblox/page/2/filtered?q=fish", "/wiki?q=fish"]) {
      expect(await mark(path, forged), path).toBeNull();
    }
  });

  it("never names the private route in the response", async () => {
    const response = await proxy(request("/games/roblox?q=fish"));
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(JSON.stringify([...response.headers])).not.toContain("/filtered");
  });

  const FILTERED_CATALOG_PATHS = [
    "/catalog/roblox-items-and-bundles?q=hat",
    "/catalog/roblox-items-and-bundles/roblox-accessories?sort=newest",
    "/catalog/roblox-items-and-bundles/roblox-accessories/hair-accessories/page/2?sale=free",
    "/catalog/roblox-items-and-bundles/page/3?creator=verified",
    "/catalog/roblox-dictionary?q=afk",
    "/catalog/roblox-dictionary?category=gameplay",
    "/catalog/roblox-dictionary?status=legacy",
    "/catalog/roblox-dictionary?letter=a",
    "/catalog/roblox-dictionary?letter=%23",
    "/catalog/roblox-music-ids/charts?range=monthly",
    "/catalog/roblox-music-ids/charts/page/2?range=YEARLY"
  ];
  const UNFILTERED_CATALOG_PATHS = [
    "/catalog/roblox-items-and-bundles",
    "/catalog/roblox-items-and-bundles?utm_source=x",
    "/catalog/roblox-items-and-bundles?q=+&sort=featured&sale=all&creator=all",
    "/catalog/roblox-items-and-bundles/roblox-accessories?sort=nonsense",
    "/catalog/roblox-dictionary",
    "/catalog/roblox-dictionary?q=&category=nonsense&status=&letter=ab",
    "/catalog/roblox-music-ids/charts",
    "/catalog/roblox-music-ids/charts?range=weekly",
    "/catalog/roblox-music-ids/charts?range=",
    "/catalog/roblox-music-ids/charts?range=daily",
    "/catalog/roblox-music-ids/charts/page/2?range=weekly"
  ];
  // The private routes themselves, and pages that have no filtered route.
  const NEVER_MARKED_PATHS = [
    "/catalog/roblox-items-and-bundles/filtered?q=hat",
    "/catalog/roblox-items-and-bundles/filtered/page/1",
    "/catalog/roblox-items-and-bundles/filtered/page/1?q=hat",
    "/catalog/roblox-items-and-bundles/filtered/roblox-accessories?q=hat",
    "/catalog/roblox-items-and-bundles/filtered/roblox-accessories/page/1?q=hat",
    "/catalog/roblox-items-and-bundles-old?q=hat",
    "/catalog/roblox-dictionary/filtered?q=afk",
    "/catalog/roblox-music-ids/charts/filtered?range=monthly",
    "/catalog/roblox-music-ids/charts/page/2/filtered?range=monthly",
    "/catalog/roblox-music-ids/charts/page/0?range=monthly",
    "/catalog/roblox-music-ids?range=monthly",
    "/codes?q=fish"
  ];
  const catalogMark = (response: Response) => response.headers.get("x-middleware-request-x-bloxodes-catalog-filter");

  it.each(FILTERED_CATALOG_PATHS)("marks filtered catalog request %s and keeps it out of search", async (path) => {
    const response = await proxy(request(path));
    expect(catalogMark(response)).toBe("1");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, follow");
    expect(JSON.stringify([...response.headers])).not.toContain("/filtered");
  });

  it.each([...UNFILTERED_CATALOG_PATHS, ...NEVER_MARKED_PATHS])("drops a forged catalog mark on %s", async (path) => {
    const response = await proxy(new NextRequest(`http://localhost:3000${path}`, { headers: { "x-bloxodes-catalog-filter": "1" } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(catalogMark(response)).toBeNull();
    expect(response.headers.get("x-middleware-override-headers")?.split(",") ?? []).not.toContain("x-bloxodes-catalog-filter");
    expect(response.headers.get("x-robots-tag") ?? "").not.toBe("noindex, follow");
  });

  it.each(["/wiki/page/2", "/catalog/roblox-items-and-bundles/page/2", "/codes/page/2", "/games/roblox/page/2", "/articles/slime-rng-beginner-guide/page/2", "/stats/games"])("leaves %s alone", async (path) => {
    const response = await proxy(request(path));
    expect(response.headers.get("location")).toBeNull();
  });
});
