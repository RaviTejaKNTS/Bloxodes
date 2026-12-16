import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/mobile/stats/games/[universeId]/route";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rows: {} as Record<string, { data: unknown; error: unknown }> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => ({ from: mocks.from }) }));

const recent = "2026-12-16T11:00:00Z";
const universe = {
  universe_id: 42, root_place_id: 99, name: "Trail Game", display_name: "Trail Game", slug: "trail-game", description: "Follow the trail.",
  creator_id: 7, creator_name: "Trail Studio", creator_type: "Group", genre: "Adventure", genre_l1: "Adventure", genre_l2: "Exploration", age_rating: null,
  icon_url: "https://example.com/icon.png", thumbnail_urls: [], playing: 1200, visits: 500000, favorites: 3000, likes: 950, dislikes: 50,
  created_at_api: recent, updated_at_api: recent, last_stats_refreshed_at: recent, last_playing_refreshed_at: recent,
  desktop_enabled: true, mobile_enabled: true, tablet_enabled: true, console_enabled: false, vr_enabled: false
};
const indexed = {
  ...universe, rating_percent: 95, stats_tier: "HOT", baseline_playing_24h: 1000, baseline_playing_7d: 800,
  growth_24h: 200, growth_24h_percent: 20, growth_7d: 400, growth_7d_percent: 50, peak_24h: 1500, peak_7d: 1800,
  global_playing_rank: 12, indexed_at: recent
};

const load = async (universeId = "42") => {
  const response = await GET(new Request(`https://bloxodes.com/api/mobile/stats/games/${universeId}`), { params: Promise.resolve({ universeId }) });
  return { status: response.status, headers: response.headers, body: await response.json() };
};
const reads = () => mocks.from.mock.calls.map(([table]) => table as string);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T12:00:00Z"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  mocks.rows = { stats_game_current_index: { data: indexed, error: null } };
  mocks.from.mockReset().mockImplementation((table: string) => {
    const query: object = new Proxy({}, {
      get: (_target, key) => key === "then"
        ? (resolve: (value: unknown) => unknown) => Promise.resolve(mocks.rows[table] ?? { data: null, error: null }).then(resolve)
        : () => query
    });
    return query;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("serves an indexed game, its growth and its rank from one read", async () => {
  const { status, headers, body } = await load();
  expect(status).toBe(200);
  expect(headers.get("cache-control")).toBe("public, max-age=60, s-maxage=300");
  expect(reads()).toEqual(["stats_game_current_index"]);
  expect(Object.keys(body)).toEqual(["game"]);
  expect(body.game).toMatchObject({
    universeId: 42, slug: "trail-game-42", rootPlaceId: 99, name: "Trail Game", creatorName: "Trail Studio",
    genre: "Adventure", subgenre: "Exploration", playing: 1200, visits: 500000, favorites: 3000, ratingPercent: 95,
    statsTier: "HOT", lastPlayingRefreshedAt: recent, rank: 12, growth24h: 200, growth7dPercent: 50, peak24h: 1500, peak7d: 1800
  });
});

it("hides the players and rank of an indexed game once its count is a day old", async () => {
  mocks.rows.stats_game_current_index = { data: { ...indexed, last_playing_refreshed_at: "2026-12-15T11:00:00Z" }, error: null };
  expect((await load()).body.game).toMatchObject({ playing: null, rank: null, visits: 500000 });
  expect(reads()).toEqual(["stats_game_current_index"]);
});

it("uses the base table and the latest rank snapshot for a game outside the index", async () => {
  mocks.rows = {
    roblox_universes: { data: universe, error: null },
    roblox_universe_stats_hourly: { data: [], error: null },
    roblox_universe_rank_snapshots_hourly: { data: { rank_value: 345 }, error: null }
  };
  const { status, body } = await load();
  expect(status).toBe(200);
  expect(body.game).toMatchObject({ universeId: 42, playing: 1200, rank: 345 });
});

it("returns a null game when it is unknown and an error when the base read fails", async () => {
  mocks.rows = {};
  expect(await load()).toMatchObject({ status: 200, body: { game: null } });

  mocks.rows = { roblox_universes: { data: null, error: new Error("database timeout") } };
  expect(await load()).toMatchObject({ status: 500, body: { error: "Failed to load stats game" } });
  expect(await load("abc")).toMatchObject({ status: 400, body: { error: "Invalid universe ID" } });
});
