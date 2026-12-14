import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MUSIC_SLUG_DIGRAPHS,
  MUSIC_SLUG_LETTER_FROM,
  MUSIC_SLUG_LETTER_TO,
  musicArtistPath,
  musicGenrePath,
  musicOptionSlug,
  musicSongArtistPath,
  withMusicArtistPages
} from "../music-option-slug";

const migration = readFileSync(
  new URL("../../../../../supabase/migrations/20261214120000_music_option_slugs_fold_accents.sql", import.meta.url),
  "utf8"
);

// The SQL slug function, read from the migration and run step by step in the
// same order Postgres runs it. If the migration and the TypeScript helper ever
// drift apart, these tests fail.
function sqlFunctionBody() {
  const start = migration.indexOf("create or replace function private.roblox_music_option_slug(value text)");
  const body = migration.slice(start, migration.indexOf("$$;", start));
  expect(start).toBeGreaterThanOrEqual(0);
  return body;
}

function sqlSlug(value: string): string {
  const body = sqlFunctionBody();
  const marks = /'(\[\\u0300[^']*\])'/.exec(body)?.[1];
  const letters = /'g'\s*\),\s*'([^']*)',\s*'([^']*)'\s*\)/.exec(body);
  const digraphs = Array.from(body.matchAll(/'([^'a-zA-Z&\s])',\s*'([a-zA-Z]{2})'\)/g), (match) => [match[1], match[2]] as const);
  if (!marks || !letters) throw new Error("Could not read the slug steps from the migration");
  const [, from, to] = letters;
  // normalize(trim(value), NFKD), then regexp_replace(<marks>, '', 'g')
  let text = value.replace(/^ +| +$/g, "").normalize("NFKD").replace(new RegExp(marks, "g"), "");
  // translate(text, from, to): character by character
  text = Array.from(text, (letter) => {
    const index = Array.from(from).indexOf(letter);
    return index >= 0 ? Array.from(to)[index] : letter;
  }).join("");
  // replace(...) for each two-letter fold, in the migration's order
  for (const [letter, folded] of digraphs) text = text.split(letter).join(folded);
  // lower, '&' -> 'and', '[^a-z0-9]+' -> ' ', trim, ' ' -> '-'
  return text
    .toLowerCase()
    .split("&").join("and")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^ +| +$/g, "")
    .split(" ").join("-");
}

const ARTISTS: Array<[string, string]> = [
  ["Dodô Diplomata", "dodo-diplomata"],
  ["François Rousselot", "francois-rousselot"],
  ["Huy Thuận", "huy-thuan"],
  ["Barış MÜZİK", "baris-muzik"],
  ["Cappuccino Music Café", "cappuccino-music-cafe"],
  ["DJ Mário Gama", "dj-mario-gama"],
  ["Gürhan Solakoğlu", "gurhan-solakoglu"],
  ["Tạ Quang Thắng", "ta-quang-thang"],
  ["Talha Çelik", "talha-celik"],
  ["Téber", "teber"],
  ["Bossa Nova Maré", "bossa-nova-mare"],
  ["2mørVs", "2morvs"],
  ["Mdo＆AI", "mdoandai"],
  ["Sir N™", "sir-ntm"],
  ["Đen Vâu", "den-vau"],
  ["Łona & Straße", "lona-and-strasse"],
  ["Ænima Œuvre Þór", "aenima-oeuvre-thor"],
  ["R&B", "randb"],
  ["Hip Hop / Rap", "hip-hop-rap"],
  ["  Lo-Fi  ", "lo-fi"],
  ["Community Source", "community-source"],
  ["日本語", ""],
  ["🎵", ""]
];

describe("music artist and genre slugs", () => {
  it.each(ARTISTS)("slugs %j as %j", (name, slug) => {
    expect(musicOptionSlug(name)).toBe(slug);
  });

  it.each(ARTISTS)("matches the SQL view slug for %j", (name) => {
    expect(sqlSlug(name)).toBe(musicOptionSlug(name));
  });

  it("uses the same letter folds in SQL and TypeScript", () => {
    const body = sqlFunctionBody();
    expect(body).toContain(`'${MUSIC_SLUG_LETTER_FROM}',`);
    expect(body).toContain(`'${MUSIC_SLUG_LETTER_TO}'`);
    expect(Array.from(MUSIC_SLUG_LETTER_FROM)).toHaveLength(Array.from(MUSIC_SLUG_LETTER_TO).length);
    const digraphs = Array.from(body.matchAll(/'([^'a-zA-Z&\s])',\s*'([a-zA-Z]{2})'\)/g), (match) => [match[1], match[2]]);
    expect(digraphs).toEqual(MUSIC_SLUG_DIGRAPHS.map(([from, to]) => [from, to]));
    expect(body).toContain("normalize(trim(value), NFKD)");
  });

  it("merges equivalent spellings onto the same slug and exposes slug columns on the ranked view", () => {
    expect(musicOptionSlug("Straße")).toBe("strasse");
    expect(musicOptionSlug("Strasse")).toBe("strasse");
    expect(sqlSlug("Straße")).toBe(sqlSlug("Strasse"));
    expect(musicOptionSlug("Café")).toBe("cafe");
    expect(musicOptionSlug("Cafe")).toBe("cafe");
    expect(migration).toContain("private.roblox_music_option_slug(rm.artist) as artist_slug");
    expect(migration).toContain("private.roblox_music_option_slug(rm.genre) as genre_slug");
  });

  it("builds both stored lists with the shared SQL slug", () => {
    expect(migration).toContain("private.roblox_music_option_slug(genre) as slug");
    expect(migration).toContain("private.roblox_music_option_slug(artist) as slug");
    for (const name of [
      "roblox_music_genres_view_slug_key",
      "roblox_music_genres_view_label_idx",
      "roblox_music_artists_view_slug_key",
      "roblox_music_artists_view_label_idx"
    ]) {
      expect(migration).toContain(`index ${name} on`);
    }
    expect(migration).toContain("refresh materialized view concurrently public.roblox_music_artists_view");
  });

  it("keeps the slugs of plain ASCII names", () => {
    // The old SQL: lower, '&' -> 'and', '[^a-z0-9]+' -> ' ', trim, spaces -> '-'.
    const oldSlug = (value: string) =>
      value.trim().toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, "-");
    for (const name of ["Rock & Roll", "Lil Nas X", "K-Pop", "Drum & Bass (Remix)", "ABBA", "bun"]) {
      expect(musicOptionSlug(name)).toBe(oldSlug(name));
    }
  });

  it("returns no path when the name has no letters or digits", () => {
    expect(musicArtistPath("Dodô Diplomata")).toBe("/catalog/roblox-music-ids/artists/dodo-diplomata");
    expect(musicGenrePath("Música Popular")).toBe("/catalog/roblox-music-ids/genres/musica-popular");
    expect(musicArtistPath("日本語")).toBeNull();
    expect(musicGenrePath(null)).toBeNull();
  });
});

describe("game music artist links", () => {
  const rows = [
    { asset_id: 1, artist: "Dodô Diplomata" },
    { asset_id: 2, artist: "Community Source" },
    { asset_id: 3, artist: "日本語" }
  ];

  it("links only artists that have a stored artist page", () => {
    const marked = withMusicArtistPages(rows, new Set(["dodo-diplomata"]));
    expect(marked.map((row) => row.artist_has_page)).toEqual([true, false, false]);
    expect(marked.map(musicSongArtistPath)).toEqual(["/catalog/roblox-music-ids/artists/dodo-diplomata", null, null]);
  });

  it("links main-catalog rows that carry no flag", () => {
    expect(musicSongArtistPath({ artist: "Dodô Diplomata" })).toBe("/catalog/roblox-music-ids/artists/dodo-diplomata");
    expect(musicSongArtistPath({ artist: "Bun", artist_has_page: false })).toBeNull();
  });
});
