import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// revalidatePath(pattern, "page") only matches when the pattern is the page's
// full route, including the (site) group. A wrong pattern refreshes nothing and
// nothing warns, so check every pattern the publish hook sends against app/.

const APP_DIR = fileURLToPath(new URL("../../app/", import.meta.url));

const mocks = vi.hoisted(() => ({
  path: vi.fn(), tag: vi.fn(),
  purge: vi.fn(async () => ({ enabled: false, ok: true, reason: "test" }))
}));

// Every Supabase query resolves to no rows.
function emptyQuery(): unknown {
  return new Proxy(function query() {}, {
    get: (_target, prop) => (prop === "then" ? (resolve: (value: unknown) => void) => resolve({ data: null, error: null, count: 0 }) : () => emptyQuery()),
    apply: () => emptyQuery()
  });
}

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.path, revalidateTag: mocks.tag }));
vi.mock("@/lib/cloudflare-cache", () => ({ purgeCloudflarePublicCache: mocks.purge, warmCloudflarePaths: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => emptyQuery() }));
// The same patterns gameContentRevalidationTargets adds for index pages.
vi.mock("@/lib/game-content-revalidation", () => ({
  gameContentRevalidationTargets: async () => ({
    paths: ["/codes", "/codes/page/[page]", "/wiki/page/[page]", "/tools/page/[page]", "/checklists/page/[page]", "/articles/page/[page]", "/articles/games/gta-6/page/[page]"],
    tags: [],
    collectionPaths: ["/wiki/rivals/skins"]
  })
}));
import { POST } from "@/app/api/revalidate/route";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("REVALIDATE_SECRET", "test-secret");
});
afterEach(() => vi.unstubAllEnvs());

const EVENTS: Array<[string, string]> = [
  ["code", "rivals"],
  ["article", "example-guide"],
  ["checklist", "rivals"],
  ["tool", "rivals-calculator"],
  ["wiki", "rivals"],
  ["wiki_collection", "rivals/skins"],
  ["puzzle", "wordle"],
  ["catalog", "roblox-music-ids"],
  ["catalog", "roblox-decal-ids"],
  ["catalog", "free-roblox-items"],
  ["catalog", "roblox-items-and-bundles"],
  ["catalog", "roblox-items-and-bundles/roblox-accessories"],
  ["catalog", "roblox-music-ids/games/some-game"],
  ["catalog", "roblox-music-ids/genres/pop"],
  ["catalog", "roblox-music-ids/artists/some-artist"],
  ["catalog", "roblox-music-ids/weekly"],
  ["catalog", "roblox-music-ids/monthly"],
  ["catalog", "roblox-music-ids/yearly"],
  ["catalog", "roblox-mesh-ids"],
  ["catalog", "roblox-accessories"],
  ["catalog", "roblox-clothing/shirts"],
  ["catalog", "roblox-decal-ids/games/some-game"],
  ["catalog", "roblox-decal-ids/categories/anime"],
  ["catalog", "free-roblox-items/hats/cowboy-hats"],
  ["game_content", "wiki/gta/items"]
];

it.each(EVENTS)("%s %s only sends route patterns that match a real page", async (type, slug) => {
  const response = await POST(new Request("https://bloxodes.com/api/revalidate", {
    method: "POST",
    headers: { authorization: "Bearer test-secret", "content-type": "application/json" },
    body: JSON.stringify({ type, slug })
  }));
  expect(response.status).toBe(200);

  const patterns = mocks.path.mock.calls.filter(([, kind]) => kind === "page").map(([pattern]) => String(pattern));
  const wrong = patterns.filter((pattern) => !existsSync(join(APP_DIR, pattern.slice(1), "page.tsx")));
  expect(wrong, "revalidatePath(pattern, \"page\") needs the full route under app/, including (site).").toEqual([]);
});

it("maps patterns with a real value onto their route template", async () => {
  for (const [type, slug] of EVENTS) {
    await POST(new Request("https://bloxodes.com/api/revalidate", {
      method: "POST",
      headers: { authorization: "Bearer test-secret", "content-type": "application/json" },
      body: JSON.stringify({ type, slug })
    }));
  }
  const patterns = new Set(mocks.path.mock.calls.filter(([, kind]) => kind === "page").map(([pattern]) => String(pattern)));
  for (const expected of [
    "/(site)/articles/games/[slug]/page/[page]",
    "/(site)/articles/[slug]/page/[page]",
    "/(site)/codes/page/[page]",
    "/(site)/catalog/roblox-music-ids/genres/[genre]/page/[page]",
    "/(site)/catalog/free-roblox-items/[category]/[subcategory]/page/[page]",
    "/(site)/catalog/free-roblox-items/page/[page]",
    "/(site)/catalog/roblox-items-and-bundles/[[...segments]]",
    "/(site)/catalog/roblox-music-ids/games/[game]/page/[page]",
    "/(site)/catalog/roblox-decal-ids/categories/[category]/page/[page]"
  ]) {
    expect(patterns.has(expected), expected).toBe(true);
  }
});
