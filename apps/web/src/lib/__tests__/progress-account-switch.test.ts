// @vitest-environment jsdom
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { createElement, type ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ActiveCodes } from "@/components/ActiveCodes";
import { ChecklistBoard } from "@/components/ChecklistBoard";
import { QuizRunner } from "@/components/QuizRunner";
import { useChecklistProgressIndex } from "@/lib/checklist-progress-client";
import { loadAccountCodeProgress, saveAccountCodeProgress, updateAccountCodeProgress } from "@/lib/code-progress-client";
import {
  useCollectionChecklistProgress,
  type CollectionChecklistProgressState
} from "@/lib/collection-checklist-progress-client";
import { PROGRESS_ACCOUNT_HEADER } from "@/lib/progress-account";
import { QUIZ_DIFFICULTIES, type QuizData } from "@/lib/quiz-types";

type FakeSession = { status: "loading" | "ready"; signedIn: boolean; userId: string | null };

const tab = vi.hoisted(() => ({
  session: { status: "loading", signedIn: false, userId: null } as FakeSession,
  listeners: new Set<() => void>(),
  recheck: vi.fn()
}));

vi.mock("@/lib/auth/client-session", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    tab.listeners.add(listener);
    return () => tab.listeners.delete(listener);
  };
  return {
    loadClientSession: tab.recheck,
    useClientSession: () => useSyncExternalStore(subscribe, () => tab.session, () => tab.session)
  };
});
vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));
vi.mock("@/lib/umami", () => ({ trackUmamiEvent: vi.fn() }));

const settle = () =>
  act(async () => {
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(10);
    else await new Promise<void>((resolve) => setTimeout(resolve, 10));
  });

async function setSession(session: FakeSession) {
  await act(async () => {
    tab.session = session;
    tab.listeners.forEach((listener) => listener());
  });
}

/** The account in the cookie, and what each account has saved on the server. */
let cookie: string | null = null;
let saved: Record<string, string[]> = {};
let writes: { userId: string | null; ids: string[] }[] = [];

/** What another tab's change does here: the identity drops first, then the server's answer lands. */
const checkSession = () => setSession({ status: "loading", signedIn: false, userId: null });
async function signInAs(userId: string | null) {
  cookie = userId;
  await setSession({ status: "ready", signedIn: Boolean(userId), userId });
  await settle();
}

/** A refused request, the session check after it, and the new account's own progress. */
async function settleSwitch() {
  await settle();
  await settle();
}

const fetcher = vi.fn();

/** The real routes refuse a request made for another account than the cookie's. */
const isOtherAccount = (init?: RequestInit) => new Headers(init?.headers).get(PROGRESS_ACCOUNT_HEADER) !== cookie;

async function progressServer(_url: RequestInfo | URL, init?: RequestInit) {
  const userId = cookie;
  if (!userId) return new Response("Unauthorized", { status: 401 });
  if (isOtherAccount(init)) return new Response("Account changed", { status: 409 });
  if (init?.method === "PUT") {
    const ids = JSON.parse(String(init.body)).checkedIds as string[];
    writes.push({ userId, ids });
    saved[userId] = ids;
  }
  return Response.json({ checkedIds: saved[userId] ?? [] });
}

type Server = (url: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** Holds back every read. The server has already answered, so the answer can be old by the time it lands. */
function holdReads() {
  const server = fetcher.getMockImplementation() as Server;
  const waiting: (() => void)[] = [];
  fetcher.mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    const answer = await server(url, init);
    if (!init?.method) await new Promise<void>((resolve) => waiting.push(resolve));
    return answer;
  });
  return async () => {
    fetcher.mockImplementation(server);
    waiting.splice(0).forEach((resolve) => resolve());
    await settle();
  };
}

/** Every read fails until the returned function runs. That one also waits for the next try. */
function failReads() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const server = fetcher.getMockImplementation() as Server;
  fetcher.mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) =>
    init?.method ? server(url, init) : new Response("Unavailable", { status: 500 })
  );
  return async () => {
    fetcher.mockImplementation(server);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await settle();
  };
}

let unmount: (() => Promise<void>) | null = null;

async function mount(element: ReactElement) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  unmount = async () => {
    await act(async () => root.unmount());
    container.remove();
  };
  await settle();
  return container;
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  tab.session = { status: "loading", signedIn: false, userId: null };
  cookie = null;
  saved = {};
  writes = [];
  tab.recheck.mockReset();
  tab.recheck.mockImplementation(async () => {
    tab.session = { status: "ready", signedIn: Boolean(cookie), userId: cookie };
    tab.listeners.forEach((listener) => listener());
  });
  fetcher.mockReset();
  fetcher.mockImplementation(progressServer);
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(async () => {
  await unmount?.();
  unmount = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("checklist board", () => {
  const items = [
    { id: "section", section_code: "1", title: "Start", description: null, is_required: true },
    ...["one", "two", "three"].map((id, index) => ({
      id,
      section_code: `1.0.${index + 1}`,
      title: id,
      description: null,
      is_required: true
    }))
  ];
  const ticked = (board: HTMLElement) =>
    [...board.querySelectorAll<HTMLInputElement>("input:checked")].map((input) => input.id.replace("checklist-task-", ""));
  const tick = (board: HTMLElement, id: string) =>
    act(async () => board.querySelector<HTMLInputElement>(`#checklist-task-${id}`)!.click());

  it("does not save one account's ticks to the next", async () => {
    saved = { player: ["one"], sibling: ["two"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await signInAs("player");
    expect(ticked(board)).toEqual(["one"]);

    await checkSession();
    await tick(board, "three");
    await signInAs("sibling");
    expect(ticked(board)).toEqual(["two"]);
    expect(writes).toEqual([]);
  });

  it("does not put an account's ticks in the browser after a sign-out", async () => {
    saved = { player: ["one"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await signInAs("player");
    await checkSession();
    await tick(board, "three");
    await signInAs(null);
    expect(ticked(board)).toEqual([]);
    expect(window.localStorage.getItem("checklist:sample")).toBeNull();
  });

  it("keeps a tick made during the check when the account is still the same", async () => {
    saved = { player: ["one"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await signInAs("player");
    await checkSession();
    await tick(board, "three");
    await signInAs("player");
    expect(ticked(board)).toEqual(["one", "three"]);
    expect(writes).toEqual([{ userId: "player", ids: ["one", "three"] }]);
  });

  it("saves nothing when the cookie changed before this tab heard about it", async () => {
    saved = { player: ["one"], sibling: ["two"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await signInAs("player");

    cookie = "sibling";
    await tick(board, "three");
    await settleSwitch();
    expect(writes).toEqual([]);
    expect(tab.session.userId).toBe("sibling");
    expect(ticked(board)).toEqual(["two"]);
  });

  it("adds ticks made before the saved ones arrive instead of replacing them", async () => {
    saved = { player: ["one", "two"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    const release = holdReads();
    await tick(board, "three");
    await signInAs("player");
    expect(ticked(board)).toEqual(["three"]);
    expect(writes).toEqual([]);

    await release();
    expect(ticked(board)).toEqual(["one", "two", "three"]);
    expect(writes).toEqual([{ userId: "player", ids: ["one", "two", "three"] }]);
  });

  it("restores unconfirmed ticks after leaving during a read", async () => {
    saved = { player: ["one"] };
    const release = holdReads();
    await signInAs("player");
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await tick(board, "three");
    await unmount?.();
    await release();
    const next = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    expect(ticked(next)).toEqual(["one", "three"]);
    expect(saved.player).toEqual(["one", "three"]);
  });

  it("keeps a tick removed while the saved ones load again", async () => {
    saved = { player: ["one", "two"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await signInAs("player");
    const release = holdReads();
    await checkSession();
    await signInAs("player");
    await tick(board, "one");
    await release();
    expect(ticked(board)).toEqual(["two"]);
    expect(writes).toEqual([{ userId: "player", ids: ["two"] }]);
  });

  it("gives each account only its own ticks when the account changes during a read", async () => {
    saved = { player: ["one"], sibling: ["two"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    const release = holdReads();
    await signInAs("player");
    await tick(board, "three");
    await checkSession();
    await signInAs("sibling");
    await tick(board, "one");
    await release();
    expect(ticked(board)).toEqual(["one", "two"]);
    expect(writes).toEqual([{ userId: "sibling", ids: ["two", "one"] }]);
  });

  it("saves nothing after a failed read until a later one works", async () => {
    saved = { player: ["one"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    const recover = failReads();
    await signInAs("player");
    await tick(board, "three");
    await settle();
    expect(ticked(board)).toEqual(["three"]);
    expect(writes).toEqual([]);

    await recover();
    expect(ticked(board)).toEqual(["one", "three"]);
    expect(writes).toEqual([{ userId: "player", ids: ["one", "three"] }]);
  });

  it("keeps a tick whose save is still running when the saved ones load again", async () => {
    saved = { player: ["one"] };
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await signInAs("player");
    let finishSave!: () => void;
    const gate = new Promise<void>((resolve) => { finishSave = resolve; });
    fetcher.mockImplementationOnce(async (url: RequestInfo | URL, init?: RequestInit) => {
      await gate;
      return progressServer(url, init);
    });
    await tick(board, "three");
    await checkSession();
    await signInAs("player");
    expect(ticked(board)).toEqual(["one", "three"]);
    finishSave();
    await settle();
    expect(ticked(board)).toEqual(["one", "three"]);
    expect(saved.player).toEqual(["one", "three"]);
  });

  it("saves a signed-out tick in the browser while the session is checked", async () => {
    window.localStorage.setItem("checklist:sample", JSON.stringify(["one"]));
    const board = await mount(createElement(ChecklistBoard, { slug: "sample", items }));
    await tick(board, "two");
    await signInAs(null);
    expect(ticked(board)).toEqual(["one", "two"]);

    await checkSession();
    await tick(board, "three");
    expect(JSON.parse(window.localStorage.getItem("checklist:sample")!)).toEqual(["one", "two", "three"]);
    await signInAs(null);
    expect(ticked(board)).toEqual(["one", "two", "three"]);
  });
});

describe("collection checklist", () => {
  let progress: CollectionChecklistProgressState;
  function Collection() {
    progress = useCollectionChecklistProgress({
      code: "swords",
      endpoint: "/api/test/progress",
      requestKey: "code",
      storageKeyPrefix: "test-collection:"
    });
    return null;
  }
  const checked = () => [...progress.checked].sort();
  const toggle = (id: string) => act(async () => progress.toggle(id));

  it("restores a reset after leaving during a read", async () => {
    saved = { player: ["blade"] };
    await signInAs("player");
    const release = holdReads();
    await mount(createElement(Collection));
    await act(async () => progress.reset());
    await unmount?.();
    await release();
    await mount(createElement(Collection));
    expect(checked()).toEqual([]);
    expect(saved.player).toEqual([]);
  });

  it("does not merge one account's browser copy into the next", async () => {
    saved = { sibling: ["axe"] };
    await mount(createElement(Collection));
    await signInAs("player");
    await toggle("blade");

    await checkSession();
    await signInAs("sibling");
    expect(checked()).toEqual(["axe"]);
    expect(saved).toEqual({ player: ["blade"], sibling: ["axe"] });

    await checkSession();
    await signInAs("player");
    expect(checked()).toEqual(["blade"]);
  });

  it("drops a tick made during the check when the account changed", async () => {
    saved = { player: ["blade"], sibling: ["axe"] };
    await mount(createElement(Collection));
    await signInAs("player");
    await checkSession();
    await toggle("bow");
    await signInAs("sibling");
    expect(checked()).toEqual(["axe"]);
    expect(writes).toEqual([]);
  });

  it("keeps the browser copy away from another account after a page load", async () => {
    await mount(createElement(Collection));
    await signInAs("player");
    await toggle("blade");
    await unmount?.();

    await checkSession();
    writes = [];
    await mount(createElement(Collection));
    await signInAs("sibling");
    expect(checked()).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("saves nothing when the cookie changed before this tab heard about it", async () => {
    saved = { player: ["blade"], sibling: ["axe"] };
    await mount(createElement(Collection));
    await signInAs("player");

    cookie = "sibling";
    await toggle("bow");
    await settleSwitch();
    expect(writes).toEqual([]);
    expect(checked()).toEqual(["axe"]);
  });

  it("does not load the new cookie's progress for the old account", async () => {
    saved = { sibling: ["axe"] };
    tab.recheck.mockResolvedValue(undefined);
    await mount(createElement(Collection));
    cookie = "sibling";
    await setSession({ status: "ready", signedIn: true, userId: "player" });
    await settle();
    expect(tab.recheck).toHaveBeenCalledTimes(1);
    expect(checked()).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("still gives signed-out progress to the first account that signs in", async () => {
    await mount(createElement(Collection));
    await signInAs(null);
    await toggle("blade");
    await checkSession();
    await signInAs("player");
    expect(saved).toEqual({ player: ["blade"] });

    await checkSession();
    await signInAs("sibling");
    expect(saved).toEqual({ player: ["blade"] });
  });

  const STORAGE_KEY = "test-collection:swords";
  const browserCopy = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");

  it("merges ticks and removals made while the saved ones load", async () => {
    saved = { player: ["axe", "blade"] };
    await mount(createElement(Collection));
    await signInAs("player");
    const release = holdReads();
    await checkSession();
    await toggle("axe");
    await signInAs("player");
    await toggle("bow");
    expect(writes).toEqual([]);
    await release();
    expect(checked()).toEqual(["blade", "bow"]);
    expect(writes).toEqual([{ userId: "player", ids: ["blade", "bow"] }]);
  });

  it("keeps a reset made while the saved ones load", async () => {
    saved = { player: ["axe", "blade"] };
    await mount(createElement(Collection));
    const release = holdReads();
    await signInAs("player");
    await act(async () => progress.reset());
    await toggle("bow");
    await release();
    expect(checked()).toEqual(["bow"]);
    expect(writes).toEqual([{ userId: "player", ids: ["bow"] }]);
  });

  it("gives each account only its own ticks when the account changes during a read", async () => {
    saved = { player: ["blade"], sibling: ["axe"] };
    await mount(createElement(Collection));
    const release = holdReads();
    await signInAs("player");
    await toggle("bow");
    await checkSession();
    await signInAs("sibling");
    await toggle("club");
    await release();
    expect(checked()).toEqual(["axe", "club"]);
    expect(writes).toEqual([{ userId: "sibling", ids: ["axe", "club"] }]);
  });

  it("does not put early clicks in another account's browser copy", async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(["blade"]));
    window.localStorage.setItem(`${STORAGE_KEY}:owner`, "player");
    saved = { sibling: ["axe", "blade"] };
    await mount(createElement(Collection));
    await toggle("bow");
    // This removes the other account's tick, so it says nothing about the sibling's own one.
    await toggle("blade");
    expect(browserCopy()).toEqual(["blade"]);

    await signInAs("sibling");
    expect(checked()).toEqual(["axe", "blade", "bow"]);
    expect(writes).toEqual([{ userId: "sibling", ids: ["axe", "blade", "bow"] }]);
  });

  it("does not erase an account's saved ticks with a reset of the signed-out ones", async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(["blade"]));
    saved = { player: ["axe"] };
    await mount(createElement(Collection));
    await act(async () => progress.reset());
    await toggle("bow");
    await signInAs("player");
    expect(checked()).toEqual(["axe", "bow"]);
    expect(writes).toEqual([{ userId: "player", ids: ["axe", "bow"] }]);
  });

  it("saves nothing after a failed read until a later one works", async () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(["blade"]));
    saved = { player: ["axe"] };
    await mount(createElement(Collection));
    const recover = failReads();
    await signInAs("player");
    await toggle("bow");
    await settle();
    expect(checked()).toEqual(["blade", "bow"]);
    expect(browserCopy()).toEqual(["blade", "bow"]);
    expect(writes).toEqual([]);

    await recover();
    expect(checked()).toEqual(["axe", "blade", "bow"]);
    expect(writes).toEqual([{ userId: "player", ids: ["axe", "blade", "bow"] }]);
  });

  it("saves an unowned tick in the browser before the session is known", async () => {
    await mount(createElement(Collection));
    await toggle("blade");
    expect(browserCopy()).toEqual(["blade"]);
    await signInAs(null);
    expect(checked()).toEqual(["blade"]);
  });
});

describe("checklist progress index", () => {
  it("ignores a late answer for the previous account", async () => {
    let respond!: (response: Response) => void;
    fetcher.mockImplementationOnce(() => new Promise<Response>((resolve) => { respond = resolve; }));
    fetcher.mockImplementation(async () => Response.json({ progress: [{ slug: "sample", checkedCount: 5 }] }));
    let state: ReturnType<typeof useChecklistProgressIndex> | null = null;
    function Card({ userId }: { userId: string }) {
      state = useChecklistProgressIndex(userId);
      return null;
    }

    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => root.render(createElement(Card, { userId: "player" })));
    await act(async () => root.render(createElement(Card, { userId: "sibling" })));
    await settle();
    expect(state).toEqual({ status: "ready", userId: "sibling", counts: { sample: 5 } });

    respond(Response.json({ progress: [{ slug: "sample", checkedCount: 1 }] }));
    await settle();
    expect(state).toEqual({ status: "ready", userId: "sibling", counts: { sample: 5 } });
    await act(async () => root.unmount());
  });
});

describe("used codes", () => {
  const codes = ["ALPHA", "BETA"].map((code) => ({
    id: code,
    code_page_id: "page",
    code,
    status: "active" as const,
    rewards_text: null,
    level_requirement: null,
    is_new: false,
    posted_online: true,
    first_seen_at: "2026-01-01T00:00:00Z",
    last_seen_at: "2026-01-01T00:00:00Z"
  }));
  const card = () =>
    createElement(ActiveCodes, {
      codes,
      gameName: "Sample",
      gameSlug: "sample",
      lastUpdatedLabel: "today",
      lastCheckedLabel: "today",
      nowMs: Date.parse("2026-12-15T00:00:00Z")
    });
  const usedOnScreen = (page: HTMLElement) =>
    [...page.querySelectorAll('button[aria-label^="Uncheck code"]')].map((button) =>
      button.getAttribute("aria-label")!.replace("Uncheck code ", "")
    );
  async function press(page: HTMLElement, label: string) {
    await act(async () => page.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    await settle();
  }
  const browserCopy = () => JSON.parse(window.localStorage.getItem("code-progress:sample") ?? "null");
  const writeText = vi.fn<(text: string) => Promise<undefined>>();

  beforeEach(() => {
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    fetcher.mockImplementation(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const userId = cookie;
      if (!userId) return new Response("Unauthorized", { status: 401 });
      if (isOtherAccount(init)) return new Response("Account changed", { status: 409 });
      if (init?.method) {
        const body = JSON.parse(String(init.body)) as { usedCodes?: string[]; code: string; used: boolean };
        const others = (saved[userId] ?? []).filter((code) => code !== body.code);
        saved[userId] = body.usedCodes ?? (body.used ? [...others, body.code] : others);
        writes.push({ userId, ids: saved[userId] });
      }
      return Response.json({ usedCodes: saved[userId] ?? [] });
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("ignores a save that answers after the account changed", async () => {
    saved = { player: ["ALPHA", "BETA"], sibling: [] };
    const server = fetcher.getMockImplementation() as Server;
    let respond!: (response: Response) => void;
    fetcher.mockImplementation((url: RequestInfo | URL, init?: RequestInit) =>
      init?.method === "PATCH" ? new Promise<Response>((resolve) => { respond = resolve; }) : server(url, init)
    );
    const page = await mount(card());
    await signInAs("player");
    expect(usedOnScreen(page)).toEqual(["ALPHA", "BETA"]);
    await press(page, "Uncheck code ALPHA");
    expect(usedOnScreen(page)).toEqual(["BETA"]);

    await checkSession();
    await signInAs("sibling");
    expect(usedOnScreen(page)).toEqual([]);

    respond(Response.json({ usedCodes: ["BETA"] }));
    await settle();
    expect(usedOnScreen(page)).toEqual([]);
    expect(browserCopy()).toEqual([]);
  });

  it("saves a code copied while the session is checked", async () => {
    saved = { player: ["ALPHA"] };
    const page = await mount(card());
    await signInAs("player");
    await checkSession();
    await press(page, "Copy code BETA");
    expect(writeText).toHaveBeenCalledWith("BETA");
    expect(usedOnScreen(page)).toEqual(["ALPHA", "BETA"]);
    expect(writes).toEqual([]);

    await signInAs("player");
    expect(usedOnScreen(page)).toEqual(["ALPHA", "BETA"]);
    expect(writes).toEqual([{ userId: "player", ids: ["ALPHA", "BETA"] }]);
  });

  it("keeps a copy made during a read across navigation", async () => {
    saved = { player: ["ALPHA"] };
    const page = await mount(card());
    await signInAs("player");
    const release = holdReads();
    await checkSession();
    await signInAs("player");
    await press(page, "Copy code BETA");
    await unmount?.();
    await release();
    const next = await mount(card());
    expect(usedOnScreen(next)).toEqual(["ALPHA", "BETA"]);
    expect(saved.player).toEqual(["ALPHA", "BETA"]);
  });

  it("merges codes copied and unchecked while the saved ones load", async () => {
    saved = { player: ["ALPHA"] };
    const page = await mount(card());
    await signInAs("player");
    const release = holdReads();
    await checkSession();
    await signInAs("player");
    await press(page, "Copy code BETA");
    await press(page, "Uncheck code ALPHA");
    await release();
    expect(usedOnScreen(page)).toEqual(["BETA"]);
    expect(writes).toEqual([{ userId: "player", ids: ["BETA"] }]);
  });

  it("still copies, but does not mark the code for the next account", async () => {
    saved = { player: ["ALPHA"], sibling: [] };
    const page = await mount(card());
    await signInAs("player");
    await checkSession();
    await press(page, "Copy code BETA");
    await signInAs("sibling");
    expect(writeText).toHaveBeenCalledWith("BETA");
    expect(usedOnScreen(page)).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("does not mark a code for the next account when the copy finishes after the change", async () => {
    saved = { player: [], sibling: [] };
    let finishCopy!: () => void;
    writeText.mockImplementationOnce(() => new Promise<undefined>((resolve) => { finishCopy = () => resolve(undefined); }));
    const page = await mount(card());
    await signInAs("player");
    await press(page, "Copy code BETA");
    await signInAs("sibling");
    finishCopy();
    await settle();
    expect(usedOnScreen(page)).toEqual([]);
    expect(writes).toEqual([]);
  });

  it("saves nothing after a failed read until a later one works", async () => {
    saved = { player: ["ALPHA"] };
    const page = await mount(card());
    const recover = failReads();
    await signInAs("player");
    await press(page, "Copy code BETA");
    await settle();
    expect(usedOnScreen(page)).toEqual(["BETA"]);
    expect(writes).toEqual([]);

    await recover();
    expect(usedOnScreen(page)).toEqual(["ALPHA", "BETA"]);
    expect(writes).toEqual([{ userId: "player", ids: ["ALPHA", "BETA"] }]);
  });

  it("saves a signed-out copy in the browser while the session is checked", async () => {
    const page = await mount(card());
    await signInAs(null);
    await checkSession();
    await press(page, "Copy code BETA");
    expect(browserCopy()).toEqual(["BETA"]);
    await signInAs(null);
    expect(usedOnScreen(page)).toEqual(["BETA"]);
  });
});

describe("used code requests", () => {
  it("name the account that acted", async () => {
    fetcher.mockImplementation(async () => Response.json({ usedCodes: [] }));
    await loadAccountCodeProgress("sample", "player");
    await saveAccountCodeProgress("sample", ["ALPHA"], "player");
    await updateAccountCodeProgress("sample", "ALPHA", true, "player");
    const accounts = fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get(PROGRESS_ACCOUNT_HEADER));
    expect(accounts).toEqual(["player", "player", "player"]);
  });

  it("ask who is signed in after a refusal", async () => {
    tab.recheck.mockResolvedValue(undefined);
    fetcher.mockImplementation(async () => new Response("Account changed", { status: 409 }));
    expect(await updateAccountCodeProgress("sample", "ALPHA", true, "player")).toBeNull();
    expect(tab.recheck).toHaveBeenCalledWith({ force: true });
  });
});

describe("quiz", () => {
  const questions = Object.fromEntries(
    ["easy", "medium", "hard"].map((level) => [
      level,
      [{
        id: level,
        question: `${level} question`,
        options: ["right", "wrong"].map((id) => ({ id, text: id })),
        correctOptionId: "right"
      }]
    ])
  ) as unknown as QuizData;
  const initialAttempt = QUIZ_DIFFICULTIES.map((difficulty) => ({ ...questions[difficulty][0], difficulty }));
  const quiz = () => createElement(QuizRunner, { quizCode: "sample", questions, initialAttempt });
  let results: { userId: string | null; score: number }[] = [];

  beforeEach(() => {
    results = [];
    fetcher.mockImplementation(async (_url: RequestInfo | URL, init?: RequestInit) => {
      if (!cookie) return new Response("Unauthorized", { status: 401 });
      if (isOtherAccount(init)) return new Response("Account changed", { status: 409 });
      if (init?.method === "PUT") results.push({ userId: cookie, score: JSON.parse(String(init.body)).score });
      return Response.json({ seenQuestionIds: [] });
    });
  });

  const press = (page: HTMLElement, label: string) =>
    act(async () => [...page.querySelectorAll("button")].find((button) => button.textContent?.endsWith(label))!.click());
  async function answer(page: HTMLElement, last = false) {
    await press(page, "right");
    await press(page, last ? "Finish" : "Next");
  }
  const heading = (page: HTMLElement) => page.querySelector("h2")?.textContent;

  it("saves a finished run to the account that played it", async () => {
    const page = await mount(quiz());
    await signInAs("player");
    await answer(page);
    await checkSession();
    expect(heading(page)).toBe("medium question");
    expect(page.querySelector("button")!.disabled).toBe(true);
    await signInAs("player");
    await answer(page);
    await answer(page, true);
    await settle();
    expect(page.textContent).toContain("3/3");
    expect(results).toEqual([{ userId: "player", score: 3 }]);
  });

  it("starts over for another account and keeps each unfinished run apart", async () => {
    const page = await mount(quiz());
    await signInAs("player");
    await answer(page);
    await answer(page);
    expect(heading(page)).toBe("hard question");

    await checkSession();
    await signInAs("sibling");
    expect(heading(page)).toBe("easy question");
    await answer(page);

    await signInAs("player");
    expect(heading(page)).toBe("hard question");
    await signInAs("sibling");
    expect(heading(page)).toBe("medium question");
    expect(results).toEqual([]);
  });

  it("does not give a finished score to the next account", async () => {
    const page = await mount(quiz());
    await signInAs("player");
    await answer(page);
    await answer(page);

    // The cookie changes before this tab hears about it.
    cookie = "sibling";
    await answer(page, true);
    await settleSwitch();
    expect(results).toEqual([]);
    expect(tab.session.userId).toBe("sibling");
    expect(heading(page)).toBe("easy question");
    expect(page.textContent).not.toContain("Final Score");
  });

  it("does not restore another account's run after a page load", async () => {
    const first = await mount(quiz());
    await signInAs("player");
    await answer(first);
    await unmount?.();

    await checkSession();
    const second = await mount(quiz());
    await signInAs("sibling");
    expect(heading(second)).toBe("easy question");
  });

  it("gives a signed-out run to the first account that signs in, once", async () => {
    const page = await mount(quiz());
    await signInAs(null);
    await answer(page);
    await signInAs("player");
    expect(heading(page)).toBe("medium question");
    await signInAs("sibling");
    expect(heading(page)).toBe("easy question");
  });

  it("ignores a saved run that does not say whose it is", async () => {
    window.localStorage.setItem("quiz:sample:state:v1", JSON.stringify({
      version: 1,
      attempt: QUIZ_DIFFICULTIES.map((id) => ({ id, difficulty: id, optionOrder: ["right", "wrong"] })),
      currentIndex: 1,
      answers: { easy: "right" },
      showSummary: false
    }));
    const page = await mount(quiz());
    await signInAs("player");
    expect(heading(page)).toBe("easy question");
  });
});
