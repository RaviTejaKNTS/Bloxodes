import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => ({ from: mocks.from, rpc: mocks.rpc }) }));

import { getStatsItemDetail } from "@/lib/stats";

type Result = { data: unknown; error: unknown };

const HISTORY = {
  roblox_catalog_item_stats_hourly: { hour_start: "2026-12-14T10:00:00Z", price_robux: 50, favorite_count: 10 },
  roblox_catalog_item_stats_daily: { stat_date: "2026-12-14", price_close: 50, favorites_close: 10 },
  roblox_catalog_item_resale_points: { point_date: "2026-12-14", resale_price_robux: 70, resale_volume: 2 }
} as const;
const tables = Object.keys(HISTORY) as Array<keyof typeof HISTORY>;
const timeout = { code: "57014", message: "canceling statement due to statement timeout" };

let overrides: Record<string, Result>;

function query(result: (single: boolean) => Result) {
  let single = false;
  const builder: object = new Proxy({}, {
    get: (_target, key) => key === "then"
      ? (resolve: (value: Result) => unknown) => Promise.resolve(result(single)).then(resolve)
      : () => {
        if (key === "maybeSingle") single = true;
        return builder;
      }
  });
  return builder;
}

beforeEach(() => {
  overrides = {};
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  mocks.from.mockReset();
  mocks.from.mockImplementation((table: string) => query((single) => {
    if (overrides[table]) return overrides[table];
    if (table in HISTORY) return { data: [HISTORY[table as keyof typeof HISTORY]], error: null };
    if (table === "stats_item_current_index" && single) {
      return { data: { asset_id: 123, item_type: "Asset", name: "Hat", category: "Accessories", indexed_at: new Date().toISOString() }, error: null };
    }
    return { data: single ? null : [], error: null };
  }));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const historyLengths = async () => {
  const detail = await getStatsItemDetail(123);
  return [detail?.hourlyPoints.length, detail?.dailyPoints.length, detail?.resalePoints.length];
};

describe("stats item history", () => {
  it("reads each history table once, with no availability check first", async () => {
    expect(await historyLengths()).toEqual([1, 1, 1]);
    const reads = mocks.from.mock.calls.map(([table]) => table).filter((table) => table in HISTORY);
    expect(reads.sort()).toEqual([...tables].sort());
  });

  it.each(tables)("throws when %s can't be read, then shows history again", async (table) => {
    overrides = { [table]: { data: null, error: timeout } };
    await expect(getStatsItemDetail(123)).rejects.toEqual(timeout);
    overrides = {};
    expect(await historyLengths()).toEqual([1, 1, 1]);
  });

  it.each(["42P01", "PGRST205"])("has no history when a table doesn't exist (%s)", async (code) => {
    overrides = { roblox_catalog_item_resale_points: { data: null, error: { code, message: "missing table" } } };
    expect(await historyLengths()).toEqual([1, 1, 0]);
  });

  it("has no history when the reads return no rows", async () => {
    overrides = Object.fromEntries(tables.map((table) => [table, { data: [], error: null }]));
    expect(await historyLengths()).toEqual([0, 0, 0]);
  });
});
