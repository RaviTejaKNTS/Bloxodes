import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { AVATAR_CATALOG_FILTER_VALUES, DICTIONARY_CATEGORY_KEYS } from "../catalog-filter-options";
import {
  AVATAR_CATALOG_CREATOR_OPTIONS,
  AVATAR_CATALOG_SALE_OPTIONS,
  AVATAR_CATALOG_SORT_OPTIONS
} from "../roblox-avatar-catalog";

// The proxy can't import the catalog modules, which load the database client, so it keeps its own
// list of option values. An option missing there would silently show the unfiltered cached page.
describe("catalog filter options", () => {
  it("covers every avatar catalog option except the defaults", () => {
    const values = (options: Array<{ value: string }>, fallback: string) =>
      options.map((option) => option.value).filter((value) => value !== fallback).sort();
    expect([...AVATAR_CATALOG_FILTER_VALUES.sort].sort()).toEqual(values(AVATAR_CATALOG_SORT_OPTIONS, "featured"));
    expect([...AVATAR_CATALOG_FILTER_VALUES.sale].sort()).toEqual(values(AVATAR_CATALOG_SALE_OPTIONS, "all"));
    expect([...AVATAR_CATALOG_FILTER_VALUES.creator].sort()).toEqual(values(AVATAR_CATALOG_CREATOR_OPTIONS, "all"));
  });

  it("covers every dictionary category in the dataset", () => {
    const { items } = JSON.parse(
      readFileSync(new URL("../../../../../data/roblox-dictionary/roblox-dictionary.json", import.meta.url), "utf8")
    ) as { items: Array<{ category: string }> };
    const missing = new Set(items.map((item) => item.category).filter((category) => !(DICTIONARY_CATEGORY_KEYS as readonly string[]).includes(category)));
    expect([...missing]).toEqual([]);
  });

  it("stays free of imports, because the proxy loads it on every request", () => {
    expect(readFileSync(new URL("../catalog-filter-options.ts", import.meta.url), "utf8")).not.toMatch(/^import /m);
  });
});
