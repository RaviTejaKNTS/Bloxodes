import { statsUniverseSlug } from "@/lib/slug";

export type StatsReportGames = Record<string, { slug?: string | null } | undefined>;

const STORED_STATS_LINK = /^\/stats\/games\/([a-z0-9-]+)\/?([?#][^)]*)?$/i;

function rewriteInlineMarkdownLinks(
  text: string,
  rewrite: (label: string, destination: string, raw: string) => string
): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    if (text[i] === "[" && (i === 0 || text[i - 1] !== "!")) {
      let depth = 0;
      let labelEnd = -1;
      for (let j = i; j < text.length; j++) {
        if (text[j] === "\\") { j++; continue; }
        if (text[j] === "[") depth++;
        else if (text[j] === "]") {
          depth--;
          if (depth === 0) { labelEnd = j; break; }
        }
      }
      if (labelEnd > i && text[labelEnd + 1] === "(") {
        const destEnd = text.indexOf(")", labelEnd + 2);
        if (destEnd > labelEnd + 1 && !text.slice(labelEnd + 2, destEnd).includes("\n")) {
          const label = text.slice(i + 1, labelEnd);
          const destination = text.slice(labelEnd + 2, destEnd);
          const raw = text.slice(i, destEnd + 1);
          out += rewrite(label, destination, raw);
          i = destEnd + 1;
          continue;
        }
      }
    }
    out += text[i];
    i++;
  }
  return out;
}

/**
 * Makes every game link in report prose point at the canonical
 * /stats/games/<slug>-<id> URL. Reports stored before slugs carried the
 * universe ID link to /stats/games/<slug>, which 308s; this rewrites those when
 * the slug belongs to exactly one game in the report. Other links are kept.
 */
export function canonicalizeStatsReportMarkdown(text: string, games: StatsReportGames): string {
  const idsBySlug = new Map<string, string[]>();
  for (const [id, game] of Object.entries(games)) {
    if (!game?.slug) continue;
    const key = game.slug.toLowerCase();
    idsBySlug.set(key, [...(idsBySlug.get(key) ?? []), id]);
  }

  return rewriteInlineMarkdownLinks(text, (label, destination, raw) => {
    const gameMatch = /^game:(\d+)$/.exec(destination);
    if (gameMatch) {
      const id = gameMatch[1];
      const slug = games[id]?.slug;
      return slug ? `[${label}](/stats/games/${statsUniverseSlug(slug, id)})` : label;
    }

    const storedMatch = STORED_STATS_LINK.exec(destination);
    if (!storedMatch) return raw;
    const rawSlug = storedMatch[1].toLowerCase();
    const suffix = storedMatch[2] ?? "";
    const ids = idsBySlug.get(rawSlug);
    if (ids?.length !== 1) return raw;
    return `[${label}](/stats/games/${statsUniverseSlug(rawSlug, ids[0])}${suffix})`;
  });
}
