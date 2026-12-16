import { readFileSync } from "node:fs";
import { cacheTagsForPath, catalogMembershipPurgeTags } from "../public-cache-tags";
import { describe, expect, it } from "vitest";

const CACHEABLE_CATALOG_ROUTES = [
  ...["roblox-music-ids", "roblox-decal-ids"].flatMap(family => [
    new URL(`../../app/(site)/catalog/${family}/games/[game]/page.tsx`, import.meta.url),
    new URL(`../../app/(site)/catalog/${family}/games/[game]/page/[page]/page.tsx`, import.meta.url)
  ]),
  new URL("../../app/(site)/catalog/roblox-mesh-ids/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-mesh-ids/page/[page]/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-music-ids/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-music-ids/page/[page]/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-decal-ids/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-decal-ids/page/[page]/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-decal-ids/curated/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-decal-ids/curated/page/[page]/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-decal-ids/categories/[category]/page.tsx", import.meta.url),
  new URL(
    "../../app/(site)/catalog/roblox-decal-ids/categories/[category]/page/[page]/page.tsx",
    import.meta.url
  ),
  // The proxy sends filtered requests for these to a private route, so the pages stay cacheable.
  new URL("../../app/(site)/catalog/roblox-items-and-bundles/[[...segments]]/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-dictionary/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-music-ids/charts/page.tsx", import.meta.url),
  new URL("../../app/(site)/catalog/roblox-music-ids/charts/page/[page]/page.tsx", import.meta.url)
];

const PRIVATE_FILTERED_ROUTES = [
  "roblox-items-and-bundles/filtered/[[...segments]]",
  "roblox-dictionary/filtered",
  "roblox-music-ids/charts/filtered",
  "roblox-music-ids/charts/page/[page]/filtered"
].map((route) => new URL(`../../app/(site)/catalog/${route}/page.tsx`, import.meta.url));

const CLIENT_BROWSERS = [
  {
    path: new URL("../../app/(site)/catalog/roblox-music-ids/MusicIdsBrowser.tsx", import.meta.url),
    apiPath: "/api/roblox-music-ids"
  },
  {
    path: new URL("../../app/(site)/catalog/roblox-decal-ids/DecalIdsBrowser.tsx", import.meta.url),
    apiPath: "/api/roblox-decal-ids"
  }
];

const ON_DEMAND_ISR_ROUTES = CACHEABLE_CATALOG_ROUTES.filter((path) => path.pathname.includes("[") && !path.pathname.endsWith("games/[game]/page.tsx"));

describe("catalog edge-cache contracts", () => {
  it.each(CACHEABLE_CATALOG_ROUTES)("%s stays eligible for public ISR caching", (path) => {
    const source = readFileSync(path, "utf8");

    const revalidate = path.pathname.includes("/roblox-dictionary/") ? 86400 : 21600;
    expect(source).toContain(`export const revalidate = ${revalidate};`);
    expect(source).not.toContain("searchParams");
    expect(source).not.toContain('dynamic = "force-dynamic"');
    expect(source).not.toContain("cookies(");
    expect(source).not.toContain("headers(");
    // Next 16.2 caches a redirect from an ISR page with a broken Location header.
    expect(source).not.toMatch(/redirect\(/i);
  });

  it.each(PRIVATE_FILTERED_ROUTES)("%s renders on request and only for the proxy's mark", (path) => {
    const source = readFileSync(path, "utf8");

    expect(source).toContain('export const dynamic = "force-dynamic";');
    expect(source).not.toContain("export const revalidate");
    expect(source).toContain('if ((await headers()).get(CATALOG_FILTER_HEADER) !== "1") notFound();');
    // The metadata and the page both check the mark before doing anything else.
    const guarded = source.match(/export (?:default )?async function \w+\([^)]*\)(?:: Promise<Metadata>)? \{\n {2}await requireFilteredRequest\(\);/g);
    expect(guarded).toHaveLength(2);
    expect(source).toContain("robots: { index: false, follow: true }");
  });

  it.each(ON_DEMAND_ISR_ROUTES)("%s opts dynamic path segments into on-demand ISR", (path) => {
    const source = readFileSync(path, "utf8");

    expect(source).toContain("export async function generateStaticParams()");
    expect(source).toContain("return []");
  });

  it.each(CLIENT_BROWSERS)("$path keeps URL filters behind a Suspense-backed API browser", ({ path, apiPath }) => {
    const source = readFileSync(path, "utf8");

    expect(source).toContain("<Suspense fallback=");
    expect(source).toContain("useSearchParams()");
    expect(source).toContain(`fetch(\`${apiPath}?`);
    // Cards sit in fixed slots so a client page change never moves the boundaries beside ads.
    expect(source).toContain("<CatalogStableItems slots={");
  });

  it("keeps failed API requests from replacing the current cards", () => {
    for (const { path } of CLIENT_BROWSERS) {
      const source = readFileSync(path, "utf8");
      expect(source).toContain("if (!res.ok)");
      expect(source).toContain("if (!payload.ok)");
      const catchBlock = source.slice(source.indexOf(".catch((err: Error)"), source.indexOf(".finally("));
      expect(catchBlock).toContain("setError(");
      expect(catchBlock).not.toContain("setSongs(");
      expect(catchBlock).not.toContain("setDecals(");
    }
  });

  it("keeps publication dates stable and leaves roster dates to the database", () => {
    const scripts = new URL("../../../../../scripts/", import.meta.url);
    const seeder = readFileSync(new URL("catalog/seed-catalog-pages.ts", scripts), "utf8");
    expect(seeder).toContain("await preserveCatalogPublicationDates(sb, rows)");
    expect(seeder).toContain('.upsert(publicationRows, { onConflict: "code" })');
    expect(seeder).not.toContain("published_at: options.draft ? null : new Date()");
    for (const file of ["music/collect-top-100-songs.ts", "music/collect-curated-roblox-music-ids.ts"]) {
      const source = readFileSync(new URL(file, scripts), "utf8");
      expect(source).toContain("await getExistingMusicAssetIds(");
      expect(source).not.toContain("updateMusicCatalogTimestamp");
      expect(source).not.toContain('from("catalog_pages")');
    }
    const reranker = readFileSync(new URL("music/rerank-roblox-music-ids.ts", scripts), "utf8");
    expect(reranker).not.toContain('from("catalog_pages")');
    expect(reranker).not.toContain("updateCatalogTimestamp");
  });

  it("keeps catalog card slots as Journey items", () => {
    const source = readFileSync(
      new URL("../../components/catalog/CatalogStableItems.tsx", import.meta.url),
      "utf8"
    );

    expect(source).toContain("data-journey-item");
  });
});

describe("scoped catalog membership purges", () => {
  const migration = readFileSync(new URL("../../../../../supabase/migrations/20261109135421_catalog_membership_reconciler.sql", import.meta.url), "utf8");
  // Include every configured game/derived route and every avatar descendant.
  const slugs = Array.from(new Set([
    ...Array.from(migration.matchAll(/'(roblox-(?:music|decal)-ids\/(?:games\/[^']+|trending|weekly|monthly|yearly|curated))'/g), m => m[1]),
    ...Array.from(migration.matchAll(/'roblox-items-and-bundles' \|\| '(\/[^']+)'/g), m => `roblox-items-and-bundles${m[1]}`)
  ])).filter(slug => !slug.includes("%"));
  it.each(slugs)("%s purges every pagination and query variant", slug => {
    const purge = catalogMembershipPurgeTags(slug)!;
    expect(purge).toContain(`catalog:${slug}`);
    const period = /^roblox-music-ids\/(weekly|monthly|yearly)$/.exec(slug)?.[1];
    const routeSlug = period ? "roblox-music-ids/charts" : slug;
    for (const page of ["", "/page/2", "/page/999"]) {
      const queries = period ? [`?range=${period}`] : ["", "?sort=popular"];
      for (const query of queries) {
        const url = new URL(`/catalog/${routeSlug}${page}${query}`, "https://bloxodes.com");
        // Match the proxy, which passes only the pathname to tag selection.
        const emitted = cacheTagsForPath(url.pathname);
        expect(purge.some(tag => emitted.includes(tag))).toBe(true);
        expect(cacheTagsForPath(url.pathname + url.search)).toEqual(emitted);
      }
    }
    expect(purge).not.toContain(`catalog:${slug.split("/")[0]}`);
  });
});
