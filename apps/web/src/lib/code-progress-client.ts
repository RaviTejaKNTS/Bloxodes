"use client";

import { useClientSession, type ClientSession } from "@/lib/auth/client-session";
import { fetchAccountProgress } from "@/lib/progress-account-client";

const PROGRESS_ENDPOINT = "/api/codes/progress";
const PROGRESS_OWNER_KEY = "code-progress-account-owner";

const MAX_USED_CODES = 1000;

function normalizeUsedCodes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const result: string[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_USED_CODES) break;
  }

  return result;
}

export function useCodeProgressSession(): ClientSession {
  return useClientSession();
}

export function getCodeProgressStorageKey(gameSlug: string) {
  return `code-progress:${gameSlug.trim().toLowerCase()}`;
}

export function getLegacyCodeProgressStorageKey(gameName: string) {
  const slug = gameName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "default";
  return `roblox-codes-checked-${slug}`;
}

function getCodeProgressMigrationStorageKey(userId: string, gameSlug: string) {
  return `code-progress-migrated:${userId.trim()}:${gameSlug.trim().toLowerCase()}`;
}

function ownerKey(gameSlug: string) {
  return `${PROGRESS_OWNER_KEY}:${gameSlug.trim().toLowerCase()}`;
}

function readOwner(gameSlug: string) {
  // Older versions used one owner for every game. Leave it intact for unmigrated games.
  return window.localStorage.getItem(ownerKey(gameSlug)) ?? window.localStorage.getItem(PROGRESS_OWNER_KEY);
}

export function canMigrateLocalCodeProgress(userId: string, gameSlug: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const owner = readOwner(gameSlug);
    return !owner || owner === userId;
  } catch {
    return false;
  }
}

export function claimLocalCodeProgressOwner(userId: string, gameSlug: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ownerKey(gameSlug), userId);
  } catch {
    // ignore storage errors
  }
}

export function prepareAnonymousCodeProgress(gameSlug: string) {
  if (typeof window === "undefined") return;
  try {
    const owner = readOwner(gameSlug);
    if (owner) {
      window.localStorage.removeItem(getCodeProgressMigrationStorageKey(owner, gameSlug));
    }
  } catch {
    // ignore storage errors
  }
}

export function hasMigratedLocalCodeProgress(userId: string, gameSlug: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(getCodeProgressMigrationStorageKey(userId, gameSlug)) === "1";
  } catch {
    return false;
  }
}

export function markLocalCodeProgressMigrated(userId: string, gameSlug: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getCodeProgressMigrationStorageKey(userId, gameSlug), "1");
  } catch {
    // ignore storage errors
  }
}

export function readLocalCodeProgress(gameSlug: string, gameName: string): string[] {
  if (typeof window === "undefined") return [];

  const keys = [getCodeProgressStorageKey(gameSlug), getLegacyCodeProgressStorageKey(gameName)];

  for (const key of keys) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      return normalizeUsedCodes(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
  }

  return [];
}

export function writeLocalCodeProgress(gameSlug: string, gameName: string, usedCodes: string[]) {
  if (typeof window === "undefined") return;

  const normalized = normalizeUsedCodes(usedCodes);

  try {
    window.localStorage.setItem(getCodeProgressStorageKey(gameSlug), JSON.stringify(normalized));
    window.localStorage.setItem(getLegacyCodeProgressStorageKey(gameName), JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
}

/** Null when the read failed. Never treat it as empty progress. */
export async function loadAccountCodeProgress(gameSlug: string, userId: string): Promise<string[] | null> {
  const trimmed = gameSlug.trim();
  if (!trimmed) return null;

  try {
    const res = await fetchAccountProgress(`${PROGRESS_ENDPOINT}?slug=${encodeURIComponent(trimmed)}`, userId);
    if (!res.ok) return null;
    const payload = await res.json();
    return Array.isArray(payload?.usedCodes) ? normalizeUsedCodes(payload.usedCodes) : null;
  } catch {
    return null;
  }
}

export async function saveAccountCodeProgress(
  gameSlug: string,
  usedCodes: string[],
  userId: string
): Promise<boolean> {
  const trimmed = gameSlug.trim();
  if (!trimmed) return false;

  try {
    const res = await fetchAccountProgress(PROGRESS_ENDPOINT, userId, {
      method: "PUT",
      body: JSON.stringify({
        slug: trimmed,
        usedCodes: normalizeUsedCodes(usedCodes)
      })
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function updateAccountCodeProgress(
  gameSlug: string,
  code: string,
  used: boolean,
  userId: string
): Promise<string[] | null> {
  const trimmedSlug = gameSlug.trim();
  const trimmedCode = code.trim();
  if (!trimmedSlug || !trimmedCode) return null;

  try {
    const res = await fetchAccountProgress(PROGRESS_ENDPOINT, userId, {
      method: "PATCH",
      body: JSON.stringify({
        slug: trimmedSlug,
        code: trimmedCode,
        used
      })
    });
    if (!res.ok) return null;
    const payload = await res.json();
    return Array.isArray(payload?.usedCodes) ? normalizeUsedCodes(payload.usedCodes) : null;
  } catch {
    return null;
  }
}
