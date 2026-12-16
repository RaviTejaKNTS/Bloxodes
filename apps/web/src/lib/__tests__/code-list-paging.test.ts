import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; code_page_id: string; code: string; status: string; first_seen_at: string; last_seen_at: string };
const state = vi.hoisted(() => ({ rows: [] as Row[], ranges: [] as Array<[number, number]>, errorAt: null as number | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase", () => ({
  supabaseAdmin: () => ({
    from() {
      const filters: Array<(row: Row) => boolean> = [];
      const orders: Array<{ column: keyof Row; ascending: boolean }> = [];
      let range: [number, number] = [0, 999];
      const result = () => {
        state.ranges.push(range);
        if (state.errorAt === range[0]) return { data: null, error: { code: "57014" } };
        const sorted = state.rows.filter((row) => filters.every((filter) => filter(row))).sort((a, b) => {
          for (const { column, ascending } of orders) {
            const order = a[column].localeCompare(b[column]);
            if (order) return ascending ? order : -order;
          }
          return 0;
        });
        // Like PostgREST: never more than 1,000 rows, whatever the range asks for.
        return { data: sorted.slice(range[0], Math.min(range[1] + 1, range[0] + 1000)), error: null };
      };
      const query = {
        select: () => query,
        eq: (column: keyof Row, value: string) => { filters.push((row) => row[column] === value); return query; },
        in: (column: keyof Row, values: string[]) => { filters.push((row) => values.includes(row[column])); return query; },
        order: (column: keyof Row, options: { ascending: boolean }) => { orders.push({ column, ascending: options.ascending }); return query; },
        range: (from: number, to: number) => { range = [from, to]; return query; },
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(result()).then(resolve, reject)
      };
      return query;
    }
  })
}));

import { listActiveCodesForCodePageIds, listCodesForCodePage } from "../db";

/** Every code of a page shares one date, so only the ID decides the order. */
function codes(page: string, count: number, date: string, status = "active"): Row[] {
  return Array.from({ length: count }, (_, index) => {
    const id = `${page}-${status}-${String(index).padStart(5, "0")}`;
    return { id, code_page_id: page, code: id, status, first_seen_at: date, last_seen_at: date };
  });
}

beforeEach(() => {
  state.rows = [];
  state.ranges = [];
  state.errorAt = null;
});

describe("codes of one page", () => {
  it("reads every code past the first 1,000, in a fixed order", async () => {
    state.rows = [...codes("big", 1100, "2026-12-01"), ...codes("big", 250, "2026-11-01", "expired"), ...codes("other", 5, "2026-12-01")].reverse();
    const result = await listCodesForCodePage("big");
    expect(state.ranges).toEqual([[0, 999], [1000, 1999]]);
    expect(result).toHaveLength(1350);
    expect(new Set(result.map((code) => code.id)).size).toBe(1350);
    expect(result[0].id).toBe("big-active-00000");
    expect(result[1349].id).toBe("big-expired-00249");
  });

  it("fails instead of returning a short list when a later read fails", async () => {
    state.rows = codes("big", 1100, "2026-12-01");
    state.errorAt = 1000;
    await expect(listCodesForCodePage("big")).rejects.toMatchObject({ code: "57014" });
  });
});

describe("newest active codes of several pages", () => {
  it("uses one read when every page is in the first 1,000 codes", async () => {
    state.rows = [...codes("quiet", 1, "2026-12-02"), ...codes("busy", 1500, "2026-12-01")];
    const result = await listActiveCodesForCodePageIds(["busy", "quiet"]);
    expect(state.ranges).toEqual([[0, 999]]);
    expect(new Set(result.map((code) => code.code_page_id))).toEqual(new Set(["busy", "quiet"]));
  });

  it("keeps reading until a page behind 1,000 newer codes is found, then stops", async () => {
    state.rows = [
      ...codes("busy", 1200, "2026-12-10"),
      ...codes("quiet", 1, "2026-12-05"),
      ...codes("quiet", 2000, "2026-12-04").map((row) => ({ ...row, id: `old-${row.id}` })),
      ...codes("quiet", 1, "2026-12-11", "expired")
    ];
    const result = await listActiveCodesForCodePageIds(["busy", "quiet"]);
    expect(state.ranges).toEqual([[0, 999], [1000, 1999]]);
    expect(result.find((code) => code.code_page_id === "quiet")?.first_seen_at).toBe("2026-12-05");
  });

  it("stops at a short read when a page has no active codes", async () => {
    state.rows = codes("busy", 3, "2026-12-10");
    expect(await listActiveCodesForCodePageIds(["busy", "empty"])).toHaveLength(3);
    expect(state.ranges).toEqual([[0, 999]]);
    expect(await listActiveCodesForCodePageIds([])).toEqual([]);
    expect(state.ranges).toHaveLength(1);
  });
});
