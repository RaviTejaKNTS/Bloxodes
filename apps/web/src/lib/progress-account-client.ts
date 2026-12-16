"use client";

import { loadClientSession } from "@/lib/auth/client-session";
import { PROGRESS_ACCOUNT_HEADER } from "@/lib/progress-account";

// Two quick saves from this tab must reach the server in click order.
const pendingWrites = new Map<string, Promise<Response>>();

/**
 * A progress request for `userId`, the account on screen when the visitor acted.
 * The server answers 409 and changes nothing when the cookie belongs to another account.
 */
export async function fetchAccountProgress(
  url: string,
  userId: string | null,
  init: { method?: "PUT" | "PATCH"; body?: string } = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (userId) headers[PROGRESS_ACCOUNT_HEADER] = userId;
  const send = () => fetch(url, { ...init, credentials: "include", headers });
  const key = JSON.stringify([userId, url.split("?")[0]]);
  const previous = pendingWrites.get(key);
  const request = previous ? previous.then(send, send) : send();
  if (init.method) pendingWrites.set(key, request);
  let response: Response;
  try {
    response = await request;
  } finally {
    if (pendingWrites.get(key) === request) pendingWrites.delete(key);
  }
  // This tab shows the wrong account. Ask who is signed in, so the page switches.
  if (response.status === 409) void loadClientSession({ force: true });
  return response;
}
