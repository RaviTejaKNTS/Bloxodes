import test from "node:test";
import assert from "node:assert/strict";
import { beebomArticles, emptyState, initializeRobloxdenBaseline, pendingKeys, queueDecision, recordAttempt, resolveName, robloxdenGameCodesSitemaps, sitemapSlugs, titleToName } from "../discovery-model";
import { codePageFinalSchema } from "../final-contract";
import { CodesQueue, FatalDiscoveryError, collectRobloxdenSlugs, makeRequest } from "../discovery-io";

test("sitemap accepts only exact game paths and deduplicates", () => {
  const urls = ["https://robloxden.com/game-codes/test-game", "https://robloxden.com/game-codes/test-game/", "https://robloxden.com/game-codes/genres", "https://robloxden.com/game-codes/categories", "https://robloxden.com/game-codes/genres/action", "https://other.com/game-codes/foo", "https://robloxden.com/game-codes/2", "https://robloxden.com/game-codes/51/", "https://robloxden.com/game-codes/99-nights"];
  assert.deepEqual(sitemapSlugs(`<urlset>${urls.map(url => `<url><loc>${url}</loc></url>`).join("")}</urlset>`), ["test-game", "99-nights"]);
});
const sitemapIndex = (urls: string[]) => `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(url => `<sitemap><loc>${url}</loc><lastmod>2026-12-16</lastmod></sitemap>`).join("")}</sitemapindex>`;
test("sitemap index returns each numbered game codes sitemap once", () => {
  const first = "https://robloxden.com/sitemap-game-codes-1.xml", second = "https://robloxden.com/sitemap-game-codes-2.xml";
  assert.deepEqual(robloxdenGameCodesSitemaps(sitemapIndex([first, second, first, `\n  ${second}?v=2\n`])), [first, second]);
});
test("sitemap index rejects list pages, other types, http, other hosts and invalid URLs", () => {
  assert.deepEqual(robloxdenGameCodesSitemaps(sitemapIndex([
    "https://robloxden.com/sitemap-game-codes-lists-1.xml", "https://robloxden.com/sitemap-articles-1.xml", "https://robloxden.com/sitemap-item-codes-1.xml",
    "https://robloxden.com/sitemap-promo-codes-1.xml", "https://robloxden.com/sitemap-game-codes-.xml", "https://robloxden.com/nested/sitemap-game-codes-1.xml",
    "http://robloxden.com/sitemap-game-codes-1.xml", "https://other.com/sitemap-game-codes-1.xml", "https://www.robloxden.com/sitemap-game-codes-1.xml", "https://robloxden.com.evil.com/sitemap-game-codes-1.xml", "not a url"
  ])), []);
});
test("flat sitemap has no child sitemaps", () => {
  assert.deepEqual(robloxdenGameCodesSitemaps("<urlset><url><loc>https://robloxden.com/game-codes/test-game</loc></url><url><loc>https://robloxden.com/sitemap-game-codes-1.xml</loc></url></urlset>"), []);
});
test("collectRobloxdenSlugs loads index children and flat sitemaps cleanly", async () => {
  const urlset = (paths: string[]) => `<urlset>${paths.map(path => `<url><loc>https://robloxden.com${path}</loc></url>`).join("")}</urlset>`;
  const pages: Record<string, string> = {
    "https://robloxden.com/sitemap.xml": sitemapIndex([
      "https://robloxden.com/sitemap-game-codes-1.xml",
      "https://robloxden.com/sitemap-game-codes-2.xml",
      "https://robloxden.com/sitemap-game-codes-lists-1.xml"
    ]),
    "https://robloxden.com/sitemap-game-codes-1.xml": urlset(["/game-codes/test-game", "/game-codes/99-nights", "/game-codes/genres"]),
    "https://robloxden.com/sitemap-game-codes-2.xml": urlset(["/game-codes/99-nights", "/game-codes/second-game", "/game-codes/51"])
  };
  const fetched: string[] = [];
  const slugs = await collectRobloxdenSlugs(async url => { fetched.push(url); return pages[url]!; });
  assert.deepEqual(fetched, ["https://robloxden.com/sitemap.xml", "https://robloxden.com/sitemap-game-codes-1.xml", "https://robloxden.com/sitemap-game-codes-2.xml"]);
  assert.deepEqual(slugs, ["test-game", "99-nights", "second-game"]);
  assert.deepEqual(await collectRobloxdenSlugs(async () => urlset(["/game-codes/flat-game"])), ["flat-game"]);
  assert.deepEqual(await collectRobloxdenSlugs(async () => `<!--header-->${urlset(["/game-codes/commented-game"])}<!--footer-->`), ["commented-game"]);
});
test("collectRobloxdenSlugs rejects invalid, empty or truncated sitemaps before state is saved", async () => {
  const urlset = (paths: string[]) => `<urlset>${paths.map(path => `<url><loc>https://robloxden.com${path}</loc></url>`).join("")}</urlset>`;
  const badChildren: Array<{ xml: string; pattern: RegExp }> = [
    { xml: "<html><body>502 Bad Gateway</body></html>", pattern: /child sitemap XML is incomplete: \/sitemap-game-codes-2\.xml/ },
    { xml: "<urlset><url><loc>https://robloxden.com/game-codes/partial-game</loc></url>", pattern: /child sitemap XML is incomplete: \/sitemap-game-codes-2\.xml/ },
    { xml: "", pattern: /child sitemap XML is incomplete: \/sitemap-game-codes-2\.xml/ },
    { xml: "<urlset><url><loc>https://robloxden.com/game-codes/2</loc></url></urlset>", pattern: /child sitemap contains no game codes pages: \/sitemap-game-codes-2\.xml/ }
  ];
  for (const { xml: badChild, pattern } of badChildren) {
    const state = emptyState();
    let saves = 0;
    const pages: Record<string, string> = {
      "https://robloxden.com/sitemap.xml": sitemapIndex([
        "https://robloxden.com/sitemap-game-codes-1.xml",
        "https://robloxden.com/sitemap-game-codes-2.xml"
      ]),
      "https://robloxden.com/sitemap-game-codes-1.xml": urlset(["/game-codes/valid-game"]),
      "https://robloxden.com/sitemap-game-codes-2.xml": badChild
    };
    await assert.rejects(async () => {
      const slugs = await collectRobloxdenSlugs(async url => pages[url]!);
      initializeRobloxdenBaseline(state, slugs);
      saves++;
    }, err => err instanceof FatalDiscoveryError && pattern.test(err.message));
    assert.equal(saves, 0);
    assert.equal(state.robloxdenBaseline, false);
    assert.deepEqual(state.entries, {});
  }
  const truncatedRoot = "<sitemapindex><sitemap><loc>https://robloxden.com/sitemap-game-codes-1.xml</loc></sitemap>";
  const truncatedFlat = "<urlset><url><loc>https://robloxden.com/game-codes/partial-game</loc></url>";
  for (const badRoot of [truncatedRoot, truncatedFlat, "<html>error</html>"]) {
    const state = emptyState();
    let saves = 0;
    await assert.rejects(async () => {
      const slugs = await collectRobloxdenSlugs(async () => badRoot);
      initializeRobloxdenBaseline(state, slugs);
      saves++;
    }, err => err instanceof FatalDiscoveryError && /sitemap XML is incomplete/.test(err.message));
    assert.equal(saves, 0);
    assert.equal(state.robloxdenBaseline, false);
  }
  await assert.rejects(collectRobloxdenSlugs(async () => sitemapIndex(["https://robloxden.com/sitemap-articles-1.xml"])), FatalDiscoveryError);
});
test("source titles drop date suffixes without damaging the name", () => {
  assert.equal(titleToName("Example Game Codes (November 2026) | Roblox Den"), "Example Game");
  assert.equal(titleToName("Example Game Codes (November 2026) | Beebom"), "Example Game");
});
test("seen entries stay skipped, failed entries retry until cap", () => {
  const state = emptyState(); state.entries.old = { attempts: 0, done: "initial-baseline" };
  recordAttempt(state, "new", "network", 2);
  assert.deepEqual(pendingKeys(["old", "new", "fresh"], state), ["new", "fresh"]);
  assert.match(recordAttempt(state, "new", "network", 2).done!, /given-up/);
  assert.deepEqual(pendingKeys(["new"], state), []);
});
test("dedupe distinguishes unpublished overlap and merges only New rows", () => {
  assert.equal(queueDecision({ is_published: false }, null, "bee"), "existing-unpublished");
  assert.equal(queueDecision(null, { status: "New", urls: ["den"] }, "bee"), "merge");
  assert.equal(queueDecision(null, { status: "Claimed", urls: [] }, "bee"), "already-queued");
  assert.equal(queueDecision(null, null, "bee"), "create");
});
test("name matching refuses approximate and ambiguous games", () => {
  const row = { universe_id: 1, name: "Example: Game!", root_place_id: 2 };
  assert.equal(resolveName("example game", [row])?.universe_id, 1);
  assert.equal(resolveName("example", [row]), null);
  assert.equal(resolveName("example game", [row, { ...row, universe_id: 3 }]), null);
});
const final = { slug: "example-game", name: "Example Game", universe_id: 1, roblox_link: "https://www.roblox.com/games/2", source_url: "https://robloxden.com/game-codes/example-game", source_url_2: null, intro_md: "Intro", redeem_md: "Steps", rewards_md: "Rewards", troubleshoot_md: "Trouble", find_codes_md: "Find", meta_description: "x".repeat(155), social_links: { discord: null, twitter: null, youtube: null }, game_display_name: "Example Game", interlinking_copy_md: "" };
test("final contract rejects wrong identity, sources, slugs and missing copy", () => {
  assert.ok(codePageFinalSchema.safeParse(final).success);
  for (const patch of [{ slug: "example-codes" }, { universe_id: -1 }, { source_url: null }, { roblox_link: "https://evil.com/games/2" }, { redeem_md: "" }, { meta_description: "short" }, { unknown: "field" }]) assert.equal(codePageFinalSchema.safeParse({ ...final, ...patch }).success, false);
});
test("Beebom first page parsing excludes navigation", () => {
  assert.deepEqual(beebomArticles('<a href="/test-codes/">Test</a><a href="/tag/roblox-codes/">Tag</a>'), ["https://beebom.com/test-codes/"]);
});
test("Notion is queried by universe before merging and retains both sources", async () => {
  const calls: Array<{ route: string; body: any }> = [];
  const queue = new CodesQueue(async (url, init) => {
    calls.push({ route: url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.endsWith("/query")) return JSON.stringify({ results: [{ id: "row", properties: { Status: { select: { name: "New" } }, "RobloxDen URL": { url: "den" }, "Found on": { multi_select: [{ name: "RobloxDen" }] } } }] });
    return "{}";
  }, "mock-token");
  assert.equal(await queue.put({ universe_id: 1, root_place_id: 2, name: "Test" }, "Beebom", "bee", false), "merge");
  assert.equal(calls[0].body.filter.number.equals, 1);
  assert.deepEqual(calls[1].body.properties["Found on"].multi_select, [{ name: "RobloxDen" }, { name: "Beebom" }]);
});
test("Notion auth failures fail immediately without retrying", async () => {
  let calls = 0;
  const request = makeRequest(AbortSignal.timeout(5000), async () => { calls++; return new Response("", { status: 401 }); });
  await assert.rejects(request("https://api.notion.com/v1/data_sources/test", {}, true), FatalDiscoveryError);
  assert.equal(calls, 1);
});
test("dry-run never creates a Notion page", async () => {
  let creates = 0;
  const queue = new CodesQueue(async () => JSON.stringify({ results: [] }), "mock-token", "source", "database", async () => { creates++; throw new Error("Unexpected network"); });
  assert.equal(await queue.put({ universe_id: 1, root_place_id: 2, name: "Test" }, "Beebom", "bee", true), "create");
  assert.equal(creates, 0);
});
test("uncertain Notion creation is never repeated in the same run", async () => {
  let creates = 0;
  const queue = new CodesQueue(async () => JSON.stringify({ results: [] }), "mock-token", "source", "database", async () => { creates++; throw new Error("Connection reset after write"); });
  await assert.rejects(queue.put({ universe_id: 1, root_place_id: 2, name: "Test" }, "Beebom", "bee", false), FatalDiscoveryError);
  assert.equal(creates, 1);
});

test("initial RobloxDen baseline queues nothing; a later added slug is pending", () => {
  const state = emptyState();
  assert.equal(initializeRobloxdenBaseline(state, ["old"]), true);
  assert.deepEqual(pendingKeys(["den:old"], state), []);
  assert.equal(initializeRobloxdenBaseline(state, ["old", "new"]), false);
  assert.deepEqual(pendingKeys(["den:old", "den:new"], state), ["den:new"]);
});


test("page names reject emoji and brackets and point writers at the context display name", () => {
  for (const name of ["[⚽] Become A Striker", "Become A Striker ⚽", "[UPDATE] Example", "Example]", "Example 🇺🇸", "Example 1️⃣"]) {
    const result = codePageFinalSchema.safeParse({ ...final, name });
    assert.equal(result.success, false);
    if (!result.success) assert.match(result.error.message, /context.json game.display_name/);
  }
});

test("social links require all three nullable fields and exact platform HTTPS hosts", () => {
  for (const social_links of [
    { discord: "https://discord.gg/example", twitter: "https://x.com/example", youtube: "https://youtu.be/example" },
    { discord: "https://www.discord.com/invite/example", twitter: "https://www.twitter.com/example", youtube: "https://www.youtube.com/@example" },
    final.social_links
  ]) assert.ok(codePageFinalSchema.safeParse({ ...final, social_links }).success);
  for (const social_links of [undefined, {}, { ...final.social_links, extra: null },
    ...["not a URL", "https://evil.com/invite/test", "https://discord.com/channels/test", "http://discord.gg/test", "https://discord.gg.evil.com/test", "https://discord.gg/", "https://discord.gg/a/b"].map(discord => ({ ...final.social_links, discord })),
    { ...final.social_links, twitter: "https://youtube.com/test" },
    { ...final.social_links, youtube: "https://x.com/test" }
  ]) assert.equal(codePageFinalSchema.safeParse({ ...final, social_links }).success, false);
});
