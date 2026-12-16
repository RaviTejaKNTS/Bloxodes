"use client";

import { useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { useClientSession, type ClientSession } from "@/lib/auth/client-session";
import { fetchAccountProgress } from "@/lib/progress-account-client";
import { loadUntilAnswered, ProgressEdits } from "@/lib/progress-edits";

export type CollectionChecklistSessionState = Pick<ClientSession, "status" | "userId">;

export type CollectionChecklistProgressOptions = {
  code: string;
  endpoint: string;
  requestKey: string;
  storageKeyPrefix: string;
  eventName?: string;
  analyticsPrefix?: string;
  normalizeId?: (value: string) => string;
};

export type CollectionChecklistProgressState = {
  session: CollectionChecklistSessionState;
  checked: Set<string>;
  toggle: (id: string) => void;
  reset: () => void;
};

const MAX_CHECKED_IDS = 2000;

function normalizeIds(value: unknown, normalizeId: (value: string) => string): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const normalized = normalizeId(entry.trim());
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= MAX_CHECKED_IDS) break;
  }
  return result;
}

function defaultNormalizeId(value: string): string {
  return value.trim();
}

function storageKey(options: CollectionChecklistProgressOptions): string {
  return `${options.storageKeyPrefix}${options.code.trim().toLowerCase()}`;
}

function readLocal(options: CollectionChecklistProgressOptions): string[] {
  if (typeof window === "undefined") return [];
  const normalizeId = options.normalizeId ?? defaultNormalizeId;
  try {
    const raw = window.localStorage.getItem(storageKey(options));
    return raw ? normalizeIds(JSON.parse(raw), normalizeId) : [];
  } catch {
    return [];
  }
}

function writeLocal(options: CollectionChecklistProgressOptions, ids: string[]) {
  if (typeof window === "undefined") return;
  const normalizeId = options.normalizeId ?? defaultNormalizeId;
  try {
    window.localStorage.setItem(storageKey(options), JSON.stringify(normalizeIds(ids, normalizeId)));
  } catch {
    // Browser storage can be disabled or full. In-memory state remains usable.
  }
}

function localOwnerKey(options: CollectionChecklistProgressOptions): string {
  return `${storageKey(options)}:owner`;
}

/**
 * Signed-in progress is also kept in the browser. Only its own account may merge it back.
 * Null for signed-out progress, and when storage is blocked and holds nobody's progress.
 */
function readLocalOwner(options: CollectionChecklistProgressOptions): string | null {
  try {
    return window.localStorage.getItem(localOwnerKey(options)) || null;
  } catch {
    return null;
  }
}

function claimLocal(options: CollectionChecklistProgressOptions, userId: string) {
  try {
    window.localStorage.setItem(localOwnerKey(options), userId);
  } catch {
    // Browser storage can be disabled or full.
  }
}

/** Null when the read failed or the browser is now signed in to another account. Never treat it as empty progress. */
async function loadRemote(options: CollectionChecklistProgressOptions, userId: string): Promise<string[] | null> {
  const normalizeId = options.normalizeId ?? defaultNormalizeId;
  try {
    const response = await fetchAccountProgress(
      `${options.endpoint}?${encodeURIComponent(options.requestKey)}=${encodeURIComponent(options.code)}`,
      userId
    );
    if (!response.ok) return null;
    const payload = await response.json();
    return Array.isArray(payload?.checkedIds) ? normalizeIds(payload.checkedIds, normalizeId) : null;
  } catch {
    return null;
  }
}

async function saveRemote(
  options: CollectionChecklistProgressOptions,
  ids: string[],
  userId: string
): Promise<boolean> {
  const normalizeId = options.normalizeId ?? defaultNormalizeId;
  try {
    const response = await fetchAccountProgress(options.endpoint, userId, {
      method: "PUT",
      body: JSON.stringify({
        [options.requestKey]: options.code,
        checkedIds: normalizeIds(ids, normalizeId)
      })
    });
    return response.ok;
  } catch {
    return false;
  }
}

function mergeIds(primary: string[], secondary: string[], normalizeId: (value: string) => string): string[] {
  return normalizeIds([...primary, ...secondary], normalizeId);
}

export function useCollectionChecklistProgress(
  options: CollectionChecklistProgressOptions
): CollectionChecklistProgressState {
  const session = useClientSession();
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [edits] = useState(() => new ProgressEdits());
  useEffect(() => () => edits.detach(), [edits]);
  const checkedRef = useRef(checked);
  // Whose progress is on screen: an account, null for signed out, undefined before the first answer.
  const progressOwnerRef = useRef<string | null | undefined>(undefined);
  // True once the owner's saved ticks are on screen. Until then changes wait in `edits`.
  const progressReadyRef = useRef(false);
  const normalizeId = options.normalizeId ?? defaultNormalizeId;

  const show = (ids: Iterable<string>) => {
    checkedRef.current = new Set(ids);
    setChecked(checkedRef.current);
  };

  const keepInBrowser = (userId: string) => {
    writeLocal(options, Array.from(checkedRef.current));
    claimLocal(options, userId);
  };

  /** Saves the full list on screen. Only call it when that list includes the account's saved ticks. */
  const saveToAccount = (userId: string) => {
    const mark = edits.mark();
    void saveRemote(options, Array.from(checkedRef.current), userId).then((saved) => {
      // A read that is running now may have missed this save. Keep the changes to put them on top of it.
      if (saved && progressReadyRef.current) edits.confirm(mark);
    });
  };

  useEffect(() => {
    edits.discard();
    progressOwnerRef.current = undefined;
    progressReadyRef.current = false;
    show(readLocal(options));
  }, [options.code, options.endpoint, options.requestKey, options.storageKeyPrefix]);

  useEffect(() => {
    progressReadyRef.current = false;
    if (session.status !== "ready") return;

    const { userId } = session;
    const previousOwner = progressOwnerRef.current;
    progressOwnerRef.current = userId;
    // Another account took over. Never save the previous account's ticks to it.
    if (previousOwner !== undefined && previousOwner !== userId) edits.discard();

    if (!userId) {
      show(edits.applyTo(readLocal(options)));
      if (edits.waiting) writeLocal(options, Array.from(checkedRef.current));
      edits.discard();
      progressReadyRef.current = true;
      return;
    }

    const localOwner = readLocalOwner(options);
    // Until now the screen showed signed-out or another account's progress. Unticking that, or resetting it,
    // must not remove ticks this account has saved and the visitor has not seen yet.
    if (previousOwner === undefined && localOwner !== userId) edits.discardRemovals();
    edits.bind(userId, `collection:${options.endpoint}:${storageKey(options)}`);
    const localIds = !localOwner || localOwner === userId ? readLocal(options) : [];
    if (previousOwner !== userId) {
      show(edits.applyTo(localIds));
      if (edits.waiting) keepInBrowser(userId);
    }

    return loadUntilAnswered(
      () => loadRemote(options, userId),
      (remoteIds) => {
        const merged = mergeIds(remoteIds, localIds, normalizeId);
        show(edits.applyTo(merged));
        progressReadyRef.current = true;
        if (edits.waiting) {
          keepInBrowser(userId);
          saveToAccount(userId);
          return;
        }
        if (localIds.length) claimLocal(options, userId);
        if (localIds.length && merged.length !== remoteIds.length) saveToAccount(userId);
      }
    );
  }, [options.code, options.endpoint, options.requestKey, options.storageKeyPrefix, session.status, session.userId]);

  useEffect(() => {
    const key = storageKey(options);
    const handleStorage = (event: StorageEvent) => {
      // While the session is checked, the change can come from another account.
      if (session.status !== "ready" || session.userId || event.key !== key) return;
      show(readLocal(options));
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [options.code, options.storageKeyPrefix, session.status, session.userId]);

  /** Saves in the browser at once, so a quick navigation or reload cannot lose a click. */
  const persist = () => {
    const owner = progressOwnerRef.current;
    if (owner) {
      keepInBrowser(owner);
      if (progressReadyRef.current) saveToAccount(owner);
      return;
    }
    // Before the first session answer, an account's browser copy may not be this visitor's. The click waits.
    if (owner === undefined && readLocalOwner(options)) return;
    writeLocal(options, Array.from(checkedRef.current));
  };

  const toggle = (id: string) => {
    const normalized = normalizeId(id);
    if (!normalized) return;
    const next = new Set(checkedRef.current);
    const on = !next.has(normalized);
    if (on) next.add(normalized);
    else next.delete(normalized);
    show(next);
    if (progressOwnerRef.current !== null) edits.set(normalized, on);
    persist();
  };

  const reset = () => {
    show([]);
    if (progressOwnerRef.current !== null) edits.reset();
    persist();
  };

  return { session, checked, toggle, reset };
}

export function dispatchCollectionChecklistProgress(
  options: Pick<CollectionChecklistProgressOptions, "code" | "eventName">,
  checkedCount: number,
  totalCount: number
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(options.eventName ?? "collection-checklist-progress", {
      detail: { code: options.code, checkedCount, totalCount }
    })
  );
}

export function trackCollectionChecklistEvent(
  prefix: string | undefined,
  event: "item_toggle" | "progress_reset",
  payload: Record<string, string | number | boolean | null | undefined>
) {
  trackEvent(`${prefix ?? "collection"}_${event}`, payload);
}

export { normalizeIds as normalizeCollectionChecklistIds };
