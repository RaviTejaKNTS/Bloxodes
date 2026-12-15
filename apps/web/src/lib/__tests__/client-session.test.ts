// @vitest-environment jsdom
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SIGNED_OUT = { signedIn: false, userId: null, displayName: null, avatarUrl: null };
const SIGNED_IN = { signedIn: true, userId: "player", displayName: "Player", avatarUrl: "https://cdn.test/avatar" };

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

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T00:00:00Z"));
  window.sessionStorage.clear();
  window.localStorage.clear();
  fetcher.mockReset();
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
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
