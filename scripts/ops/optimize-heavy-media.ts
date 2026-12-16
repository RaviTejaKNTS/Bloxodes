import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { wikiMediaKeyFromUrl, wikiMediaUrl } from "@/lib/wiki-media";
import { selectContentTarget } from "../shared/content-target-env";
import { fetchImageBytes } from "../shared/fetch-image-bytes";
import { formatPublishError, mapPublishConcurrent, readPublishQuery, requirePublishResponse, retryPublishNetwork } from "../shared/publish-network.mjs";
import { loadR2ClientConfig, R2Client } from "../shared/r2-client";
import { toMediaPublicUrl } from "../shared/storage-public-url";

// Re-encodes heavy cover images that are already live as smaller WebP files.
//
// It reads production and is a dry run unless --apply is passed. Stored objects are never changed
// or deleted: the smaller file gets a new key with its content hash, its public URL is checked, and
// only then does the row's cover_image move to it. The printed old URL is the way back.

const USAGE = `Usage: node --import tsx scripts/ops/optimize-heavy-media.ts [options]
  --scope wiki|articles|all  Covers to check (default all)
  --min-kb <number>          Skip images below this size (default 150)
  --limit <number>           Most images to process, heaviest first (default 25)
  --max-width <number>       Widest output (default 1200 for articles, 800 for wiki hubs)
  --quality <number>         WebP quality, 1-100 (default 80)
  --apply                    Upload the new files and update cover_image (requires --allow-prod)
  --allow-prod               Explicit confirmation to write to production storage and database`;

const MIN_SAVING = 0.25;
const ROWS_PER_READ = 1000;
const MAX_INPUT_PIXELS = 50_000_000;
const STORAGE_PATH = "/storage/v1/object/public/";
const IMMUTABLE_SECONDS = "31536000";

const SCOPES = {
  wiki: { table: "wiki_pages", event: "wiki", maxWidth: 800 },
  articles: { table: "articles", event: "article", maxWidth: 1200 }
} as const;

type Scope = keyof typeof SCOPES;
type CoverRow = { id: string; slug: string; cover_image: string };
type Cover = CoverRow & { scope: Scope; key: string; sourceUrl: string };
type HeavyCover = Cover & { bytes: number };
type Encoded = { body: Buffer; sha256: string; key: string; url: string; width: number; height: number };

function parseOptions(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      scope: { type: "string", default: "all" },
      "min-kb": { type: "string", default: "150" },
      limit: { type: "string", default: "25" },
      "max-width": { type: "string" },
      quality: { type: "string", default: "80" },
      apply: { type: "boolean", default: false },
      "allow-prod": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false }
    }
  });
  const integer = (name: string, value: string, min: number, max: number) => {
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new Error(`--${name} must be a whole number from ${min} to ${max}.`);
    return parsed;
  };
  if (values.scope !== "wiki" && values.scope !== "articles" && values.scope !== "all") throw new Error("--scope must be wiki, articles or all.");
  if (!values.help && values.apply && !values["allow-prod"]) {
    throw new Error("--apply writes directly to production R2/Storage and DB; pass --allow-prod to confirm.");
  }
  return {
    help: values.help,
    apply: values.apply,
    scopes: (values.scope === "all" ? ["wiki", "articles"] : [values.scope]) as Scope[],
    minBytes: integer("min-kb", values["min-kb"], 1, 100_000) * 1024,
    limit: integer("limit", values.limit, 1, 1000),
    maxWidth: values["max-width"] === undefined ? null : integer("max-width", values["max-width"], 320, 4000),
    quality: integer("quality", values.quality, 1, 100)
  };
}

function mediaBucket() {
  const bucket = process.env.SUPABASE_MEDIA_BUCKET?.trim();
  if (!bucket) throw new Error("SUPABASE_MEDIA_BUCKET is required for article covers.");
  return bucket;
}

/** The object behind a cover this script may replace, or null for any other image. */
function ownedObject(scope: Scope, coverUrl: string): { key: string; sourceUrl: string } | null {
  if (scope === "wiki") {
    const key = wikiMediaKeyFromUrl(coverUrl);
    return key && /^\d+\/hubs\/[^/?#]+$/.test(key) ? { key, sourceUrl: wikiMediaUrl(key) } : null;
  }
  const sourceUrl = toMediaPublicUrl(coverUrl);
  if (!sourceUrl || !URL.canParse(sourceUrl)) return null;
  const { origin, pathname } = new URL(sourceUrl);
  const prefix = `${STORAGE_PATH}${mediaBucket()}/`;
  if (origin !== "https://media.bloxodes.com" || !pathname.startsWith(`${prefix}articles/`)) return null;
  return { key: decodeURIComponent(pathname.slice(prefix.length)), sourceUrl };
}

async function loadCovers(db: ReturnType<typeof supabaseAdmin>, scope: Scope): Promise<Cover[]> {
  const rows: CoverRow[] = [];
  for (let from = 0; ; from += ROWS_PER_READ) {
    const { data } = await readPublishQuery(() => db.from(SCOPES[scope].table)
      .select("id,slug,cover_image")
      .eq("is_published", true)
      .not("cover_image", "is", null)
      .order("id", { ascending: true })
      .range(from, from + ROWS_PER_READ - 1));
    const page = (data ?? []) as CoverRow[];
    rows.push(...page);
    if (page.length < ROWS_PER_READ) break;
  }
  return rows.flatMap((row) => {
    const object = ownedObject(scope, row.cover_image);
    return object ? [{ ...row, scope, ...object }] : [];
  });
}

function headImage(url: string) {
  return retryPublishNetwork(async () => {
    const response = await fetch(url, {
      method: "HEAD",
      headers: { accept: "image/*", "accept-encoding": "identity" },
      signal: AbortSignal.timeout(30_000)
    });
    return requirePublishResponse(response, `HEAD ${url}`);
  });
}

/** Re-encode one cover, or say why it should stay as it is. */
async function encodeCover(cover: HeavyCover, maxWidth: number, quality: number): Promise<Encoded | { skip: string }> {
  const source = await fetchImageBytes(cover.sourceUrl);
  const metadata = await sharp(source, { failOn: "warning", limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  if (!metadata.format || !["png", "jpeg", "webp"].includes(metadata.format)) return { skip: `format ${metadata.format ?? "unknown"}` };
  if ((metadata.pages ?? 1) > 1) return { skip: "animated" };

  const { data: body, info } = await sharp(source, { failOn: "warning", limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality, effort: 6 })
    .toBuffer({ resolveWithObject: true });
  if (body.byteLength > source.byteLength * (1 - MIN_SAVING)) return { skip: `saves under ${MIN_SAVING * 100}%` };
  // A full decode of the result, so a broken file can never be published.
  await sharp(body, { failOn: "warning" }).stats();

  const fullHash = createHash("sha256").update(body).digest("hex");
  const key = `${cover.key.replace(/\.[^./]+$/, "")}-opt-${fullHash.slice(0, 12)}.webp`;
  const url = cover.scope === "wiki"
    ? wikiMediaUrl(key)
    : new URL(`${STORAGE_PATH}${mediaBucket()}/${key.split("/").map(encodeURIComponent).join("/")}`, cover.sourceUrl).toString();
  return { body, sha256: fullHash, key, url, width: info.width, height: info.height };
}

/** Add the new object create-only. Existing keys are never overwritten and must match the full SHA-256. */
async function uploadCover(db: ReturnType<typeof supabaseAdmin>, r2: R2Client | null, scope: Scope, encoded: Encoded) {
  if (scope === "wiki") {
    if (!r2) throw new Error("The R2 client is not configured.");
    await r2.createObjectIfAbsent({
      key: encoded.key,
      body: encoded.body,
      contentType: "image/webp",
      metadata: { width: encoded.width, height: encoded.height }
    });
    return;
  }
  let alreadyExisted = false;
  await retryPublishNetwork(async () => {
    const { error } = await db.storage.from(mediaBucket()).upload(encoded.key, encoded.body, {
      contentType: "image/webp",
      cacheControl: IMMUTABLE_SECONDS,
      upsert: false
    });
    if (!error) return;
    if (/already exists|duplicate/i.test(error.message)) {
      alreadyExisted = true;
      return;
    }
    throw error;
  });
  if (alreadyExisted) {
    const existingBytes = await fetchImageBytes(encoded.url);
    const existingHash = createHash("sha256").update(existingBytes).digest("hex");
    if (existingHash !== encoded.sha256) {
      throw new Error(`Existing storage object ${encoded.url} does not match expected SHA-256 ${encoded.sha256}. The row was not changed.`);
    }
  }
}

async function verifyUploaded(encoded: Encoded) {
  const response = await headImage(encoded.url);
  const type = response.headers.get("content-type")?.split(";")[0].trim();
  const length = Number(response.headers.get("content-length"));
  if (response.status !== 200 || type !== "image/webp" || length !== encoded.body.byteLength) {
    throw new Error(`Uploaded image check failed for ${encoded.url}: HTTP ${response.status}, type ${type ?? "missing"}, ${length} of ${encoded.body.byteLength} bytes. The row was not changed.`);
  }
}

async function updateCover(db: ReturnType<typeof supabaseAdmin>, cover: Cover, url: string) {
  // Matching the old value keeps a cover that someone changed during this run.
  const { data, error } = await db.from(SCOPES[cover.scope].table)
    .update({ cover_image: url })
    .eq("id", cover.id)
    .eq("cover_image", cover.cover_image)
    .select("cover_image");
  if (error) throw new Error(`Cover update failed for ${cover.scope}/${cover.slug}: ${formatPublishError(error)}`);
  if (data?.length !== 1) throw new Error(`Cover for ${cover.scope}/${cover.slug} changed during this run. The row was not changed.`);
  if (data[0].cover_image !== url) throw new Error(`Cover readback for ${cover.scope}/${cover.slug} differs from ${url}.`);
}

const kb = (bytes: number) => Math.round(bytes / 1024);

async function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }
  selectContentTarget("production");
  const db = supabaseAdmin();
  let r2: R2Client | null = null;
  if (options.apply && options.scopes.includes("wiki")) {
    const config = loadR2ClientConfig();
    if (config.bucket !== "bloxodes-wiki") throw new Error("WIKI_R2_BUCKET must be bloxodes-wiki.");
    r2 = new R2Client(config);
  }
  console.log(`${options.apply ? "Apply" : "Dry run"} against production: ${options.scopes.join(" and ")} covers of ${kb(options.minBytes)} KB or more.`);

  const failures: Array<{ scope: Scope; slug: string; error: string }> = [];
  const covers = (await Promise.all(options.scopes.map((scope) => loadCovers(db, scope)))).flat();
  const sized = await mapPublishConcurrent(covers, async (cover): Promise<HeavyCover | null> => {
    try {
      const length = Number((await headImage(cover.sourceUrl)).headers.get("content-length"));
      if (!length) throw new Error("The image has no content length.");
      return { ...cover, bytes: length };
    } catch (error) {
      failures.push({ scope: cover.scope, slug: cover.slug, error: formatPublishError(error) });
      return null;
    }
  }, { label: "check image sizes" });
  const heavy = sized.filter((cover): cover is HeavyCover => cover !== null && cover.bytes >= options.minBytes).sort((a, b) => b.bytes - a.bytes);
  const selected = heavy.slice(0, options.limit);
  console.log(`Checked ${covers.length} covers: ${heavy.length} are heavy, processing ${selected.length}.`);

  const changes: Array<{ scope: Scope; slug: string; old_url: string; new_url: string; old_kb: number; new_kb: number; saved: string }> = [];
  const skipped: Array<{ scope: Scope; slug: string; kb: number; reason: string }> = [];
  for (const cover of selected) {
    try {
      const encoded = await encodeCover(cover, options.maxWidth ?? SCOPES[cover.scope].maxWidth, options.quality);
      if ("skip" in encoded) {
        skipped.push({ scope: cover.scope, slug: cover.slug, kb: kb(cover.bytes), reason: encoded.skip });
        continue;
      }
      const change = {
        scope: cover.scope,
        slug: cover.slug,
        old_url: cover.cover_image,
        new_url: encoded.url,
        old_kb: kb(cover.bytes),
        new_kb: kb(encoded.body.byteLength),
        saved: `${Math.round((1 - encoded.body.byteLength / cover.bytes) * 100)}%`
      };
      if (options.apply) {
        await uploadCover(db, r2, cover.scope, encoded);
        await verifyUploaded(encoded);
        await updateCover(db, cover, encoded.url);
        // Logged one by one, so a run that stops early still leaves every old URL on record.
        console.log(`Updated ${JSON.stringify(change)}`);
      }
      changes.push(change);
    } catch (error) {
      failures.push({ scope: cover.scope, slug: cover.slug, error: formatPublishError(error) });
    }
  }

  if (changes.length) console.table(changes.map(({ scope, slug, old_kb, new_kb, saved }) => ({ scope, slug, old_kb, new_kb, saved })));
  if (skipped.length) console.table(skipped);
  const total = (key: "old_kb" | "new_kb") => changes.reduce((sum, change) => sum + change[key], 0);
  console.log(`${options.apply ? "Updated" : "Would update"} ${changes.length} covers: ${total("old_kb")} KB to ${total("new_kb")} KB.`);
  console.log(JSON.stringify({
    applied: options.apply,
    changes,
    failures,
    // The body for POST /api/revalidate. Database triggers queue the same events after an apply.
    revalidate: { type: "batch", events: changes.map(({ scope, slug }) => ({ type: SCOPES[scope].event, slug })) }
  }, null, 2));
  if (!options.apply && changes.length) {
    console.log("Nothing was changed. --apply also moves updated_at on each row, which pages and sitemaps show as the updated date.");
  }
  if (failures.length) {
    console.error(`${failures.length} covers failed. See "failures" above.`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(formatPublishError(error));
  process.exitCode = 1;
});
