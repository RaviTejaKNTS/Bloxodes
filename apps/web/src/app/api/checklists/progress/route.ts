import { validateGameChecklistProgress } from "@/lib/game-checklist-progress";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session-user";
import { supabaseAdmin } from "@/lib/supabase";
import { rejectOtherAccount } from "@/lib/progress-account";
import { isTrustedMutationOrigin } from "@/lib/security/request";

export const dynamic = "force-dynamic";
const privateJson = (body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) =>
  NextResponse.json(body, { ...init, headers: { ...init.headers, "Cache-Control": "private, no-store, max-age=0" } });

const MAX_CHECKED_IDS = 2000;

function normalizeSlug(value: string | null): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 200) return "";
  return trimmed;
}

function normalizeCheckedIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= MAX_CHECKED_IDS) break;
  }
  return result;
}

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();

    if (!user) {
      return privateJson({ error: "Unauthorized" }, { status: 401 });
    }
    const otherAccount = rejectOtherAccount(request, user.id);
    if (otherAccount) return otherAccount;

    const admin = supabaseAdmin();
    const url = new URL(request.url);
    const slug = normalizeSlug(url.searchParams.get("slug"));

    if (slug) {
      const invalid = await validateGameChecklistProgress(slug);
      if (invalid) return privateJson({ error: invalid.error }, { status: invalid.status });
      const { data, error } = await admin
        .from("user_checklist_progress")
        .select("checked_item_ids")
        .eq("user_id", user.id)
        .eq("checklist_slug", slug)
        .maybeSingle();

      if (error) {
        return privateJson({ error: "Unable to load checklist progress." }, { status: 500 });
      }

      const checkedIds = normalizeCheckedIds((data as { checked_item_ids?: unknown } | null)?.checked_item_ids);
      return privateJson(
        { checkedIds },
        { headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const { data, error } = await admin
      .from("user_checklist_progress")
      .select("checklist_slug, checked_item_ids")
      .eq("user_id", user.id);

    if (error) {
      return privateJson({ error: "Unable to load checklist progress." }, { status: 500 });
    }

    const progress = (data ?? []).map((row) => {
      const checkedIds = normalizeCheckedIds((row as { checked_item_ids?: unknown } | null)?.checked_item_ids);
      return {
        slug: typeof row?.checklist_slug === "string" ? row.checklist_slug : "",
        checkedCount: checkedIds.length
      };
    }).filter((entry) => entry.slug);

    return privateJson(
      { progress },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Failed to load checklist progress", error);
    return privateJson({ error: "Unable to load checklist progress." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    if (!isTrustedMutationOrigin(request)) {
      return privateJson({ error: "Invalid request origin." }, { status: 403 });
    }

    const user = await getSessionUser();

    if (!user) {
      return privateJson({ error: "Unauthorized" }, { status: 401 });
    }
    const otherAccount = rejectOtherAccount(request, user.id);
    if (otherAccount) return otherAccount;

    const admin = supabaseAdmin();
    const payload = await request.json().catch(() => ({}));
    const slug = normalizeSlug(payload?.slug ?? null);
    const checkedIds = normalizeCheckedIds(payload?.checkedIds);

    if (!slug) {
      return privateJson({ error: "Checklist slug is required." }, { status: 400 });
    }

    const rate = checkRateLimit({ key: `checklist-progress:${user.id}`, limit: 180, windowMs: 60000 });
    if (!rate.allowed) return privateJson({ error: "Please try again shortly." }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } });
    const invalid = await validateGameChecklistProgress(slug, checkedIds);
    if (invalid) return privateJson({ error: invalid.error }, { status: invalid.status });

    if (checkedIds.length === 0) {
      const { error } = await admin
        .from("user_checklist_progress")
        .delete()
        .eq("user_id", user.id)
        .eq("checklist_slug", slug);

      if (error) {
        return privateJson({ error: "Unable to clear checklist progress." }, { status: 500 });
      }

      return privateJson({ checkedIds: [] });
    }

    const { error } = await admin
      .from("user_checklist_progress")
      .upsert(
        {
          user_id: user.id,
          checklist_slug: slug,
          checked_item_ids: checkedIds
        },
        { onConflict: "user_id,checklist_slug" }
      );

    if (error) {
      return privateJson({ error: "Unable to save checklist progress." }, { status: 500 });
    }

    return privateJson({ checkedIds });
  } catch (error) {
    console.error("Failed to save checklist progress", error);
    return privateJson({ error: "Unable to save checklist progress." }, { status: 500 });
  }
}
