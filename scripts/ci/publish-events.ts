import "../shared/load-env";
import { readFile } from "node:fs/promises";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { rewriteLegacyWikiMediaUrlsDeep } from "@/lib/wiki-media";
import { isProductionSupabaseUrl } from "../shared/supabase-target";
import { assertProductionPublication } from "./publication-guard";

type EventsFinal = {
  universe_id: number;
  slug: string;
  title: string;
  seo_title?: string | null;
  meta_description: string;
  content_md: string;
  is_published?: boolean;
};

function isEventsFinal(value: unknown): value is EventsFinal {
  const candidate = value as Partial<EventsFinal>;
  return Boolean(candidate?.slug && candidate.title && candidate.meta_description && candidate.content_md && candidate.universe_id);
}

async function readEntry(file: string) {
  // Older files may carry the retired media.bloxodes.com/wiki route; store the R2 custom domain.
  const row = rewriteLegacyWikiMediaUrlsDeep(JSON.parse(await readFile(file, "utf8")) as unknown);
  if (!isEventsFinal(row)) throw new Error("Expected an events final.");
  return { row, slug: row.slug.trim().toLowerCase(), title: row.title.trim() };
}

async function upsertEntry({ row, slug, title }: Awaited<ReturnType<typeof readEntry>>) {
  if (isProductionSupabaseUrl(process.env.SUPABASE_URL)) assertProductionPublication();
  const { error } = await supabaseAdmin().from("events_pages").upsert({
    universe_id: row.universe_id,
    slug,
    title,
    seo_title: row.seo_title ?? title,
    meta_description: row.meta_description.trim(),
    content_md: row.content_md.trim(),
    is_published: row.is_published ?? true,
    published_at: row.is_published === false ? null : new Date().toISOString(),
  }, { onConflict: "slug" });
  if (error) throw new Error(`Failed to upsert events page ${slug}: ${error.message}`);
}

async function main() {
const args = process.argv.slice(2);
const file = args[args.indexOf("--file") + 1];
if (!file) throw new Error("Select an exact events final.");
const entry = await readEntry(file);
const { data: existing, error } = await supabaseAdmin().from("events_pages").select("slug").eq("universe_id",entry.row.universe_id).maybeSingle();
if (error || existing && existing.slug !== entry.slug) throw new Error("Events identity readback mismatch.");
if (!args.includes("--apply")) console.log(`Validated selected events page ${entry.slug}.`);
else {
  await upsertEntry(entry);
  const { data, error } = await supabaseAdmin().from("events_pages").select("slug,title,content_md,is_published").eq("universe_id", entry.row.universe_id).single();
  if (error || data.slug !== entry.slug || data.title !== entry.title || data.content_md !== entry.row.content_md || data.is_published !== (entry.row.is_published ?? true)) throw new Error("Events publication readback failed.");
}

}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
