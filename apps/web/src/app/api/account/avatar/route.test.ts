import { beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ token: undefined as string | undefined, user: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (state.token ? { value: state.token } : undefined) }) }));
vi.mock("@/lib/auth/app-session", () => ({ APP_SESSION_COOKIE: "app_session" }));
vi.mock("@/lib/auth/session-user", () => ({ getSessionUser: state.user }));
import { GET } from "./route";

beforeEach(() => {
  state.token = undefined;
  state.user.mockReset();
});

it("answers without a database read when there is no session cookie", async () => {
  const response = await GET();
  expect(await response.json()).toEqual({ signedIn: false, userId: null, avatarUrl: null, displayName: null });
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(state.user).not.toHaveBeenCalled();
});

it("returns the signed-in account", async () => {
  state.token = "token";
  state.user.mockResolvedValue({ id: "player", roblox_avatar_url: "https://cdn.test/avatar", roblox_display_name: null, roblox_username: "player1" });
  expect(await (await GET()).json()).toEqual({
    signedIn: true, userId: "player", avatarUrl: "https://cdn.test/avatar", displayName: "player1"
  });
});

it("marks the answer uncertain when a session cookie finds no user", async () => {
  state.token = "token";
  state.user.mockResolvedValue(null);
  expect(await (await GET()).json()).toMatchObject({ signedIn: false, uncertain: true });
});
