import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { getRewrittenUrl, unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { CATALOG_FILTER_HEADER } from "../catalog-filter-options";

// The proxy sets the mark and next.config.js sends marked requests to the private filtered routes.
const nextConfig = createRequire(import.meta.url)("../../../next.config.js");
const ORIGIN = "https://bloxodes.com";

async function rewritten(path: string, marked: boolean) {
  const response = await unstable_getResponseFromNextConfig({
    url: `${ORIGIN}${path}`,
    nextConfig,
    headers: marked ? { [CATALOG_FILTER_HEADER]: "1" } : {}
  });
  return getRewrittenUrl(response);
}

const ITEMS = "/catalog/roblox-items-and-bundles";
const CHARTS = "/catalog/roblox-music-ids/charts";
const REWRITES = [
  [`${ITEMS}?q=hat`, `${ITEMS}/filtered?q=hat`],
  [`${ITEMS}/page/2?q=hat`, `${ITEMS}/filtered/page/2?q=hat`],
  [`${ITEMS}/roblox-accessories?sort=newest`, `${ITEMS}/filtered/roblox-accessories?sort=newest`],
  [
    `${ITEMS}/roblox-accessories/hair-accessories/page/2?sale=free`,
    `${ITEMS}/filtered/roblox-accessories/hair-accessories/page/2?sale=free`
  ],
  ["/catalog/roblox-dictionary?letter=A", "/catalog/roblox-dictionary/filtered?letter=A"],
  [`${CHARTS}?range=monthly`, `${CHARTS}/filtered?range=monthly`],
  [`${CHARTS}/page/2?range=yearly`, `${CHARTS}/page/2/filtered?range=yearly`]
];

describe("catalog filter rewrites", () => {
  it.each(REWRITES)("sends marked %s to the private route", async (path, target) => {
    expect(await rewritten(path, true)).toBe(`${ORIGIN}${target}`);
  });

  // Next runs later beforeFiles rules on the rewritten path, so a destination must match no rule.
  it.each(REWRITES)("rewrites marked %s only once", async (_path, target) => {
    expect(await rewritten(target, true)).toBeNull();
  });

  it.each(REWRITES)("keeps unmarked %s on its cached page", async (path) => {
    expect(await rewritten(path, false)).toBeNull();
    expect(await rewritten(path.split("?")[0], false)).toBeNull();
  });
});
