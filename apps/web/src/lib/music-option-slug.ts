// Artist and genre slugs for /catalog/roblox-music-ids/{artists,genres}/<slug>.
//
// The stored option lists (public.roblox_music_artists_view and
// public.roblox_music_genres_view) build the same slug in SQL. Both sides must
// match exactly, or links point at pages that 404. The SQL lives in
// supabase/migrations/20261214120000_music_option_slugs_fold_accents.sql; change
// both together and keep music-option-slug.test.ts passing.
//
// Steps, in this order:
//   1. NFKD, then drop combining marks: "Dodô" -> "Dodo", "Thắng" -> "Thang",
//      "MÜZİK" -> "MUZIK", "Sir N™" -> "Sir NTM", "＆" -> "&".
//   2. Fold the Latin letters NFKD leaves whole: "ø" -> "o", "ı" -> "i", "ß" -> "ss".
//   3. Lowercase, "&" -> "and", every other run of non [a-z0-9] -> one "-".

const COMBINING_MARKS = /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g;

/** Single letters NFKD does not split. The SQL uses translate() with these two strings. */
export const MUSIC_SLUG_LETTER_FROM = "ıøØłŁđĐðÐħĦ";
export const MUSIC_SLUG_LETTER_TO = "ioOlLdDdDhH";

/** Letters that fold to two ASCII letters. The SQL uses one replace() per pair. */
export const MUSIC_SLUG_DIGRAPHS: ReadonlyArray<readonly [string, string]> = [
  ["ß", "ss"],
  ["ẞ", "SS"],
  ["æ", "ae"],
  ["Æ", "AE"],
  ["œ", "oe"],
  ["Œ", "OE"],
  ["þ", "th"],
  ["Þ", "TH"]
];

const LETTER_FOLDS = new Map(
  Array.from(MUSIC_SLUG_LETTER_FROM).map((letter, index) => [letter, MUSIC_SLUG_LETTER_TO[index]])
);

export function musicOptionSlug(value: string | null | undefined): string {
  if (!value) return "";
  let text = value.trim().normalize("NFKD").replace(COMBINING_MARKS, "");
  text = Array.from(text, (letter) => LETTER_FOLDS.get(letter) ?? letter).join("");
  for (const [from, to] of MUSIC_SLUG_DIGRAPHS) text = text.split(from).join(to);
  return text
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/ /g, "-");
}

export const MUSIC_IDS_BASE_PATH = "/catalog/roblox-music-ids";

/** Null when the name has no letters or digits left, so callers render plain text. */
export function musicArtistPath(artist: string | null | undefined): string | null {
  const slug = musicOptionSlug(artist);
  return slug ? `${MUSIC_IDS_BASE_PATH}/artists/${slug}` : null;
}

export function musicGenrePath(genre: string | null | undefined): string | null {
  const slug = musicOptionSlug(genre);
  return slug ? `${MUSIC_IDS_BASE_PATH}/genres/${slug}` : null;
}

/**
 * Song rows can say whether their artist has a page. Game music lists include
 * artists that never reach the stored artist list, so those rows carry false.
 * Undefined means the row came from the main catalog, whose artists all have pages.
 */
export type MusicArtistPageFlag = { artist_has_page?: boolean };

export function musicSongArtistPath(song: { artist: string | null } & MusicArtistPageFlag): string | null {
  return song.artist_has_page === false ? null : musicArtistPath(song.artist);
}

/** Marks each row with whether its artist slug is in `existingSlugs`. */
export function withMusicArtistPages<T extends { artist: string | null }>(
  rows: T[],
  existingSlugs: ReadonlySet<string>
): Array<T & { artist_has_page: boolean }> {
  return rows.map((row) => {
    const slug = musicOptionSlug(row.artist);
    return { ...row, artist_has_page: Boolean(slug) && existingSlugs.has(slug) };
  });
}
