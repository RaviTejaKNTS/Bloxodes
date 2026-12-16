import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session-user", () => ({ getSessionUser: async () => ({ id: "sibling" }) }));
vi.mock("@/lib/supabase", () => ({ supabaseAdmin: () => ({ from: database.from, rpc: database.from }) }));

import * as checklists from "@/app/api/checklists/progress/route";
import * as codes from "@/app/api/codes/progress/route";
import * as gameCollections from "@/app/api/games/[namespace]/collections/progress/route";
import * as gameQuizzes from "@/app/api/games/[namespace]/quizzes/progress/route";
import * as quizzes from "@/app/api/quizzes/progress/route";
import * as wikiCollections from "@/app/api/wiki/collections/progress/route";
import { PROGRESS_ACCOUNT_HEADER } from "@/lib/progress-account";

type Method = "GET" | "PUT" | "PATCH";

const context = { params: Promise.resolve({ namespace: "example" }) };
const routes: [string, Method, (request: Request) => Promise<Response>, object][] = [
  ["codes", "GET", codes.GET, {}],
  ["codes", "PUT", codes.PUT, { slug: "sample", usedCodes: ["ALPHA"] }],
  ["codes", "PATCH", codes.PATCH, { slug: "sample", code: "ALPHA", used: true }],
  ["checklists", "GET", checklists.GET, {}],
  ["checklists", "PUT", checklists.PUT, { slug: "sample", checkedIds: ["one"] }],
  ["quizzes", "GET", quizzes.GET, {}],
  ["quizzes", "PUT", quizzes.PUT, { code: "sample", questionIds: ["easy"], score: 1, total: 1 }],
  ["wiki collections", "GET", wikiCollections.GET, {}],
  ["wiki collections", "PUT", wikiCollections.PUT, { code: "sample", checkedIds: ["one"] }],
  ["game collections", "GET", (request) => gameCollections.GET(request, context), {}],
  ["game collections", "PUT", (request) => gameCollections.PUT(request, context), { code: "example-sample", checkedIds: ["one"] }],
  ["game quizzes", "GET", (request) => gameQuizzes.GET(request, context), {}],
  ["game quizzes", "PUT", (request) => gameQuizzes.PUT(request, context), { code: "example:sample" }]
];

function send(method: Method, body: object, account?: string) {
  const headers: Record<string, string> = { origin: "https://bloxodes.com", "content-type": "application/json" };
  if (account !== undefined) headers[PROGRESS_ACCOUNT_HEADER] = account;
  return new Request("https://bloxodes.com/api/progress?slug=sample", {
    method,
    headers,
    body: method === "GET" ? undefined : JSON.stringify(body)
  });
}

beforeEach(() => {
  // Reaching the database is all that matters here, so every call to it fails.
  database.from.mockReset().mockImplementation(() => { throw new Error("database reached"); });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("progress requests made for an account", () => {
  it.each(routes)("%s %s stops before the database when the cookie belongs to another account", async (_name, method, handler, body) => {
    const response = await handler(send(method, body, "player"));
    expect(response.status).toBe(409);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(database.from).not.toHaveBeenCalled();
  });

  it.each(routes)("%s %s goes on for the same account and for older clients", async (_name, method, handler, body) => {
    await handler(send(method, body, "sibling"));
    expect(database.from).toHaveBeenCalledTimes(1);
    await handler(send(method, body));
    expect(database.from).toHaveBeenCalledTimes(2);
  });
});
