import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildRedirectSnapshot } from "../site-route-resolver";

vi.mock("server-only", () => ({}));
vi.mock("../supabase-admin", () => ({ supabaseAdmin: vi.fn() }));
vi.mock("../site-route-snapshot", () => ({
  readRedirectSnapshot: async () => buildRedirectSnapshot([]),
  readGameIndexPaths: async () => new Set<string>()
}));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function loadForSite(siteUrl: string) {
  vi.resetModules();
  vi.stubEnv("SITE_URL", siteUrl);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);
  const siteConfig = await import("../site-config");
  const { default: robots } = await import("../../app/robots");
  const { proxy } = await import("../../proxy");
  return { siteConfig, robots, proxy };
}

it("a staging build blocks every crawler, has no sitemap and sends noindex on every page", async () => {
  const { siteConfig, robots, proxy } = await loadForSite("https://staging.bloxodes.com");
  expect(siteConfig.SITE_HOST).toBe("staging.bloxodes.com");
  expect(siteConfig.SEARCH_INDEXING_ENABLED).toBe(false);

  const rules = robots();
  expect(rules.rules).toEqual([{ userAgent: "*", disallow: "/" }]);
  expect(rules.sitemap).toBeUndefined();

  for (const path of ["/", "/codes/blox-fruits", "/wiki/rivals", "/articles/some-article"]) {
    const response = await proxy(new NextRequest(`https://staging.bloxodes.com${path}`));
    expect(response.status).not.toBe(301);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
  }
});

it("the production build keeps indexing, the sitemap and no blanket noindex header", async () => {
  const { siteConfig, robots, proxy } = await loadForSite("https://bloxodes.com");
  expect(siteConfig.SEARCH_INDEXING_ENABLED).toBe(true);
  const rules = robots();
  expect(rules.sitemap).toBe("https://bloxodes.com/sitemap.xml");
  const response = await proxy(new NextRequest("https://bloxodes.com/"));
  expect(response.headers.get("X-Robots-Tag")).not.toBe("noindex, nofollow, noarchive");
});
