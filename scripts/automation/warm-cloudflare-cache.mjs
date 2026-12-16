const DEFAULT_CONCURRENCY = 8;
const DEFAULT_MAX_SITEMAPS = 200;
const DEFAULT_MAX_URLS = 5000;
const DEFAULT_REQUEST_TIMEOUT_MS = 20000;
const DEFAULT_REQUEST_DELAY_MS = 0;
const DEFAULT_RETRIES = 2;
const DEFAULT_WARM_MODE = "deploy";
const DEFAULT_RECENT_PER_SITEMAP = 30;

// post-deploy mode: a short warm of the busiest pages that can never hold up a deploy.
const POST_DEPLOY_DEFAULTS = { maxUrls: 50, concurrency: 6, retries: 1, maxDurationMs: 90000 };
const POST_DEPLOY_PRIORITY_PATHS = [
  "/",
  "/games/roblox",
  "/codes",
  "/wiki",
  "/articles",
  "/stats",
  "/stats/games",
  "/stats/creators",
  "/stats/items",
  "/stats/reports",
  "/catalog",
  "/catalog/free-roblox-items",
  "/catalog/roblox-items-and-bundles",
  "/catalog/roblox-music-ids",
  "/catalog/roblox-decal-ids",
  "/catalog/roblox-mesh-ids",
  "/catalog/roblox-dictionary",
  "/quizzes",
  "/checklists",
  "/tools",
  "/events"
];
const POST_DEPLOY_SITEMAPS = ["codes", "articles", "wiki", "catalog", "stats"];

const CODEBASE_BACKED_SITEMAPS = new Set(["wiki", "catalog", "tools"]);
const RECENT_DETAIL_SITEMAPS = new Set([
  "codes",
  "articles",
  "events",
  "stats",
  "puzzles",
  "quizzes",
  "checklists",
  "authors"
]);

function clampNumber(value, fallback, min, max) {
  if (value == null || String(value).trim() === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function normalizeAbsoluteUrl(value, base) {
  const url = new URL(value, base);
  if (!/^https?:$/i.test(url.protocol)) {
    throw new Error(`Unsupported URL protocol: ${url.protocol}`);
  }
  url.hash = "";
  return url.toString();
}

function decodeXml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'");
}

function extractTagValue(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"));
  const raw = match?.[1]?.trim();
  return raw ? decodeXml(raw) : null;
}

function extractLocValues(xml) {
  return Array.from(xml.matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi))
    .map((match) => match[1]?.trim())
    .filter(Boolean)
    .map(decodeXml);
}

function extractUrlSetEntries(xml) {
  const entries = Array.from(xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi))
    .map((match) => {
      const block = match[1] ?? "";
      const loc = extractTagValue(block, "loc");
      if (!loc) return null;
      return {
        loc,
        lastmod: extractTagValue(block, "lastmod")
      };
    })
    .filter(Boolean);

  if (entries.length) return entries;
  return extractLocValues(xml).map((loc) => ({ loc, lastmod: null }));
}

function sitemapNameFromUrl(url) {
  const pathname = new URL(url).pathname;
  const match = pathname.match(/\/sitemaps\/([^/.]+)\.xml$/i);
  if (match?.[1]) return match[1].toLowerCase();
  if (pathname === "/sitemap.xml") return "index";
  return "unknown";
}

function compareLastmodDesc(a, b) {
  const aTime = a.lastmod ? Date.parse(a.lastmod) : 0;
  const bTime = b.lastmod ? Date.parse(b.lastmod) : 0;
  return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
}

/** The normal request timeout, cut short when the run's deadline is closer. */
function requestTimeoutMs(deadline) {
  return Math.max(1, Math.min(DEFAULT_REQUEST_TIMEOUT_MS, deadline - Date.now()));
}

async function fetchText(url, deadline = Infinity) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs(deadline));

  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        accept: "application/xml,text/xml,text/html,application/xhtml+xml,*/*",
        "user-agent": "BloxodesCacheWarmup/1.0"
      },
      signal: controller.signal
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText} ${body.slice(0, 200)}`);
    }

    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function collectUrlsFromSitemaps({ sitemapUrl, siteOrigin, maxSitemaps, maxUrls }) {
  const root = new URL(siteOrigin);
  const queue = [normalizeAbsoluteUrl(sitemapUrl, siteOrigin)];
  const seenSitemaps = new Set();
  const pageEntries = new Map();

  while (queue.length) {
    const current = queue.shift();
    if (!current || seenSitemaps.has(current)) continue;
    if (seenSitemaps.size >= maxSitemaps) {
      throw new Error(`Sitemap crawl exceeded CACHE_WARM_MAX_SITEMAPS=${maxSitemaps}`);
    }

    seenSitemaps.add(current);
    console.log(`Sitemap ${seenSitemaps.size}: ${current}`);
    const xml = await fetchText(current);
    const locValues = extractLocValues(xml);
    if (!locValues.length) continue;

    if (/<\s*sitemapindex\b/i.test(xml)) {
      for (const loc of locValues) {
        let nested;
        try {
          nested = normalizeAbsoluteUrl(loc, current);
        } catch {
          continue;
        }
        if (new URL(nested).host !== root.host) continue;
        if (!seenSitemaps.has(nested)) queue.push(nested);
      }
      continue;
    }

    if (/<\s*urlset\b/i.test(xml)) {
      const sitemapName = sitemapNameFromUrl(current);
      for (const entry of extractUrlSetEntries(xml)) {
        let pageUrl;
        try {
          pageUrl = normalizeAbsoluteUrl(entry.loc, current);
        } catch {
          continue;
        }
        if (new URL(pageUrl).host !== root.host) continue;
        const existing = pageEntries.get(pageUrl);
        if (!existing || compareLastmodDesc(entry, existing) < 0) {
          pageEntries.set(pageUrl, {
            url: pageUrl,
            lastmod: entry.lastmod,
            sitemapUrl: current,
            sitemapName
          });
        }
        if (pageEntries.size >= maxUrls) {
          console.warn(`Reached CACHE_WARM_MAX_URLS=${maxUrls}; truncating warmup list.`);
          return {
            entries: Array.from(pageEntries.values()),
            sitemapUrls: Array.from(seenSitemaps),
            sitemapCount: seenSitemaps.size
          };
        }
      }
    }
  }

  return {
    entries: Array.from(pageEntries.values()),
    sitemapUrls: Array.from(seenSitemaps),
    sitemapCount: seenSitemaps.size
  };
}

function addSelectedUrl(selected, summary, url, reason) {
  if (!url || selected.has(url)) return;
  selected.set(url, reason);
  summary[reason] = (summary[reason] ?? 0) + 1;
}

function groupedEntriesBySitemap(entries) {
  const groups = new Map();
  for (const entry of entries) {
    const key = entry.sitemapName || "unknown";
    const group = groups.get(key) ?? [];
    group.push(entry);
    groups.set(key, group);
  }
  return groups;
}

function selectWarmupUrls({ discovered, normalizedSiteOrigin, sitemapUrl, mode, recentPerSitemap }) {
  if (mode === "full") {
    const urls = [
      sitemapUrl,
      ...discovered.sitemapUrls,
      ...discovered.entries.map((entry) => entry.url)
    ].filter((url, index, arr) => arr.indexOf(url) === index);
    return {
      urls,
      summary: {
        full: urls.length
      }
    };
  }

  const selected = new Map();
  const summary = {};
  const entriesBySitemap = groupedEntriesBySitemap(discovered.entries);
  const normalizedSitemapUrl = normalizeAbsoluteUrl(sitemapUrl, normalizedSiteOrigin);

  addSelectedUrl(selected, summary, normalizedSitemapUrl, "sitemap-index");

  for (const entry of entriesBySitemap.get("main") ?? []) {
    addSelectedUrl(selected, summary, entry.url, "main-index-and-legal");
  }

  for (const sitemapName of CODEBASE_BACKED_SITEMAPS) {
    for (const entry of entriesBySitemap.get(sitemapName) ?? []) {
      addSelectedUrl(selected, summary, entry.url, `all-${sitemapName}`);
    }
  }

  if (recentPerSitemap > 0) {
    for (const sitemapName of RECENT_DETAIL_SITEMAPS) {
      const recentEntries = [...(entriesBySitemap.get(sitemapName) ?? [])]
        .sort(compareLastmodDesc)
        .slice(0, recentPerSitemap);
      for (const entry of recentEntries) {
        addSelectedUrl(selected, summary, entry.url, `recent-${sitemapName}`);
      }
    }
  }

  for (const sitemap of discovered.sitemapUrls) {
    addSelectedUrl(selected, summary, sitemap, "sitemap-file");
  }

  if (!selected.has(`${normalizedSiteOrigin}/`)) {
    addSelectedUrl(selected, summary, `${normalizedSiteOrigin}/`, "home-fallback");
  }

  return {
    urls: Array.from(selected.keys()),
    summary
  };
}

/**
 * Core hubs first, then the most recently changed pages. Sitemaps take turns, because stats pages
 * change every hour and would otherwise take every remaining slot.
 */
async function selectPostDeployUrls({ normalizedSiteOrigin, maxUrls, deadline }) {
  const selected = new Map();
  const summary = {};
  for (const path of POST_DEPLOY_PRIORITY_PATHS.slice(0, maxUrls)) {
    addSelectedUrl(selected, summary, `${normalizedSiteOrigin}${path}`, "priority-hub");
  }
  if (selected.size >= maxUrls) return { urls: Array.from(selected.keys()), summary };

  const sitemaps = await Promise.all(POST_DEPLOY_SITEMAPS.map(async (name) => {
    const url = `${normalizedSiteOrigin}/sitemaps/${name}.xml`;
    try {
      const entries = extractUrlSetEntries(await fetchText(url, deadline)).sort(compareLastmodDesc);
      return { name, entries };
    } catch (error) {
      warn(`Skipping ${url}: ${error instanceof Error ? error.message : String(error)}`);
      return { name, entries: [] };
    }
  }));

  const longest = Math.max(...sitemaps.map(({ entries }) => entries.length));
  for (let index = 0; index < longest; index += 1) {
    for (const { name, entries } of sitemaps) {
      if (selected.size >= maxUrls) return { urls: Array.from(selected.keys()), summary };
      const url = entries[index] && sameOriginUrl(entries[index].loc, normalizedSiteOrigin);
      addSelectedUrl(selected, summary, url, `recent-${name}`);
    }
  }
  return { urls: Array.from(selected.keys()), summary };
}

function sameOriginUrl(loc, siteOrigin) {
  try {
    const url = normalizeAbsoluteUrl(loc, siteOrigin);
    return new URL(url).origin === siteOrigin ? url : null;
  } catch {
    return null;
  }
}

function warn(message) {
  // GitHub shows "::warning::" lines on the run page.
  console.warn(process.env.GITHUB_ACTIONS === "true" ? `::warning title=Cache warm::${message.replace(/\s+/g, " ")}` : `WARNING: ${message}`);
}

async function warmUrl(url, deadline) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs(deadline));
  const startedAt = Date.now();

  try {
    const res = await fetch(url, {
      redirect: "follow",
      headers: {
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "user-agent": "BloxodesCacheWarmup/1.0"
      },
      signal: controller.signal
    });

    await res.arrayBuffer();

    return {
      url,
      ok: res.ok,
      status: res.status,
      finalUrl: res.url,
      cfCacheStatus: res.headers.get("cf-cache-status"),
      nextCacheStatus: res.headers.get("x-nextjs-cache"),
      durationMs: Date.now() - startedAt
    };
  } catch (error) {
    return {
      url,
      ok: false,
      status: 0,
      error: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - startedAt
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function warmUrlWithRetries(url, retries, deadline) {
  let lastResult;
  let attempts = 0;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const result = await warmUrl(url, deadline);
    lastResult = result;
    attempts = attempt + 1;
    if (result.ok) {
      return {
        ...result,
        attempts
      };
    }

    if (attempt < retries) {
      const backoffMs = 250 * (attempt + 1);
      if (Date.now() + backoffMs >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, backoffMs));
    }
  }

  return {
    ...lastResult,
    attempts
  };
}

async function warmUrls(urls, { concurrency, requestDelayMs, retries, deadline }) {
  const results = [];
  let cursor = 0;

  async function worker() {
    while (Date.now() < deadline) {
      const index = cursor;
      cursor += 1;
      if (index >= urls.length) return;

      const url = urls[index];
      const result = await warmUrlWithRetries(url, retries, deadline);
      results[index] = result;

      const outcome = result.ok ? "OK" : "ERR";
      const attempts = result.attempts > 1 ? ` attempts=${result.attempts}` : "";
      console.log(
        `[${index + 1}/${urls.length}] ${outcome} ${result.status} ${result.durationMs}ms${attempts} ${result.cfCacheStatus ?? "-"} ${url}`
      );

      if (requestDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, requestDelayMs));
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, urls.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

const softFail = process.env.CACHE_WARM_SOFT_FAIL === "true";

function resolveWarmMode(value) {
  const mode = value?.trim().toLowerCase() || DEFAULT_WARM_MODE;
  return mode === "full" || mode === "post-deploy" ? mode : "deploy";
}

async function main() {
  const startedAt = Date.now();
  const siteOrigin = process.env.CACHE_WARM_SITE_URL?.trim() || process.env.PRODUCTION_SITE_URL?.trim();
  if (!siteOrigin) {
    throw new Error("CACHE_WARM_SITE_URL or PRODUCTION_SITE_URL is required.");
  }

  const normalizedSiteOrigin = new URL(siteOrigin).origin;
  const sitemapUrl =
    process.env.CACHE_WARM_SITEMAP_URL?.trim() || `${normalizedSiteOrigin.replace(/\/$/, "")}/sitemap.xml`;
  const mode = resolveWarmMode(process.env.CACHE_WARM_MODE);
  const postDeploy = mode === "post-deploy";
  const defaults = postDeploy
    ? POST_DEPLOY_DEFAULTS
    : { maxUrls: DEFAULT_MAX_URLS, concurrency: DEFAULT_CONCURRENCY, retries: DEFAULT_RETRIES };
  const concurrency = clampNumber(process.env.CACHE_WARM_CONCURRENCY, defaults.concurrency, 1, 32);
  const maxSitemaps = clampNumber(process.env.CACHE_WARM_MAX_SITEMAPS, DEFAULT_MAX_SITEMAPS, 1, 10000);
  const maxUrls = clampNumber(process.env.CACHE_WARM_MAX_URLS, defaults.maxUrls, 1, 50000);
  const requestDelayMs = clampNumber(process.env.CACHE_WARM_REQUEST_DELAY_MS, DEFAULT_REQUEST_DELAY_MS, 0, 5000);
  const retries = clampNumber(process.env.CACHE_WARM_RETRIES, defaults.retries, 0, 5);
  const dryRun = process.env.CACHE_WARM_DRY_RUN === "true";
  const recentPerSitemap = clampNumber(
    process.env.CACHE_WARM_RECENT_PER_SITEMAP,
    DEFAULT_RECENT_PER_SITEMAP,
    0,
    1000
  );
  // Only post-deploy mode has a time budget.
  const maxDurationMs = postDeploy
    ? clampNumber(process.env.CACHE_WARM_MAX_DURATION_MS, defaults.maxDurationMs, 1000, 600000)
    : Infinity;
  const deadline = startedAt + maxDurationMs;

  console.log(`Warmup site origin: ${normalizedSiteOrigin}`);
  if (!postDeploy) console.log(`Warmup sitemap: ${sitemapUrl}`);
  console.log(`Warmup mode: ${mode}`);
  console.log(`Concurrency: ${concurrency}`);
  if (!postDeploy) console.log(`Max sitemaps: ${maxSitemaps}`);
  console.log(`Max urls: ${maxUrls}`);
  if (postDeploy) console.log(`Time budget: ${maxDurationMs}ms`);
  else console.log(`Recent urls per DB-backed sitemap: ${recentPerSitemap}`);
  console.log(`Retries: ${retries}`);
  console.log(`Dry run: ${dryRun ? "true" : "false"}`);

  let selection;
  if (postDeploy) {
    selection = await selectPostDeployUrls({ normalizedSiteOrigin, maxUrls, deadline });
  } else {
    const discovered = await collectUrlsFromSitemaps({
      sitemapUrl,
      siteOrigin: normalizedSiteOrigin,
      maxSitemaps,
      maxUrls
    });
    console.log(`Discovered ${discovered.entries.length} page URLs from ${discovered.sitemapCount} sitemap files.`);
    selection = selectWarmupUrls({
      discovered,
      normalizedSiteOrigin,
      sitemapUrl,
      mode,
      recentPerSitemap
    });
  }

  const summary = Object.entries(selection.summary)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([reason, count]) => `${reason}=${count}`)
    .join(", ");
  console.log(`Warmup selection: ${summary}`);
  console.log(`Warming ${selection.urls.length} URLs.`);

  if (dryRun) {
    for (const url of selection.urls) {
      console.log(`[dry-run] ${url}`);
    }
    return;
  }

  const results = (await warmUrls(selection.urls, { concurrency, requestDelayMs, retries, deadline })).filter(Boolean);

  const notReached = selection.urls.length - results.length;
  if (notReached) warn(`Stopped at the ${maxDurationMs}ms time budget with ${notReached} URLs not requested.`);

  const okCount = results.filter((result) => result?.ok).length;
  const failed = results.filter((result) => result && !result.ok);
  const averageMs =
    results.length > 0
      ? Math.round(results.reduce((sum, result) => sum + (result?.durationMs ?? 0), 0) / results.length)
      : 0;

  console.log(`Warmup finished: ${okCount}/${results.length} succeeded, avg ${averageMs}ms.`);

  if (failed.length) {
    console.error("Warmup failures:");
    for (const item of failed.slice(0, 20)) {
      console.error(`- ${item.url} :: ${item.status || item.error}`);
    }
    reportFailure(`${failed.length} of ${results.length} URLs failed to warm.`);
  }
}

/** With CACHE_WARM_SOFT_FAIL=true a failed warm is a warning, so it can't fail a deploy that is already live. */
function reportFailure(message) {
  if (softFail) warn(message);
  else process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  reportFailure("The cache warm stopped early. The site still works; pages fill the cache as visitors open them.");
});
