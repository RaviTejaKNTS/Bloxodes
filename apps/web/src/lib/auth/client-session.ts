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
// When any tab last saw a sign-in or sign-out. Older signed-out answers in memory no longer count.
// This is only a time: no answer is ever stored, so every page load asks the server.
const SESSION_CHANGED_KEY = "bloxodes-session-changed-at";
// Catches sign-ins that never touch a Bloxodes page in this browser, such as the extension's.
const SIGNED_OUT_MAX_AGE_MS = 30 * 60 * 1000;
const SIGNED_IN_MAX_AGE_MS = 60 * 1000;

const EMPTY = { signedIn: false, userId: null, displayName: null, avatarUrl: null } as const;
const LOADING: ClientSession = { status: "loading", ...EMPTY };
const SIGNED_OUT: ClientSession = { status: "ready", ...EMPTY };

let session = LOADING;
let checkedAt = 0;
let inflight: Promise<ClientSession> | null = null;
let generation = 0;
const listeners = new Set<() => void>();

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

function setSession(next: ClientSession, time: number) {
  session = next;
  checkedAt = time;
  listeners.forEach((listener) => listener());
}

function isCurrent() {
  if (session.status !== "ready" || !checkedAt) return false;
  const age = Date.now() - checkedAt;
  return session.signedIn ? age < SIGNED_IN_MAX_AGE_MS : checkedAt > readSessionChangedAt() && age < SIGNED_OUT_MAX_AGE_MS;
}

async function requestSession(startedAt: number): Promise<ClientSession> {
  try {
    const response = await fetch(ENDPOINT, { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error(`Session check failed with ${response.status}.`);
    const payload = (await response.json()) as Partial<ClientSession> & { uncertain?: boolean };
    if (startedAt !== generation) return session;

    const now = Date.now();
    if (payload.signedIn === true) {
      if (!session.signedIn) markSessionChanged(now);
      setSession(
        {
          status: "ready",
          signedIn: true,
          userId: typeof payload.userId === "string" ? payload.userId : null,
          displayName: payload.displayName ?? null,
          avatarUrl: payload.avatarUrl ?? null
        },
        now
      );
    } else {
      setSession(SIGNED_OUT, payload.uncertain ? 0 : now);
    }
  } catch {
    // Keep a known session. Otherwise show signed out, and ask again next time.
    if (startedAt === generation && session.status !== "ready") setSession(SIGNED_OUT, 0);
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
}

/** Call when the visitor leaves to sign in or out. The next page asks the server again. */
export function forgetClientSession() {
  expireSession();
  markSessionChanged(Date.now());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    // The whole shell was replaced, as it is between the site and the login or account pages.
    // Sign-in and sign-out happen there, so start over instead of showing the old answer.
    expireSession();
    session = LOADING;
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
