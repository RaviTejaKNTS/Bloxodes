"use client";

import { useEffect, useSyncExternalStore } from "react";

export type ClientSession = {
  status: "loading" | "ready";
  signedIn: boolean;
  userId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

const ENDPOINT = "/api/account/avatar";
// When any tab last saw a sign-in or sign-out. Older answers in memory no longer count.
// This is only a time: no answer is ever stored, so every page load asks the server.
const SESSION_CHANGED_KEY = "bloxodes-session-changed-at";
// Written and removed at once. Only the `storage` event it fires in the other open tabs matters.
const SESSION_MESSAGE_KEY = "bloxodes-session-message";
// Catches sign-ins that never touch a Bloxodes page in this browser, such as the extension's.
const SIGNED_OUT_MAX_AGE_MS = 30 * 60 * 1000;
const SIGNED_IN_MAX_AGE_MS = 60 * 1000;
// Coming back to a tab fires several events. An answer this fresh covers all of them.
const RECHECK_GAP_MS = 1000;

const EMPTY = { signedIn: false, userId: null, displayName: null, avatarUrl: null } as const;
const LOADING: ClientSession = { status: "loading", ...EMPTY };
const SIGNED_OUT: ClientSession = { status: "ready", ...EMPTY };

let session = LOADING;
let checkedAt = 0;
let inflight: Promise<ClientSession> | null = null;
let generation = 0;
// The account in the last certain answer on this page. Undefined until there is one.
let lastUserId: string | null | undefined;
// The account another tab reported while this tab was still waiting for its first answer.
let reportedUserId: string | null | undefined;
// This tab is asking because another tab said so. It must not tell the other tabs back.
let prompted = false;
// The visitor went off to sign in or out, and the other tabs have to check again once that is done.
let leaving = false;
const listeners = new Set<() => void>();

/** With `userId`: the account a tab just got from the server. Without it: the session is changing, ask again. */
type SessionMessage = { userId?: string | null };

function readSessionChangedAt(): number {
  try {
    return Number(window.localStorage.getItem(SESSION_CHANGED_KEY)) || 0;
  } catch {
    return 0;
  }
}

function markSessionChanged(time: number) {
  try {
    window.localStorage.setItem(SESSION_CHANGED_KEY, String(time));
  } catch {
    // Storage can be blocked. Other tabs then rely on the age limits.
  }
}

function tellOtherTabs(message: SessionMessage) {
  try {
    window.localStorage.setItem(SESSION_MESSAGE_KEY, JSON.stringify(message));
    window.localStorage.removeItem(SESSION_MESSAGE_KEY);
  } catch {
    // Storage can be blocked. Other tabs then check when the visitor comes back to them.
  }
}

export function announceSessionChange() {
  markSessionChanged(Date.now());
  tellOtherTabs({});
}

function setSession(next: ClientSession, time: number) {
  session = next;
  checkedAt = time;
  listeners.forEach((listener) => listener());
}

function isCurrent() {
  if (session.status !== "ready" || !checkedAt) return false;
  const maxAge = session.signedIn ? SIGNED_IN_MAX_AGE_MS : SIGNED_OUT_MAX_AGE_MS;
  return Date.now() - checkedAt < maxAge && checkedAt >= readSessionChangedAt();
}

/** Tells the other tabs about a different account, unless one of them already knows. */
function recordAccount(userId: string | null, now: number) {
  if (!prompted && userId !== lastUserId && userId !== reportedUserId) {
    // A signed-out first answer is the normal visit, not a change.
    if (userId || lastUserId !== undefined) markSessionChanged(now);
    tellOtherTabs({ userId });
  }
  lastUserId = userId;
}

async function requestSession(startedAt: number): Promise<ClientSession> {
  try {
    const response = await fetch(ENDPOINT, { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error(`Session check failed with ${response.status}.`);
    const payload = (await response.json()) as Partial<ClientSession> & { uncertain?: boolean };
    // The session changed while this request ran. Its answer may be for the old account.
    if (startedAt !== generation) return inflight ?? session;

    const now = Date.now();
    const userId = payload.signedIn === true && typeof payload.userId === "string" ? payload.userId : null;
    if (!payload.uncertain) {
      if (reportedUserId !== undefined && reportedUserId !== userId) {
        // Another tab got a different account while this request ran. Ask once more.
        reportedUserId = undefined;
        return requestSession(startedAt);
      }
      recordAccount(userId, now);
    }
    reportedUserId = undefined;
    prompted = false;

    if (payload.signedIn === true) {
      setSession(
        {
          status: "ready",
          signedIn: true,
          userId,
          displayName: payload.displayName ?? null,
          avatarUrl: payload.avatarUrl ?? null
        },
        now
      );
    } else {
      setSession(SIGNED_OUT, payload.uncertain ? 0 : now);
    }
  } catch {
    if (startedAt !== generation) return inflight ?? session;
    reportedUserId = undefined;
    prompted = false;
    // Keep a known session. Otherwise show signed out, and ask again next time.
    if (session.status !== "ready") setSession(SIGNED_OUT, 0);
  }
  return session;
}

/**
 * The visitor's session. Every caller on the page shares one request and one
 * in-memory answer. `force` always asks the server.
 */
export function loadClientSession({ force = false }: { force?: boolean } = {}): Promise<ClientSession> {
  if (inflight) return inflight;
  if (!force && isCurrent()) return Promise.resolve(session);

  const request = requestSession(generation).finally(() => {
    if (inflight === request) inflight = null;
  });
  inflight = request;
  return request;
}

/** Drops the answer and ignores any request still running, so the next caller asks the server. */
function expireSession() {
  generation += 1;
  inflight = null;
  checkedAt = 0;
  reportedUserId = undefined;
}

/** Call when the visitor leaves to sign in or out. The next page and every other tab ask the server again. */
export function forgetClientSession() {
  expireSession();
  leaving = true;
  announceSessionChange();
}

/** The sign-in or sign-out that `forgetClientSession` announced has had its time on the server. */
function finishLeaving() {
  if (!leaving) return;
  leaving = false;
  announceSessionChange();
}

function handleStorage(event: StorageEvent) {
  if (event.key !== SESSION_MESSAGE_KEY || !event.newValue) return;
  let message: SessionMessage;
  try {
    message = JSON.parse(event.newValue) ?? {};
  } catch {
    return;
  }

  if (message.userId !== undefined) {
    if (session.status === "loading") {
      // Compare with the answer on its way instead of starting another request.
      if (inflight) reportedUserId = message.userId;
      return;
    }
    if (session.userId === message.userId) {
      // Another tab just confirmed this account with the server.
      if (checkedAt) checkedAt = Date.now();
      return;
    }
  }

  // The account on screen may be gone. Drop it now, along with any request still running.
  expireSession();
  prompted = true;
  setSession(LOADING, 0);
  // A hidden tab asks when the visitor comes back to it.
  if (document.visibilityState !== "hidden") void loadClientSession();
}

/** The visitor came back to this tab. A signed-in answer is always checked, quietly, in case a change was missed. */
function handleReturn() {
  if (document.visibilityState === "hidden") return;
  if (isCurrent() && Date.now() - checkedAt < RECHECK_GAP_MS) return;
  void loadClientSession({ force: session.signedIn });
}

function handlePageShow(event: PageTransitionEvent) {
  // A page restored by the back button was frozen: it missed every message, and its request may be dead.
  if (!event.persisted) return;
  expireSession();
  setSession(LOADING, 0);
  handleReturn();
}

function startWatching() {
  window.addEventListener("storage", handleStorage);
  window.addEventListener("focus", handleReturn);
  window.addEventListener("pageshow", handlePageShow);
  window.addEventListener("pagehide", finishLeaving);
  document.addEventListener("visibilitychange", handleReturn);
}

function stopWatching() {
  window.removeEventListener("storage", handleStorage);
  window.removeEventListener("focus", handleReturn);
  window.removeEventListener("pageshow", handlePageShow);
  window.removeEventListener("pagehide", finishLeaving);
  document.removeEventListener("visibilitychange", handleReturn);
}

function subscribe(listener: () => void) {
  if (!listeners.size) startWatching();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    stopWatching();
    // The whole shell was replaced, as it is between the site and the login or account pages.
    // Sign-in and sign-out happen there, so start over instead of showing the old answer.
    expireSession();
    session = LOADING;
    finishLeaving();
  };
}

const getSnapshot = () => session;
const getServerSnapshot = () => LOADING;

/** The shared session. `status` is "loading" until the first answer. */
export function useClientSession(): ClientSession {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    void loadClientSession();
  }, []);

  return current;
}
