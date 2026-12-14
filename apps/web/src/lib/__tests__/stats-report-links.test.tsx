import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { canonicalizeStatsReportMarkdown } from "../stats-report-links";
import { TableChart, gameSlug } from "@/components/reports/stats-report/TableChart";
import type { Chart, ChartRow } from "@/components/reports/stats-report/shared";

describe("canonicalizeStatsReportMarkdown", () => {
  const games = { "101": { slug: "slime-rng" }, "202": { slug: "tower-run-202" }, "303": { slug: "dup" }, "404": { slug: "dup" } };

  it("resolves game: links to canonical slug-id URLs", () => {
    expect(canonicalizeStatsReportMarkdown("[Slime RNG](game:101) and [Tower](game:202)", games))
      .toBe("[Slime RNG](/stats/games/slime-rng-101) and [Tower](/stats/games/tower-run-202)");
  });

  it("renders an unknown game: link as plain text instead of crashing", () => {
    expect(canonicalizeStatsReportMarkdown("[Gone](game:999) left", games)).toBe("Gone left");
  });

  it("rewrites stored raw stats links that map to exactly one game", () => {
    expect(canonicalizeStatsReportMarkdown("See [Slime RNG](/stats/games/slime-rng).", games))
      .toBe("See [Slime RNG](/stats/games/slime-rng-101).");
  });

  it("handles trailing slashes, query/hash suffixes, and bracketed labels", () => {
    expect(canonicalizeStatsReportMarkdown("[[NEW] Slime RNG](/stats/games/slime-rng/?tab=1#history) and [Slime [Beta]](game:101)", games))
      .toBe("[[NEW] Slime RNG](/stats/games/slime-rng-101?tab=1#history) and [Slime [Beta]](/stats/games/slime-rng-101)");
  });

  it("leaves canonical, ambiguous and unknown stats links untouched", () => {
    const text = "[A](/stats/games/slime-rng-101) [B](/stats/games/tower-run-202) [C](/stats/games/dup) [D](/stats/games/unknown) [E](/codes/slime-rng)";
    expect(canonicalizeStatsReportMarkdown(text, games)).toBe(text);
  });
});

describe("TableChart game links", () => {
  const row = (fields: Partial<ChartRow>) => fields as ChartRow;

  it("adds the universe ID only when it is missing", () => {
    expect(gameSlug("slime-rng", 101)).toBe("slime-rng-101");
    expect(gameSlug("slime-rng-101", 101)).toBe("slime-rng-101");
    expect(gameSlug("slime-rng", undefined)).toBe("slime-rng");
  });

  it("links top games and genre leaders to canonical URLs", () => {
    const top: Chart = { id: "top100", kind: "table", month: "2026-10", comparison: false, data: [
      row({ id: 101, rank: 1, name: "Slime RNG", slug: "slime-rng", genre: "RPG", players: 1000, peak: 2000, visits: 5000, rating: 90 }),
      row({ id: 202, rank: 2, name: "Tower Run", slug: "tower-run-202", genre: "Obby", players: 500, peak: 900, visits: 3000, rating: null })
    ] };
    const topHtml = renderToStaticMarkup(<TableChart chart={top} />);
    expect(topHtml).toContain('href="/stats/games/slime-rng-101"');
    expect(topHtml).toContain('href="/stats/games/tower-run-202"');

    const genres: Chart = { id: "genre-table", kind: "table", month: "2026-10", comparison: false, data: [
      row({ genre: "RPG", players: 1000, share: 50, top100: 3, biggest: 101, biggestName: "Slime RNG", biggestSlug: "slime-rng" })
    ] };
    expect(renderToStaticMarkup(<TableChart chart={genres} />)).toContain('href="/stats/games/slime-rng-101"');
  });
});
