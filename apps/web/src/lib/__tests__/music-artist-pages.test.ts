import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  calls: [] as Array<{ table: string; select?: string; filters: Array<[string, string, unknown]> }>,
  result: { data: [] as Array<{ slug: string }> | null, error: null as unknown }
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: () => ({
    from(table: string) {
      const call = { table, select: undefined as string | undefined, filters: [] as Array<[string, string, unknown]> };
      state.calls.push(call);
      const query = {
        select: (columns: string) => { call.select = columns; return query; },
        in: (column: string, values: unknown) => { call.filters.push(["in", column, values]); return query; },
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(state.result).then(resolve, reject)
      };
      return query;
    }
  })
}));

import { markMusicArtistPages } from "../music-artist-pages";

const songs = [
  { asset_id: 1, artist: "Dodô Diplomata" },
  { asset_id: 2, artist: "Community Source" },
  { asset_id: 3, artist: "Dodo Diplomata" },
  { asset_id: 4, artist: "日本語" }
];

beforeEach(() => {
  state.calls = [];
  state.result = { data: [], error: null };
});

it("checks every distinct artist slug against the stored artist list in one query", async () => {
  state.result = { data: [{ slug: "dodo-diplomata" }], error: null };
  const marked = await markMusicArtistPages(songs);
  expect(state.calls).toEqual([
    { table: "roblox_music_artists_view", select: "slug", filters: [["in", "slug", ["dodo-diplomata", "community-source"]]] }
  ]);
  expect(marked.map((song) => song.artist_has_page)).toEqual([true, false, true, false]);
});

it("skips the query when no artist can have a page", async () => {
  const marked = await markMusicArtistPages([{ asset_id: 4, artist: "日本語" }]);
  expect(state.calls).toEqual([]);
  expect(marked[0].artist_has_page).toBe(false);
});

it("shows plain names instead of possibly dead links when the check fails", async () => {
  state.result = { data: null, error: new Error("timeout") };
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const marked = await markMusicArtistPages(songs);
  expect(marked.every((song) => song.artist_has_page === false)).toBe(true);
  expect(error).toHaveBeenCalledTimes(1);
  error.mockRestore();
});
