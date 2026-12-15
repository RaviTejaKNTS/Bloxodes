import assert from "node:assert/strict";
import test from "node:test";

import { loadEditorialInventory } from "../../../apps/web/src/lib/editorial-inventory";
import { assertArticleUniverseReadback } from "../../content/article-final-readback";
import { normalizeImageAlt } from "../../content/article-image-readiness";
import { fetchImageBytes } from "../../shared/fetch-image-bytes";
import { resolveOfficialArticleGame } from "../article-game-identity";
import {
  fetchProductionEditorialInventory,
  inventoryMatchesSearch,
  inventoryPublicPath,
} from "../production-editorial-inventory";

test("equivalent alt encodings pass while meaningfully different text stays different", () => {
  assert.equal(normalizeImageAlt("Woodsman&#39;s &amp; axe"), normalizeImageAlt("Woodsman's & axe"));
  assert.notEqual(normalizeImageAlt("Woodsman's axe"), normalizeImageAlt("Elemental's axe"));
});

test("official identity retries empty/transient responses and resolves place IDs before giving up", async () => {
  let calls = 0;
  const game = { id: 1234, rootPlaceId: 9876, name: "Game" };
  const direct = await resolveOfficialArticleGame(
    1234,
    async () =>
      ++calls === 1
        ? new Response(null, { status: 429 })
        : calls === 2
          ? new Response('{"data":[]}')
          : new Response(JSON.stringify({ data: [game] })),
    async () => {}
  );
  assert.equal(direct.game?.id, 1234);
  assert.equal(calls, 3);

  const urls: string[] = [];
  const mapped = await resolveOfficialArticleGame(
    9876,
    async (input) => {
      const url = String(input);
      urls.push(url);
      return new Response(
        JSON.stringify(
          url.includes("/places/")
            ? { universeId: 1234 }
            : url.endsWith("=1234")
              ? { data: [game] }
              : { data: [] }
        )
      );
    },
    async () => {}
  );
  assert.equal(mapped.game?.id, 1234);
  assert.match(mapped.note, /place mapping corrected/);
  assert.equal(urls.length, 5);

  calls = 0;
  const unavailable = await resolveOfficialArticleGame(
    9999,
    async () => {
      calls++;
      return new Response('{"data":[]}');
    },
    async () => {}
  );
  assert.equal(unavailable.game, null);
  assert.match(unavailable.note, /universe_id is null/);
  assert.equal(calls, 4);
});

test("official identity retries malformed and empty JSON within its existing budget", async () => {
  const game = { id: 1234, rootPlaceId: 9876, name: "Game" };
  let calls = 0;
  const result = await resolveOfficialArticleGame(
    1234,
    async () => new Response(++calls === 1 ? "{" : calls === 2 ? "" : JSON.stringify({ data: [game] })),
    async () => {}
  );
  assert.equal(result.game?.id, 1234);
  assert.equal(calls, 3);

  calls = 0;
  const unavailable = await resolveOfficialArticleGame(
    1234,
    async () => {
      calls++;
      return new Response("{");
    },
    async () => {}
  );
  assert.equal(unavailable.game, null);
  assert.equal(calls, 4);
});

test("identity readback compares nullable associations even when the final clears a game", () => {
  for (const finalId of [null, undefined]) {
    assert.throws(() => assertArticleUniverseReadback(1234, finalId, "guide"), /universe_id mismatch/);
    assert.doesNotThrow(() => assertArticleUniverseReadback(null, finalId, "guide"));
  }
  assert.throws(() => assertArticleUniverseReadback(null, 1234, "guide"), /universe_id mismatch/);
  assert.doesNotThrow(() => assertArticleUniverseReadback(1234, 1234, "guide"));
});

test("image bytes retry transient failures but do not retry a 404 or invalid image payload", async () => {
  let attempts = 0;
  const bytes = await fetchImageBytes(
    "https://example.com/image",
    {},
    async () => {
      if (++attempts === 1) throw Error("injected connection reset");
      return new Response("image", { headers: { "Content-Type": "image/webp" } });
    },
    async () => {}
  );
  assert.equal(bytes.toString(), "image");
  assert.equal(attempts, 2);

  attempts = 0;
  await assert.rejects(
    fetchImageBytes(
      "https://example.com/image",
      {},
      async () => {
        attempts++;
        return new Response(null, { status: 404 });
      },
      async () => {}
    ),
    /404/
  );
  assert.equal(attempts, 1);
});

test("inventory routes strip collection code prefixes and refuse ambiguous ownership", () => {
  const hub = { family: "wiki", title: "Fisch", key: "fisch", universe_id: 1 };
  const collection = { family: "collection", title: "Fish", key: "fisch-fish", universe_id: 1 };
  assert.equal(inventoryPublicPath(collection, [hub, collection]), "/wiki/fisch/fish");
  assert.equal(inventoryPublicPath(collection, []), null);
  assert.equal(inventoryPublicPath(collection, [hub, { ...hub }]), null);
  assert.equal(inventoryPublicPath({ ...collection, universe_id: 2 }, [hub]), null);
});

test("production inventory includes game article routes and wiki game identity without changing Roblox rows", async () => {
  const games = [
    { id: "game", namespace: "example", slug: "example-six", kind: "game", is_published: true },
    { id: "root", namespace: "example", slug: "example", kind: "franchise", is_published: true },
    { id: "hidden", namespace: "example", slug: "hidden", kind: "game", is_published: false },
  ];
  const rows: Record<string, Record<string, unknown>[]> = {
    articles: [{ title: "Roblox Guide", slug: "roblox-guide", universe_id: 123, is_published: true }],
    games,
    game_article_pages_view: [
      { id: "article", game_id: "game", namespace: "example", title: "Example Six Guide", slug: "example-six-guide", canonical_path: "/articles/example-six-guide", is_published: true },
      { id: "draft", game_id: "game", namespace: "example", title: "Draft", slug: "draft", canonical_path: "/articles/draft", is_published: false },
    ],
    game_wiki_pages_view: [
      // The page slug can differ from the game slug; use the game's identity.
      { id: "wiki", game_id: "game", namespace: "example", title: "Example Six Wiki", slug: "six-wiki", canonical_path: "/example/wiki/example-six", is_published: true },
      { id: "hub", game_id: "root", namespace: "example", title: "Example Hub", slug: "example-hub", canonical_path: "/example/wiki", is_published: true },
      { id: "hidden-wiki", game_id: "hidden", namespace: "example", title: "Hidden", slug: "hidden", canonical_path: "/example/wiki/hidden", is_published: true },
    ],
  };
  const db = {
    from(table: string) {
      let selected = rows[table] ?? [];
      return {
        select() { return this; },
        eq(field: string, value: unknown) {
          selected = selected.filter((row) => row[field] === value);
          return this;
        },
        order() { return this; },
        range(from: number, to: number) {
          return Promise.resolve({ data: selected.slice(from, to + 1), error: null });
        },
      };
    },
  };

  const robloxOnly = await loadEditorialInventory(db as unknown as Parameters<typeof loadEditorialInventory>[0]);
  assert.deepEqual(robloxOnly, [{ family: "article", title: "Roblox Guide", key: "roblox-guide", universe_id: 123 }]);

  const failingGames = {
    from(table: string) {
      return table.startsWith("game")
        ? { select() { throw new Error("game read failed"); } }
        : db.from(table);
    },
  };
  assert.deepEqual(
    await loadEditorialInventory(failingGames as unknown as Parameters<typeof loadEditorialInventory>[0]),
    robloxOnly
  );

  const inventory = await loadEditorialInventory(db as unknown as Parameters<typeof loadEditorialInventory>[0], { includeGames: true });
  assert.equal(inventory.length, 4);
  assert.deepEqual(inventory.find((item) => item.key === "roblox-guide"), {
    family: "article",
    title: "Roblox Guide",
    key: "roblox-guide",
    universe_id: 123,
  });
  assert.deepEqual(inventory.find((item) => item.key === "six-wiki"), {
    family: "wiki",
    title: "Example Six Wiki",
    key: "six-wiki",
    universe_id: null,
    public_path: "/example/wiki/example-six",
    namespace: "example",
    slug: "example-six",
    kind: "game",
  });
  assert.equal(inventory.find((item) => item.key === "example-hub")?.kind, "franchise");

  const originalFetch = globalThis.fetch;
  try {
    const urls: string[] = [];
    globalThis.fetch = async (input) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ version: 1, generated_at: "2026-11-04", items: inventory }));
    };
    await fetchProductionEditorialInventory();
    assert.ok(!urls[0].includes("scope="));
    const payload = await fetchProductionEditorialInventory({ includeGames: true });
    assert.match(urls[1], /scope=all/);
    const article = payload.items.find((item) => item.key === "example-six-guide")!;
    assert.equal(inventoryPublicPath(article, payload.items), "/articles/example-six-guide");
    assert.equal(
      inventoryPublicPath(payload.items.find((item) => item.key === "six-wiki")!, payload.items),
      "/example/wiki/example-six"
    );
    assert.deepEqual(payload.items, inventory);
    const wiki = payload.items.find((item) => item.key === "six-wiki")!;
    assert.equal(inventoryMatchesSearch({ ...wiki, title: "The Sixth Game Wiki" }, "Example Six"), true);
    assert.equal(
      inventoryMatchesSearch(
        { family: "wiki", title: "Grand Theft Auto VI", key: "gta-6-wiki", universe_id: null, namespace: "gta", slug: "gta-6", kind: "game" },
        "GTA 6"
      ),
      true
    );
    assert.equal(
      inventoryMatchesSearch({ family: "wiki", title: "Roblox Game", key: "roblox-game", universe_id: 1 }, "roblox game"),
      true
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
