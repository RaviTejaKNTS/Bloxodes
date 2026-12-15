// @vitest-environment jsdom
import type { ComponentProps } from "react";
import { act } from "react-dom/test-utils";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WikiListEntry } from "@/lib/wiki";

const state = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(state.search) }));
vi.mock("next/link", () => ({
  default: ({ children, prefetch: _prefetch, ...props }: ComponentProps<"a"> & { prefetch?: boolean }) => <a {...props}>{children}</a>
}));
vi.mock("@/components/WikiCard", () => ({ WikiCard: ({ page }: { page: WikiListEntry }) => <article>{page.title}</article> }));
import { WIKI_PAGE_SIZE } from "@/lib/wiki-index-options";
import { WikiIndexBrowser } from "./WikiIndexBrowser";

const entries = Array.from({ length: 45 }, (_, index) => ({
  id: String(index).padStart(5, "0"), slug: `game-${index}`, title: index < 25 ? `Forge ${index} Wiki` : `Fisch ${index} Wiki`
}) as WikiListEntry);

// Heading, filters, the card slots, the empty notice and the pagination.
const CHILD_COUNT = WIKI_PAGE_SIZE + 4;

function Directory({ page = 1, all = entries }: { page?: number; all?: WikiListEntry[] }) {
  const cards = all.slice((page - 1) * WIKI_PAGE_SIZE, page * WIKI_PAGE_SIZE);
  return <div id="article-body">
    <WikiIndexBrowser cards={cards.map(entry => <article key={entry.id}>{entry.title}</article>)} entries={all} genres={[]}
      basePath="/games/roblox" currentPage={page} totalPages={Math.max(1, Math.ceil(all.length / WIKI_PAGE_SIZE))} />
  </div>;
}

async function open(node = <Directory />) {
  const container = document.createElement("div");
  document.body.append(container);
  container.innerHTML = renderToString(node);
  const stream = container.querySelector("#article-body")!;
  const children = [...stream.children];
  const errors: unknown[] = [];
  let root!: ReturnType<typeof hydrateRoot>;
  await act(async () => { root = hydrateRoot(container, node, { onRecoverableError: error => errors.push(error) }); });
  return {
    stream, children, errors,
    cards: () => stream.querySelectorAll("[data-journey-item]:not([hidden])").length,
    hidden: (name: string) => stream.querySelector(`[data-wiki-${name}]`)!.hasAttribute("hidden"),
    filter: async (search: string) => { state.search = search; await act(async () => root.render(<Directory />)); },
    close: () => act(async () => root.unmount())
  };
}

beforeEach(() => {
  state.search = "";
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("wiki index ad boundaries", () => {
  it("hydrates the server HTML without errors or replaced children", async () => {
    const page = await open();
    try {
      expect(page.errors).toEqual([]);
      expect([...page.stream.children]).toEqual(page.children);
      expect(page.children).toHaveLength(CHILD_COUNT);
      expect([page.cards(), page.hidden("empty"), page.hidden("pagination")]).toEqual([WIKI_PAGE_SIZE, true, false]);
    } finally { await page.close(); }
  });

  it.each([
    ["a short last page", <Directory key="last" page={3} />, 5, true, false],
    ["a single page", <Directory key="single" all={entries.slice(0, 2)} />, 2, true, true],
    ["no wikis", <Directory key="none" all={[]} />, 0, false, true]
  ])("renders the same number of children for %s", async (_name, node, cards, emptyHidden, paginationHidden) => {
    const page = await open(node);
    try {
      expect(page.errors).toEqual([]);
      expect(page.children).toHaveLength(CHILD_COUNT);
      expect([page.cards(), page.hidden("empty"), page.hidden("pagination")]).toEqual([cards, emptyHidden, paginationHidden]);
    } finally { await page.close(); }
  });

  it("keeps every child and inserted ad in place through filter changes", async () => {
    const page = await open();
    try {
      const ad = document.createElement("div");
      page.children[4].after(ad);
      const withAd = [...page.stream.children];
      for (const [search, cards, emptyHidden, paginationHidden] of [
        ["q=forge", WIKI_PAGE_SIZE, true, false],
        ["q=forge+3", 1, true, true],
        ["q=missing", 0, false, true],
        ["sort=name", WIKI_PAGE_SIZE, true, false],
        ["", WIKI_PAGE_SIZE, true, false]
      ] as const) {
        await page.filter(search);
        expect([...page.stream.children]).toEqual(withAd);
        expect([page.cards(), page.hidden("empty"), page.hidden("pagination")]).toEqual([cards, emptyHidden, paginationHidden]);
        // The clear link lives inside the filter form, never beside it.
        const clear = [...page.stream.querySelectorAll("a")].filter(link => link.textContent === "Clear search and filters");
        expect(clear.map(link => link.closest("form") !== null)).toEqual(search ? [true] : []);
      }
      expect(page.stream.querySelector("article")?.textContent).toBe("Forge 0 Wiki");
    } finally { await page.close(); }
  });
});
