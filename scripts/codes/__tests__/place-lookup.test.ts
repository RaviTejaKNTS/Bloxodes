import test from "node:test";
import assert from "node:assert/strict";
import { fetchPlaceDetails } from "@/lib/roblox/universe";
import { resolveDiscoveryPlace } from "../discovery-io";
import { OperationalDiscoveryError, ResolutionError } from "../discovery-model";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

test("place lookup uses the public universe and game endpoints", async () => {
  const urls: string[] = [];
  const detail = await fetchPlaceDetails("6243699076", (async (url: string | URL) => {
    urls.push(String(url));
    if (String(url).startsWith("https://apis.roblox.com/universes/v1/places/6243699076/universe")) return json({ universeId: 2294168059 });
    if (String(url) === "https://games.roblox.com/v1/games?universeIds=2294168059") return json({ data: [{ id: 2294168059, rootPlaceId: 6243699076, name: "The Mimic" }] });
    return json({}, 401);
  }) as typeof fetch);
  assert.deepEqual(detail, { placeId: 6243699076, universeId: 2294168059, name: "The Mimic", rootPlaceId: 6243699076 });
  assert.ok(urls.every(url => !url.includes("multiget-place-details")));
});

test("place lookup returns null for a failed or mismatched lookup", async () => {
  assert.equal(await fetchPlaceDetails("1", (async () => json({ universeId: null })) as typeof fetch), null);
  assert.equal(await fetchPlaceDetails("1", (async () => json({}, 503)) as typeof fetch), null);
  assert.equal(await fetchPlaceDetails("1", (async (url: string | URL) =>
    String(url).includes("apis.roblox.com") ? json({ universeId: 5 }) : json({ data: [{ id: 6 }] })) as typeof fetch), null);
  assert.equal(await fetchPlaceDetails("abc", (async () => { throw new Error("no request expected"); }) as typeof fetch), null);
});

test("resolveDiscoveryPlace treats unavailable Roblox games as ResolutionError and outages as OperationalDiscoveryError", async () => {
  await assert.rejects(
    resolveDiscoveryPlace(109580108739291, "Beyond The Hive", async url =>
      url.includes("apis.roblox.com")
        ? JSON.stringify({ universeId: 10774783691 })
        : JSON.stringify({ data: [{ id: 0, rootPlaceId: 0, name: "[TITLE UNAVAILABLE]" }] })
    ),
    ResolutionError
  );
  await assert.rejects(
    resolveDiscoveryPlace(109580108739291, "Empty Data", async url =>
      url.includes("apis.roblox.com") ? JSON.stringify({ universeId: 10774783691 }) : JSON.stringify({ data: [] })
    ),
    ResolutionError
  );
  await assert.rejects(
    resolveDiscoveryPlace(109580108739291, "Missing", async () => JSON.stringify({ universeId: null })),
    ResolutionError
  );
  await assert.rejects(
    resolveDiscoveryPlace(109580108739291, "Down", async () => { throw new OperationalDiscoveryError("HTTP 503"); }),
    OperationalDiscoveryError
  );
  await assert.rejects(
    resolveDiscoveryPlace(109580108739291, "Broken JSON", async () => "<html>502 Bad Gateway</html>"),
    OperationalDiscoveryError
  );
  for (const unexpectedPlace of ["null", "[]", "{}", JSON.stringify({ errors: [{ code: 0 }] }), JSON.stringify({ universeId: 0 })]) {
    await assert.rejects(
      resolveDiscoveryPlace(109580108739291, "Unexpected Place", async () => unexpectedPlace),
      OperationalDiscoveryError
    );
  }
  for (const unexpectedGame of ["null", "[]", "{}", JSON.stringify({ errors: [{ code: 0 }] }), JSON.stringify({ data: null }), JSON.stringify({ data: [{ id: 999 }] })]) {
    await assert.rejects(
      resolveDiscoveryPlace(109580108739291, "Unexpected Game", async url =>
        url.includes("apis.roblox.com") ? JSON.stringify({ universeId: 10774783691 }) : unexpectedGame
      ),
      OperationalDiscoveryError
    );
  }
  assert.deepEqual(
    await resolveDiscoveryPlace(6243699076, "Fallback", async url =>
      url.includes("apis.roblox.com")
        ? JSON.stringify({ universeId: 2294168059 })
        : JSON.stringify({ data: [{ id: 2294168059, rootPlaceId: 6243699076, name: "The Mimic" }] })
    ),
    { universe_id: 2294168059, root_place_id: 6243699076, name: "The Mimic" }
  );
});
