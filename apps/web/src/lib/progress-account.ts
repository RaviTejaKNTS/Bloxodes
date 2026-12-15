/** The account a progress request is meant for. The cookie can already belong to another one. */
export const PROGRESS_ACCOUNT_HEADER = "x-progress-account";

/**
 * Stops a request made for another account than the verified `userId`. Returns null when it may go on.
 * Older clients don't send the header, so they work as before.
 */
export function rejectOtherAccount(request: Request, userId: string): Response | null {
  const expected = request.headers.get(PROGRESS_ACCOUNT_HEADER);
  if (expected === null || expected === userId) return null;
  return Response.json(
    { error: "Your account changed. Reload the page." },
    { status: 409, headers: { "Cache-Control": "private, no-store, max-age=0" } }
  );
}
