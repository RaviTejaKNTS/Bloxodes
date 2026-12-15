import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/games/OtherGamesSection", () => ({ OtherGamesSection: () => null }));
const request = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  permanentRedirect: (path: string) => { throw new Error(`REDIRECT:${path}`); }
}));
vi.mock("../codes/page-data", () => ({
  codesMetadata: {},
  loadCodesPageData: vi.fn(async () => ({ games: [], total: 45, totalPages: 3 })),
  renderCodesPage: vi.fn((props) => props)
}));
vi.mock("../wiki/index-page-data", () => ({
  WIKI_DIRECTORY_TITLE: "Game Wikis & Item Databases",
  WIKI_DIRECTORY_DESCRIPTION: "Browse game wikis.",
  loadAllWikiIndexPageData: vi.fn(async (currentPage: number) => ({ pages: [], total: 45, totalPages: 3, currentPage, latestUpdatedAt: null })),
  renderWikiDirectoryPage: vi.fn((props) => props),
  loadWikiIndexPageData: vi.fn(async (currentPage: number) => ({ pages: [], total: 45, totalPages: 3, currentPage })),
  renderWikiIndexPage: vi.fn((props) => props)
}));

import CodesPage, { generateMetadata as codesMetadata } from "../codes/page/[page]/page";
import WikiPage, { generateMetadata as wikiMetadata } from "../wiki/page/[page]/page";
import RobloxGamePage, { generateMetadata as robloxGameMetadata } from "../games/roblox/page/[page]/page";
import FilteredRobloxGamePage, { dynamic, generateMetadata as filteredMetadata } from "../games/roblox/page/[page]/filtered/page";
import { loadWikiIndexPageData } from "../wiki/index-page-data";

describe.each([
  { family: "codes", basePath: "/codes", render: CodesPage, metadata: codesMetadata, unwrap: (result: unknown) => (result as { props: { children: unknown[] } }).props.children[0] },
  { family: "wiki", basePath: "/wiki", render: WikiPage, metadata: wikiMetadata, unwrap: (result: unknown) => result },
  { family: "games/roblox", basePath: "/games/roblox", render: RobloxGamePage, metadata: robloxGameMetadata, unwrap: (result: unknown) => result }
])("$family index pagination", ({ basePath, render, metadata, unwrap }) => {
  const props = (page: string) => ({ params: Promise.resolve({ page }) });

  it.each(["0", "-1", "abc", "2.5", "02", "2e0", "9007199254740992", "4"])("rejects invalid or out-of-range page %s", async (page) => {
    await expect(render(props(page))).rejects.toThrow("NOT_FOUND");
  });

  it("redirects page one to the editorial landing page", async () => {
    await expect(render(props("1"))).rejects.toThrow(`REDIRECT:${basePath}`);
  });

  it("renders page two with its actual page number", async () => {
    const result = await render(props("2"));
    expect(unwrap(result)).toMatchObject({ currentPage: 2, totalPages: 3 });
  });

  it("uses a distinct canonical and social URL without forcing noindex", async () => {
    const result = await metadata(props("2"));
    expect(String(result.alternates?.canonical)).toMatch(new RegExp(`${basePath}/page/2$`));
    expect(result.openGraph?.url).toMatch(new RegExp(`${basePath}/page/2$`));
    expect(result.title).toContain("Page 2");
    expect(result.robots).toBeUndefined();
  });
});

describe("filtered Roblox hub route", () => {
  const props = (page: string) => ({ params: Promise.resolve({ page }), searchParams: Promise.resolve({ q: "fish" }) });
  beforeEach(() => { request.headers = new Headers({ "x-bloxodes-wiki-filter": "1" }); });

  it("is a 404 without the proxy's mark", async () => {
    request.headers = new Headers();
    await expect(FilteredRobloxGamePage(props("1"))).rejects.toThrow("NOT_FOUND");
    await expect(filteredMetadata(props("1"))).rejects.toThrow("NOT_FOUND");
  });

  it("renders every request on the server with the URL's filters", async () => {
    expect(dynamic).toBe("force-dynamic");
    expect(await FilteredRobloxGamePage(props("2"))).toMatchObject({ currentPage: 2 });
    expect(loadWikiIndexPageData).toHaveBeenLastCalledWith(2, { q: "fish" });
    await expect(FilteredRobloxGamePage(props("4"))).rejects.toThrow("NOT_FOUND");
  });

  it.each([["1", "/games/roblox"], ["2", "/games/roblox/page/2"]])("keeps page %s out of search under its public URL", async (page, path) => {
    const metadata = await filteredMetadata(props(page));
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(String(metadata.alternates?.canonical)).toMatch(new RegExp(`${path}$`));
    expect(JSON.stringify(metadata)).not.toContain("/filtered");
  });
});
