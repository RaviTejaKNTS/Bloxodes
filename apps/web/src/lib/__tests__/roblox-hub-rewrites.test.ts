import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { getRewrittenUrl, unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { WIKI_FILTER_HEADER } from "../wiki-index-options";

// The proxy sets the mark and next.config.js sends marked requests to the private filtered route.
const nextConfig = createRequire(import.meta.url)("../../../next.config.js");

async function rewritten(path: string, marked: boolean) {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://bloxodes.com${path}`,
    nextConfig,
    headers: marked ? { [WIKI_FILTER_HEADER]: "1" } : {}
  });
  return getRewrittenUrl(response);
}

describe("Roblox hub filter rewrites", () => {
  it.each([
    ["/games/roblox?q=fish", "https://bloxodes.com/games/roblox/page/1/filtered?q=fish"],
    ["/games/roblox/page/2?genre=RPG", "https://bloxodes.com/games/roblox/page/2/filtered?genre=RPG"]
  ])("sends marked %s to the private route", async (path, target) => {
    expect(await rewritten(path, true)).toBe(target);
  });

  it.each(["/games/roblox", "/games/roblox?q=fish", "/games/roblox/page/2"])("keeps unmarked %s on its cached page", async (path) => {
    expect(await rewritten(path, false)).toBeNull();
  });
});
