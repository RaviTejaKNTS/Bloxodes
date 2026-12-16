import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getFreeItemCategories, getFreeItemSubcategories } from "../db";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), requestCaches: [] as Array<Map<string, unknown>> }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => ({ rpc: mocks.rpc, from: mocks.from }) }));
// React shares cached reads within one server render. Clearing these maps starts a new render.
vi.mock("@/lib/request-cache", () => ({
  requestCache: (loader: (...args: unknown[]) => unknown) => {
    const results = new Map<string, unknown>();
    mocks.requestCaches.push(results);
    return (...args: unknown[]) => {
      const key = JSON.stringify(args);
      if (!results.has(key)) results.set(key, loader(...args));
      return results.get(key);
    };
  }
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T12:34:56Z"));
  vi.resetAllMocks();
  for (const results of mocks.requestCaches) results.clear();
  mocks.rpc.mockResolvedValue({
    data: [
      { category: "Accessories", subcategory: "Hat", item_count: 5 },
      { category: "Clothing", subcategory: "Shirts", item_count: 4 },
      { category: "Clothing", subcategory: "Pants", item_count: 3 },
      { category: "Body", subcategory: "Bundles", item_count: 2 },
      { category: "Accessories", subcategory: "Bundles", item_count: 1 }
    ],
    error: null
  });
});
afterEach(() => vi.useRealTimers());

it("builds both menus of one render from a single facet call", async () => {
  const [categories, all, accessories, missing] = await Promise.all([
    getFreeItemCategories(),
    getFreeItemSubcategories(),
    getFreeItemSubcategories("Accessories"),
    getFreeItemSubcategories("Missing")
  ]);

  expect(categories).toEqual([
    { category: "Clothing", count: 7 },
    { category: "Accessories", count: 6 },
    { category: "Body", count: 2 }
  ]);
  expect(all).toEqual([
    { subcategory: "Hat", count: 5 },
    { subcategory: "Shirts", count: 4 },
    { subcategory: "Pants", count: 3 },
    { subcategory: "Bundles", count: 3 }
  ]);
  expect(accessories).toEqual([{ subcategory: "Hat", count: 5 }, { subcategory: "Bundles", count: 1 }]);
  expect(missing).toEqual([]);
  // The cutoff is 72 hours before the current hour, the same one the list uses.
  expect(mocks.rpc.mock.calls).toEqual([["get_free_roblox_items_facets", { p_cutoff: "2026-12-13T12:00:00.000Z" }]]);
  expect(mocks.from).not.toHaveBeenCalled();
});

it("returns empty menus when nothing is eligible", async () => {
  mocks.rpc.mockResolvedValue({ data: [], error: null });
  await expect(getFreeItemCategories()).resolves.toEqual([]);
  await expect(getFreeItemSubcategories()).resolves.toEqual([]);
});

it("throws a failed facet read instead of showing empty menus", async () => {
  const error = { code: "57014", message: "canceling statement due to statement timeout" };
  mocks.rpc.mockResolvedValue({ data: null, error });
  await expect(getFreeItemCategories()).rejects.toBe(error);
  await expect(getFreeItemSubcategories("Clothing")).rejects.toBe(error);
});
