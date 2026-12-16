import type { ComponentProps } from "react";
import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { selectWikiIndexPages, wikiIndexOptions, WIKI_PAGE_SIZE, type WikiSearchParams } from "@/lib/wiki-index-options";
import type { WikiListEntry } from "@/lib/wiki";

vi.mock("server-only", () => ({}));
vi.mock("next/link", () => ({
  default: ({ children, prefetch: _prefetch, ...props }: ComponentProps<"a"> & { prefetch?: boolean }) => <a data-client-link {...props}>{children}</a>
}));
vi.mock("@/lib/wiki-index", () => ({
  WIKI_DIRECTORY_PAGE_SIZE: 21, loadAllWikiIndexPageData: vi.fn(), loadWikiIndexPageData: vi.fn(), loadWikiOverview: vi.fn()
}));
vi.mock("@/lib/wiki-collections", () => ({ buildWikiCollectionPath: () => "" }));
vi.mock("@/components/WikiCard", () => ({ WikiCard: ({ page }: { page: WikiListEntry }) => <article>{page.title}</article> }));
vi.mock("../stats/components/StatsChartPanel", () => ({ StatsChartPanel: () => null }));
import { renderWikiIndexPage } from "../wiki/index-page-data";

const entries = Array.from({ length: 45 }, (_, index) => ({
  id: String(index).padStart(5, "0"), slug: `game-${index}`, title: `${index < 25 ? "Forge" : "Fisch"} ${index} Wiki`, universe_genre_l1: "RPG"
}) as WikiListEntry);

// Only views without the overview, which streams its own data.
function directory(params: WikiSearchParams, currentPage = 1) {
  const options = wikiIndexOptions(params);
  const matching = selectWikiIndexPages(entries, options);
  const html = renderToStaticMarkup(renderWikiIndexPage({
    pages: matching.slice((currentPage - 1) * WIKI_PAGE_SIZE, currentPage * WIKI_PAGE_SIZE), total: matching.length, allPages: entries,
    totalPages: Math.max(1, Math.ceil(matching.length / WIKI_PAGE_SIZE)), currentPage, options, genres: ["RPG"]
  }));
  return load(html);
}

describe("Roblox hub directory HTML", () => {
  it("renders filtered results, their count and the current filters on the server", () => {
    const $ = directory({ q: "fisch", genre: "RPG", sort: "name" });
    expect($("#article-body")).toHaveLength(1);
    expect($("#article-body > [data-journey-item]")).toHaveLength(WIKI_PAGE_SIZE);
    expect($("#article-body").text()).toContain("20 matching games");
    expect($("[name=q]").attr("value")).toBe("fisch");
    expect($("[name=genre] option[selected]").attr("value")).toBe("RPG");
    expect($("[name=sort] option[selected]").attr("value")).toBe("name");
  });

  it("filters with a plain GET form and clears with a document link", () => {
    const $ = directory({ q: "forge" });
    expect($("form[role=search]").attr()).toMatchObject({ action: "/games/roblox#game-wikis", method: "get" });
    const clear = $("#article-body a").filter((_, link) => $(link).text() === "Clear search and filters");
    expect(clear.attr("href")).toBe("/games/roblox#game-wikis");
    expect(clear.attr("data-client-link")).toBeUndefined();
  });

  it("keeps the filters in page links and never shows the private route", () => {
    const $ = directory({ q: "forge" });
    const pages = $("nav[aria-label=Pagination] a").map((_, link) => $(link).attr("href")).get();
    expect(pages).toContain("/games/roblox/page/2?q=forge#game-wikis");
    expect($("nav[aria-label=Pagination] a[data-client-link]")).toHaveLength(0);
    expect($.html()).not.toContain("/filtered");
  });

  it.each([
    ["no matches", { q: "missing" }, 1, 0], ["one match", { q: "forge 3" }, 1, 1], ["an unfiltered last page", {}, 3, 5]
  ])("leaves no empty or hidden card slots for %s", (_name, params, page, cards) => {
    const $ = directory(params, page);
    expect($("#article-body > [data-journey-item]")).toHaveLength(cards);
    expect($("#article-body > [hidden]")).toHaveLength(0);
    expect($("#article-body").text().includes("No game wikis match these filters")).toBe(cards === 0);
  });
});
