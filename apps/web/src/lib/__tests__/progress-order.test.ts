// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { canMigrateLocalCodeProgress, claimLocalCodeProgressOwner } from "../code-progress-client";
import { fetchAccountProgress } from "../progress-account-client";

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

it("keeps ownership of other games when a second account claims one game", () => {
  window.localStorage.setItem("code-progress-account-owner", "first");
  claimLocalCodeProgressOwner("second", "Game-A");
  expect(canMigrateLocalCodeProgress("second", "game-a")).toBe(true);
  expect(canMigrateLocalCodeProgress("second", "game-b")).toBe(false);
  expect(canMigrateLocalCodeProgress("first", "game-b")).toBe(true);
});

it("sends overlapping saves in order even if the first request fails", async () => {
  let release!: () => void;
  const first = new Promise<Response>((_, reject) => { release = () => reject(new Error("offline")); });
  const fetcher = vi.fn().mockReturnValueOnce(first).mockResolvedValue(Response.json({}));
  vi.stubGlobal("fetch", fetcher);
  const save = () => fetchAccountProgress("/api/codes/progress", "player", { method: "PATCH", body: "{}" });
  const earlier = save();
  const later = save();
  expect(fetcher).toHaveBeenCalledTimes(1);
  release();
  await expect(earlier).rejects.toThrow("offline");
  expect((await later).ok).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(2);
});
