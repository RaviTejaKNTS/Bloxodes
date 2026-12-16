import { beforeEach, expect, it, vi } from "vitest";

const load = vi.hoisted(() => vi.fn());
vi.mock("@/lib/game-top-nav", () => ({ getGameTopNavContext: load }));
import { GET } from "./route";

const request = () => new Request("https://bloxodes.com/api/game-top-nav?path=%2Fcodes%2Fblox-fruits");

beforeEach(() => {
  load.mockReset();
});

it("keeps a full bar at the edge for 6 hours", async () => {
  const gameNav = { gameName: "Blox Fruits", thumbnailUrl: null, links: [], tools: [] };
  load.mockResolvedValue(gameNav);
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("s-maxage=21600");
  expect(await response.json()).toEqual({ gameNav, catalogNav: null });
});

it("keeps an empty answer for 5 minutes", async () => {
  load.mockResolvedValue(null);
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("s-maxage=300,");
});

it("never caches a failed read", async () => {
  vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
  load.mockRejectedValue({ code: "57014", message: "timeout" });
  const response = await GET(request());
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("cache-tag")).toBeNull();
});
