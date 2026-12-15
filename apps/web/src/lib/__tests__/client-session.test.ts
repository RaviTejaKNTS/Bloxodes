// @vitest-environment jsdom
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SIGNED_OUT = { signedIn: false, userId: null, displayName: null, avatarUrl: null };
const SIGNED_IN = { signedIn: true, userId: "player", displayName: "Player", avatarUrl: "https://cdn.test/avatar" };

const SIBLING = { signedIn: true, userId: "sibling", displayName: "Sibling", avatarUrl: null };
const MESSAGE_KEY = "bloxodes-session-message";

const fetcher = vi.fn();
const answer = (payload: object) => fetcher.mockImplementation(async () => Response.json(payload));

type Page = typeof import("@/lib/auth/client-session");

/** A fresh module is a fresh page load. Storage stays, as it does in a real tab. */
async function openPage(): Promise<Page> {
  vi.resetModules();
  return import("@/lib/auth/client-session");
}

/** Lets the request and everything that renders after it finish. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 10)));

/** Mounts the public shell: several components on one page that all read the session. */
async function mountShell(page: Page) {
  const seen: string[] = [];
  function Consumer({ name }: { name: string }) {
    const session = page.useClientSession();
    const label = `${session.status}:${session.signedIn ? session.userId : "signed-out"}`;
    if (name === "account") seen.push(label);
    return createElement("p", null, label);
  }
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => {
    root.render(["account", "comments", "codes", "quiz"].map((name) => createElement(Consumer, { key: name, name })));
  });
  await settle();
  return {
    seen,
    labels: () => [...container.querySelectorAll("p")].map((node) => node.textContent),
    unmount: () => act(async () => root.unmount())
  };
}

/** Holds the next answer back until it is called. */
function holdNextAnswer() {
  let respond!: (payload: object) => void;
  fetcher.mockImplementationOnce(
    () => new Promise<Response>((resolve) => { respond = (payload) => resolve(Response.json(payload)); })
  );
  return (payload: object) => respond(payload);
}

/** What this tab gets when another tab writes the message. A tab never gets its own. */
const hear = (message: object) =>
  act(async () => {
    window.dispatchEvent(new StorageEvent("storage", { key: MESSAGE_KEY, newValue: JSON.stringify(message) }));
  });

/** Records what this tab tells the others. `deliver` gets each message as well. */
function recordMessages(deliver?: (message: object) => void) {
  const messages: object[] = [];
  const storage = Object.getPrototypeOf(window.localStorage) as Storage;
  const setItem = storage.setItem;
  vi.spyOn(storage, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
    setItem.call(this, key, value);
    if (key !== MESSAGE_KEY) return;
    messages.push(JSON.parse(value));
    deliver?.(JSON.parse(value));
  });
  return messages;
}

let visibility: DocumentVisibilityState = "visible";

/** Coming back to a tab fires both events. */
const comeBack = () =>
  act(async () => {
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });

beforeEach(() => {
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T00:00:00Z"));
  window.sessionStorage.clear();
  window.localStorage.clear();
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "visibilityState");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("shared client session", () => {
  it("shares one request between every caller on a page", async () => {
    answer(SIGNED_OUT);
    const page = await openPage();
    const results = await Promise.all([page.loadClientSession(), page.loadClientSession()]);
    expect(results.map((result) => result.status)).toEqual(["ready", "ready"]);
    expect(await page.loadClientSession()).toMatchObject({ status: "ready", signedIn: false, userId: null });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("makes one request for a page full of session readers", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    expect(shell.labels()).toEqual(Array(4).fill("ready:player"));
    expect(fetcher).toHaveBeenCalledTimes(1);
    await shell.unmount();
  });

  it("stores no signed-out answer, so a sign-in on the login page shows on the next page load", async () => {
    answer(SIGNED_OUT);
    const before = await mountShell(await openPage());
    expect(before.labels()[0]).toBe("ready:signed-out");
    expect(window.sessionStorage).toHaveLength(0);
    expect(window.localStorage).toHaveLength(0);

    // The plain login link never calls forgetClientSession.
    answer(SIGNED_IN);
    const after = await mountShell(await openPage());
    expect(after.labels()).toEqual(Array(4).fill("ready:player"));
    await before.unmount();
    await after.unmount();
  });

  it("starts over when the visitor goes through the login page without a page load", async () => {
    answer(SIGNED_OUT);
    const page = await openPage();
    const before = await mountShell(page);
    expect(before.labels()[0]).toBe("ready:signed-out");
    await before.unmount();

    answer(SIGNED_IN);
    const after = await mountShell(page);
    expect(after.labels()).toEqual(Array(4).fill("ready:player"));
    // The old signed-out answer never shows on the way back.
    expect(after.seen).not.toContain("ready:signed-out");
    expect(fetcher).toHaveBeenCalledTimes(2);
    await after.unmount();
  });

  it("ignores an answer that arrives after the shell is gone", async () => {
    let respond!: (response: Response) => void;
    fetcher.mockImplementationOnce(() => new Promise<Response>((resolve) => { respond = resolve; }));
    const page = await openPage();
    const before = await mountShell(page);
    expect(before.labels()[0]).toBe("loading:signed-out");
    await before.unmount();

    answer(SIGNED_IN);
    const after = await mountShell(page);
    respond(Response.json(SIGNED_OUT));
    await settle();
    expect(after.labels()).toEqual(Array(4).fill("ready:player"));
    await after.unmount();
  });

  it("asks again on every page load when signed in and stores no account details", async () => {
    answer(SIGNED_IN);
    const first = await openPage();
    expect(await first.loadClientSession()).toEqual({ status: "ready", ...SIGNED_IN });
    await first.loadClientSession();
    expect(fetcher).toHaveBeenCalledTimes(1);

    await (await openPage()).loadClientSession();
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(JSON.stringify({ ...window.sessionStorage, ...window.localStorage })).not.toContain("player");
  });

  it("asks again after the visitor leaves to sign in", async () => {
    answer(SIGNED_OUT);
    const page = await openPage();
    await page.loadClientSession();
    page.forgetClientSession();

    answer(SIGNED_IN);
    expect(await page.loadClientSession()).toMatchObject({ signedIn: true });
  });

  it("drops a signed-out answer once another tab has signed in", async () => {
    answer(SIGNED_OUT);
    const firstTab = await openPage();
    await firstTab.loadClientSession();

    vi.advanceTimersByTime(1000);
    answer(SIGNED_IN);
    await (await openPage()).loadClientSession();

    expect(await firstTab.loadClientSession()).toMatchObject({ signedIn: true });
  });

  it("drops a signed-out answer after 30 minutes", async () => {
    answer(SIGNED_OUT);
    const page = await openPage();
    await page.loadClientSession();
    vi.advanceTimersByTime(30 * 60 * 1000);
    await page.loadClientSession();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("shows signed out after a failed check, then asks again", async () => {
    fetcher.mockRejectedValueOnce(new Error("offline"));
    const page = await openPage();
    expect(await page.loadClientSession()).toMatchObject({ status: "ready", signedIn: false });

    answer(SIGNED_IN);
    expect(await page.loadClientSession()).toMatchObject({ signedIn: true });
  });

  it("does not remember an uncertain signed-out answer", async () => {
    answer({ ...SIGNED_OUT, uncertain: true });
    const page = await openPage();
    expect(await page.loadClientSession()).toMatchObject({ status: "ready", signedIn: false });

    answer(SIGNED_IN);
    expect(await page.loadClientSession()).toMatchObject({ signedIn: true });
  });

  it("asks the server when forced and after signing out", async () => {
    answer(SIGNED_OUT);
    const page = await openPage();
    await page.loadClientSession();
    answer(SIGNED_IN);
    expect(await page.loadClientSession({ force: true })).toMatchObject({ signedIn: true });

    page.forgetClientSession();
    answer(SIGNED_OUT);
    expect(await page.loadClientSession()).toMatchObject({ signedIn: false });
    expect(fetcher).toHaveBeenCalledTimes(3);
  });
});

describe("session changes in another tab", () => {
  it("drops the account at once when another tab signs out", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    const respond = holdNextAnswer();

    await hear({});
    expect(shell.labels()).toEqual(Array(4).fill("loading:signed-out"));

    respond(SIGNED_OUT);
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:signed-out"));
    expect(fetcher).toHaveBeenCalledTimes(2);
    await shell.unmount();
  });

  it("switches account without showing the old one again, and tells nobody back", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    const messages = recordMessages();
    answer(SIBLING);
    await hear({ userId: "sibling" });
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:sibling"));
    expect(shell.seen.slice(shell.seen.indexOf("ready:player") + 1)).not.toContain("ready:player");
    expect(messages).toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(2);
    await shell.unmount();
  });

  it("does nothing when another tab reports the same account", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    await hear({ userId: "player" });
    await settle();
    expect(shell.seen).toEqual(["loading:signed-out", "ready:player"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await shell.unmount();
  });

  it("ignores a pending answer from before the change", async () => {
    const respondLate = holdNextAnswer();
    const shell = await mountShell(await openPage());
    answer(SIGNED_OUT);
    await hear({});
    await settle();
    respondLate(SIGNED_IN);
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:signed-out"));
    expect(shell.seen).not.toContain("ready:player");
    expect(fetcher).toHaveBeenCalledTimes(2);
    await shell.unmount();
  });

  it("asks once more when the pending answer disagrees with another tab", async () => {
    const respond = holdNextAnswer();
    const shell = await mountShell(await openPage());
    await hear({ userId: "sibling" });
    expect(fetcher).toHaveBeenCalledTimes(1);

    answer(SIBLING);
    respond(SIGNED_IN);
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:sibling"));
    expect(shell.seen).not.toContain("ready:player");
    expect(fetcher).toHaveBeenCalledTimes(2);
    await shell.unmount();
  });

  it("keeps the pending answer when it agrees with another tab", async () => {
    const messages = recordMessages();
    const respond = holdNextAnswer();
    const shell = await mountShell(await openPage());
    await hear({ userId: "player" });
    respond(SIGNED_IN);
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:player"));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(messages).toEqual([]);
    await shell.unmount();
  });

  it("waits to ask until a hidden tab is seen again", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    visibility = "hidden";
    answer(SIGNED_OUT);
    await hear({});
    await hear({});
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("loading:signed-out"));
    expect(fetcher).toHaveBeenCalledTimes(1);

    await comeBack();
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:signed-out"));
    expect(fetcher).toHaveBeenCalledTimes(2);
    await shell.unmount();
  });

  it("shows signed out when the check after a change fails, then asks again", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    fetcher.mockRejectedValueOnce(new Error("offline"));
    await hear({});
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:signed-out"));

    await comeBack();
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:player"));
    await shell.unmount();
  });

  it("tells the other tabs about an account once, and leaves nothing of it in storage", async () => {
    const messages = recordMessages();
    answer(SIGNED_IN);
    const page = await openPage();
    await page.loadClientSession();
    await page.loadClientSession({ force: true });
    expect(messages).toEqual([{ userId: "player" }]);
    expect(window.localStorage.getItem(MESSAGE_KEY)).toBeNull();
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("player");
  });

  it("tells the other tabs again once the sign-out is done", async () => {
    answer(SIGNED_IN);
    const page = await openPage();
    const shell = await mountShell(page);
    const messages = recordMessages();

    // The click comes before the server has ended the session.
    page.forgetClientSession();
    expect(messages).toEqual([{}]);
    window.dispatchEvent(new Event("pagehide"));
    expect(messages).toEqual([{}, {}]);
    window.dispatchEvent(new Event("pagehide"));
    expect(messages).toHaveLength(2);

    // A move to the login page without a page load replaces the shell instead.
    page.forgetClientSession();
    await shell.unmount();
    expect(messages).toHaveLength(4);
  });

  it("settles after one request per tab instead of passing messages around", async () => {
    const messages = recordMessages((message) => {
      setTimeout(() => {
        window.dispatchEvent(new StorageEvent("storage", { key: MESSAGE_KEY, newValue: JSON.stringify(message) }));
      }, 0);
    });
    answer(SIGNED_OUT);
    const firstPage = await openPage();
    const first = await mountShell(firstPage);
    const second = await mountShell(await openPage());
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    messages.length = 0;

    answer(SIGNED_IN);
    await act(async () => firstPage.forgetClientSession());
    for (let round = 0; round < 4; round += 1) await settle();
    expect(first.labels()).toEqual(Array(4).fill("ready:player"));
    expect(second.labels()).toEqual(Array(4).fill("ready:player"));
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(messages).toEqual([{}]);
    await first.unmount();
    await second.unmount();
    await settle();
  });
});

describe("coming back to a tab", () => {
  it("checks a signed-in answer once and quietly", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    vi.advanceTimersByTime(5000);
    await comeBack();
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:player"));
    expect(shell.seen.filter((label) => label.startsWith("loading"))).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(2);

    // A sign-out this tab never heard about.
    vi.advanceTimersByTime(5000);
    answer(SIGNED_OUT);
    await comeBack();
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:signed-out"));
    expect(fetcher).toHaveBeenCalledTimes(3);
    await shell.unmount();
  });

  it("does not ask again right after an answer, or while signed out and nothing changed", async () => {
    answer(SIGNED_IN);
    const signedIn = await mountShell(await openPage());
    await comeBack();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(1);
    await signedIn.unmount();

    answer(SIGNED_OUT);
    const signedOut = await mountShell(await openPage());
    vi.advanceTimersByTime(5 * 60 * 1000);
    await comeBack();
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    await signedOut.unmount();
  });

  it("asks again when the back button restores a frozen page", async () => {
    answer(SIGNED_IN);
    const page = await openPage();
    const shell = await mountShell(page);
    vi.advanceTimersByTime(5000);
    // The page froze with this request still running, so it never answers.
    holdNextAnswer();
    void page.loadClientSession({ force: true });
    answer(SIBLING);

    await act(async () => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: false })); });
    expect(fetcher).toHaveBeenCalledTimes(2);
    await act(async () => { window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })); });
    await settle();
    expect(shell.labels()).toEqual(Array(4).fill("ready:sibling"));
    expect(fetcher).toHaveBeenCalledTimes(3);
    await shell.unmount();
  });

  it("stops listening when the shell is gone", async () => {
    answer(SIGNED_IN);
    const shell = await mountShell(await openPage());
    await shell.unmount();
    vi.advanceTimersByTime(5000);
    await comeBack();
    await hear({});
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
