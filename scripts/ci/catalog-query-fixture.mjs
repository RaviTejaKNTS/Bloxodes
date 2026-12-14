import { copyColumns, tableContract } from "./data-schema.mjs";
import { queryRows } from "./data-query.mjs";
// CI-only PostgREST fixture shared by unit tests and the built-route harness.
// It evaluates filters, ordering and ranges, rather than returning canned pages.
export function catalogRows(kind, count, start = 1000) {
  const table = kind === "mesh" ? "roblox_mesh_ids" : kind === "decal" ? "roblox_decal_ids" : "roblox_music_ids_ranked_view";
  return Array.from({ length: count }, (_, index) => copyColumns(table, {
    creator_id: 1, creator_type: "User", creator_verified: true, verified_at: "2026-01-01T00:00:00Z",
    is_public_domain: true, is_for_sale: true, price_in_robux: 0, sales: 10, purchasable: true, upvote_percent: 95, thumbnail_checked_at: "2026-01-01T00:00:00Z", source: "fixture", first_seen_at: "2026-01-01T00:00:00Z", primary_category: "faces", curated_tier: "A", curated_reason: "Clear image", album_art_asset_id: null,
    asset_id: start + index, texture_id: start + 10000 + index,
    mesh_id: start + 20000 + index, title: `Fixture song ${start + index}`,
    name: `Fixture crosshair ${start + index}`, artist: "Fixture artist", artist_slug: "fixture-artist", album: "Fixture album",
    genre: "Fixture genre", genre_slug: "fixture-genre", description: "Fixture image", creator_name: "Fixture creator",
    duration_seconds: kind === "short" ? 10 : 60, duration_bucket: 1,
    popularity_score: 10, vote_count: 10, last_seen_at: "2026-01-01T00:00:00Z",
    rank: 1, game_sort_order: 1, source_rank: 1, curated_rank: 1, curated_score: 10,
    categories: ["faces", "anime", "posters"], status: "active", thumbnail_state: "Completed",
    thumbnail_url: "https://media.bloxodes.com/fixture.png",
    creator_store_url: `https://create.roblox.com/store/asset/${start + index}`,
    roblox_created_at: "2026-01-01T00:00:00Z", roblox_updated_at: "2026-01-01T00:00:00Z"
  }));
}

export function defaultCatalogTables() {
  // Browser searches select multiple pages but exclude other eligible rows.
  // Alphabetic order reverses the default ID tie-breaker within that subset.
  const browserRows = (kind, count, start, subsetCount) => catalogRows(kind, count, start).map((row, index) => {
    const label = `Fixture ${index < subsetCount ? "Subset" : "Other"} ${String(count - index).padStart(3, "0")}`;
    return { ...row, [kind === "music" || kind === "short" ? "title" : "name"]: `${label} ${kind === "music" || kind === "short" ? "song" : "crosshair"} ${row.asset_id}` };
  });
  const music = browserRows("music", 49, 1000, 32).map((row, index) => ({ ...row, source: ["creator_store_top_week", "creator_store_top_month", "creator_store_top_year"][index % 3] }));
  const decals = browserRows("decal", 49, 3000, 32);
  return {
    roblox_music_ids_ranked_view: [...music, ...browserRows("short", 49, 2000, 0)],
    roblox_music_ids_game_view: music.map(row => ({ ...copyColumns("roblox_music_ids_game_view", row), game_slug: "jujutsu-shenanigans", game_sort_order: 1 })),
    roblox_decal_ids: [...decals, { ...decals[0], name: "Fixture Other crosshair 3999", asset_id: 3999, texture_id: null },
      { ...decals[0], asset_id: 4000, status: "inactive" },
      { ...decals[0], asset_id: 4001, thumbnail_state: "Pending" },
      { ...decals[0], asset_id: 4002, thumbnail_url: "https://example.com/UnknownImage/1.png" }],
    roblox_decal_ids_game_view: decals.map(row => ({ ...copyColumns("roblox_decal_ids_game_view", row), game_slug: "bloxstrike" })),
    roblox_mesh_ids: [...browserRows("mesh", 81, 5000, 60),
      { ...catalogRows("mesh", 1, 5999)[0], thumbnail_state: "Pending" }]
  };
}

// Preserve the catalog harness's counted out-of-range contract.
export function queryCatalog(tableRows, params, table) {
  const contract = tableContract(table);
  return queryRows(tableRows, params, { count: true, contract });
}
