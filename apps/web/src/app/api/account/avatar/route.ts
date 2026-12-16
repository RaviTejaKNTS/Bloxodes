import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { APP_SESSION_COOKIE } from "@/lib/auth/app-session";
import { getSessionUser } from "@/lib/auth/session-user";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store, max-age=0" };
const signedOut = { signedIn: false, userId: null, avatarUrl: null, displayName: null };

export async function GET() {
  if (!(await cookies()).get(APP_SESSION_COOKIE)?.value) {
    return NextResponse.json(signedOut, { headers });
  }

  const user = await getSessionUser();
  if (!user) {
    // The session may have ended, or the database read may have failed.
    // `uncertain` stops the browser from remembering this answer.
    return NextResponse.json({ ...signedOut, uncertain: true }, { headers });
  }

  return NextResponse.json(
    {
      signedIn: true,
      userId: user.id,
      avatarUrl: user.roblox_avatar_url ?? null,
      displayName: user.roblox_display_name ?? user.roblox_username ?? null
    },
    { headers }
  );
}
