"use server";

import { cookies } from "next/headers";
import { getSessionUser } from "@/lib/auth/session-user";
import { supabaseAdmin } from "@/lib/supabase";
import { THEME_COOKIE, type Theme, normalizeTheme } from "@/lib/theme";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function mergePreferences(
  existing: Record<string, unknown> | null | undefined,
  updates: Record<string, unknown>
) {
  return { ...(existing ?? {}), ...updates };
}

export async function updateThemePreference(nextTheme: Theme) {
  const theme = normalizeTheme(nextTheme) ?? "dark";
  const cookieStore = await cookies();
  // ThemeToggle writes document.cookie before invoking this action; skip redundant Set-Cookie
  // so Next.js doesn't force a full RSC re-render of the current page on every theme switch.
  if (cookieStore.get(THEME_COOKIE)?.value !== theme) {
    cookieStore.set(THEME_COOKIE, theme, { path: "/", maxAge: ONE_YEAR_SECONDS });
  }

  const user = await getSessionUser();

  if (!user) {
    return { stored: false };
  }

  const supabase = supabaseAdmin();
  const { data: appUser, error: fetchError } = await supabase
    .from("app_users")
    .select("preferences")
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError) {
    return { stored: false, error: fetchError.message };
  }

  const nextPreferences = mergePreferences(appUser?.preferences as Record<string, unknown> | null, {
    theme
  });

  const { error } = await supabase
    .from("app_users")
    .update({ preferences: nextPreferences })
    .eq("user_id", user.id);

  if (error) {
    return { stored: false, error: error.message };
  }

  return { stored: true };
}
