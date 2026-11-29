import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({ failure: false, extra: 0, filters: [] as Record<string, unknown>[], ranges: [] as Array<[number, number]> }));
vi.mock("../published-moved-game-pages", () => ({
  MOVED_PAGE_KINDS: ["wiki"],
  loadPublishedMovedGamePages: async () => [{ id: "published-owner", canonical_path: "/wiki/published" }, { id: "missing", canonical_path: "/wiki/missing" }, { id: "expected-owner", canonical_path: "/wiki/wrong-owner" }]
}));
vi.mock("../supabase-admin", () => ({ supabaseAdmin: () => ({ from: () => {
  const filters: Record<string, unknown> = {};
  state.filters.push(filters);
  const query = {
    select: () => query, eq: (key: string, value: unknown) => { filters[key] = value; return query; },
    in: (key: string, value: unknown) => { filters[key] = value; return query; },
    order: () => query,
    range: (from: number, to: number) => { filters.range = [from, to]; state.ranges.push([from, to]); return query; },
    abortSignal: async () => {
      const [from] = filters.range as [number, number];
      // The first page is full when `extra` asks for more rows than one page.
      const fixture = [
        { path: "/wiki/published", page_id: "published-owner" },
        { path: "/wiki/draft", page_id: "draft-owner" },
        { path: "/wiki/wrong-owner", page_id: "different-owner" }
      ];
      const filler = Array.from({ length: state.extra }, (_, index) => ({ path: `/wiki/filler-${index}`, page_id: "filler" }));
      const all = [...filler, ...fixture];
      return { error: state.failure ? { message: "private detail" } : null, status: state.failure ? 414 : 200, data: all.slice(from, from + 500) };
    }
  };
  return query;
} }) }));
import { loadGameIndexPolicyRows } from "../site-route-snapshot";
it("requires both published-page evidence and matching live registry ownership", async () => {
  const rows = await loadGameIndexPolicyRows(new AbortController().signal);
  expect(rows.map(row => row.path)).toEqual(["/wiki/published"]);
  expect(state.filters[0]).toMatchObject({ source: "game", status: "live", page_type: "wiki" });
});
it("reads live routes page by page instead of putting paths in the URL", async () => {
  state.filters = []; state.ranges = []; state.extra = 600;
  try {
    const rows = await loadGameIndexPolicyRows(new AbortController().signal);
    expect(rows.map(row => row.path)).toEqual(["/wiki/published"]);
    expect(state.ranges).toEqual([[0, 499], [500, 999]]);
    expect(state.filters.every(filters => !("path" in filters))).toBe(true);
  } finally { state.extra = 0; }
});
it("policy lookup failure is isolated from redirect loading", async () => {
  state.failure = true;
  try {
    await expect(loadGameIndexPolicyRows(new AbortController().signal)).rejects.toThrow("Published game policy routes unavailable");
  } finally { state.failure = false; }
});
