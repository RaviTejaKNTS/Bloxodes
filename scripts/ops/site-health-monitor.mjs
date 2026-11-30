// Every 5 minutes on homelab: check https://bloxodes.com/api/health and keep a
// GitHub issue open while the site or its stats pipeline is unhealthy.
// It also checks that Cloudflare never stores an error page (4xx/5xx) and keeps
// a separate issue open while it does, and that no Supabase or web container on
// the VPS is unhealthy or restarting.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

import { findOpenIncident, openIncident, resolveIncident } from "./github-incident.mjs";

const HEALTH_URL = process.env.SITE_HEALTH_URL || "https://bloxodes.com/api/health";
const KEY = "site-health";
// Two failed checks in a row (about 5 minutes) before opening, so one slow
// response doesn't open an issue.
const FAILURES_TO_OPEN = 2;
const stateDir = process.env.STATE_DIRECTORY || "/tmp";
const stateFile = path.join(stateDir, "site-health-failures");

const SITE_ORIGIN = process.env.SITE_ORIGIN || "https://bloxodes.com";
const ERROR_CACHE_KEY = "error-page-cache";
// Cloudflare statuses that mean the response came out of its cache.
const FROM_CACHE = new Set(["HIT", "STALE", "UPDATING", "REVALIDATED"]);

// Container health on the VPS, read over SSH with the homelab's deploy key.
// supabase-rest stayed "unhealthy" for 23 days in November 2026 without anyone
// noticing; see bloxodes-docs/data/supabase.md.
const CONTAINER_KEY = "container-health";
const VPS_TARGET = process.env.VPS_SSH_TARGET || "ravitejaknts@187.124.68.197";
const VPS_KEY = process.env.VPS_SSH_KEY || path.join(os.homedir(), ".ssh", "bloxodes_deploy_ed25519");
// Bloxodes containers only; the VPS also runs unrelated apps.
const WATCHED_CONTAINER = /^(supabase-|realtime-dev\.supabase-|bloxodes-web)/;
// Three bad checks in a row (at least 10 minutes) before opening, so a container
// that is restarting on purpose doesn't open an issue.
const CONTAINER_CHECKS_TO_OPEN = 3;
// Six failed SSH reads in a row (at least 25 minutes) fail the unit, so a broken
// key or a moved server shows on the dashboard instead of silently skipping.
const SSH_FAILURES_TO_FAIL = 6;
const containerStateFile = path.join(stateDir, "container-health.json");

async function checkHealth() {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(20_000), headers: { "cache-control": "no-cache" } });
    const detail = await response.json().catch(() => null);
    const healthy = response.status === 200 && detail?.ok === true && detail?.scope === "operational";
    return { healthy, status: response.status, detail };
  } catch (error) {
    return { healthy: false, status: null, detail: null, error: error instanceof Error ? error.message : String(error) };
  }
}

function summary(result) {
  const pipeline = result.detail?.checks?.statsPipeline ?? {};
  const failed = Array.isArray(pipeline.checks)
    ? pipeline.checks.filter((entry) => entry.status === "fail").map((entry) => entry.name).slice(0, 10)
    : [];
  return [
    `- Checked: ${new Date().toISOString()}`,
    `- HTTP: ${result.status ?? `no response (${result.error})`}`,
    `- Status: ${pipeline.status ?? result.detail?.status ?? "unknown"}`,
    `- Database: ${result.detail?.checks?.database?.ok === false ? `failing (${result.detail.checks.database.error ?? "no detail"})` : "ok"}`,
    failed.length ? `- Failed checks: ${failed.join(", ")}` : null,
    `- Health: ${HEALTH_URL}`
  ].filter(Boolean).join("\n");
}

// Requests made-up URLs twice each. Every public page uses the same Cloudflare
// cache rule, so if these 404s are served from cache, any real page's error
// would be too. `complete` is false when any request failed or didn't return
// an error status with a Cloudflare cache header, so an unreachable or
// unproxied site never closes the issue.
async function probeErrorPath(probePath) {
  const cached = [];
  let complete = true;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(`${SITE_ORIGIN}${probePath}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(15_000),
        headers: { "user-agent": "BloxodesSiteHealth/1.0" }
      });
      await response.arrayBuffer().catch(() => null);
      const cacheStatus = (response.headers.get("cf-cache-status") || "").toUpperCase();
      // Without a Cloudflare cache header nothing was verified.
      if (response.status < 400 || !cacheStatus) complete = false;
      else if (FROM_CACHE.has(cacheStatus)) {
        cached.push(`${probePath} returned ${response.status} with cf-cache-status ${cacheStatus} on request ${attempt}`);
      }
    } catch {
      complete = false;
    }
    if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  return { cached, complete };
}

async function checkErrorPageCache() {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const results = await Promise.all(
    [`/zz-error-cache-check-${id}`, `/wiki/zz-error-cache-check-${id}`].map(probeErrorPath)
  );
  return { cached: results.flatMap((result) => result.cached), complete: results.every((result) => result.complete) };
}

async function checkContainers() {
  try {
    const { stdout } = await promisify(execFile)("ssh", [
      "-i", VPS_KEY,
      "-o", "BatchMode=yes",
      "-o", "ConnectTimeout=15",
      "-o", "ServerAliveInterval=5",
      "-o", "ServerAliveCountMax=3",
      VPS_TARGET,
      "docker ps --format '{{.Names}}\t{{.State}}\t{{.Status}}'"
    ], { timeout: 45_000, encoding: "utf8" });
    const containers = stdout.split("\n").filter(Boolean).map((line) => {
      const [name, state, status] = line.split("\t");
      return { name, state, status };
    }).filter((container) => WATCHED_CONTAINER.test(container.name));
    const bad = containers.filter((container) => container.state === "restarting" || /\(unhealthy\)/.test(container.status));
    return { ok: true, watched: containers.length, bad };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message.split("\n")[0] : String(error) };
  }
}

const isCount = (value) => Number.isSafeInteger(value) && value >= 0;

function readContainerState() {
  try {
    const value = JSON.parse(fs.readFileSync(containerStateFile, "utf8"));
    const streaks = {};
    if (value.streaks && typeof value.streaks === "object" && !Array.isArray(value.streaks)) {
      for (const [name, count] of Object.entries(value.streaks)) if (isCount(count)) streaks[name] = count;
    }
    return {
      sshFailures: isCount(value.sshFailures) ? value.sshFailures : 0,
      streaks,
      reported: typeof value.reported === "string" ? value.reported : ""
    };
  } catch {
    return { sshFailures: 0, streaks: {}, reported: "" };
  }
}

function writeContainerState(state) {
  const temporary = `${containerStateFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(state));
  fs.renameSync(temporary, containerStateFile);
}

function readFailures() {
  const value = Number(fs.existsSync(stateFile) ? fs.readFileSync(stateFile, "utf8") : 0);
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

// Both checks hit the network first, in parallel, so a slow GitHub call in one
// incident block can't stop the other from running.
const [result, errorCache, containers] = await Promise.all([checkHealth(), checkErrorPageCache(), checkContainers()]);

function reportHealth() {
  if (result.healthy) {
    fs.writeFileSync(stateFile, "0");
    const resolved = resolveIncident({ key: KEY, body: `Recovered.\n\n${summary(result)}` });
    console.log(resolved ? `Healthy; closed issue #${resolved.number}.` : "Healthy.");
  } else {
    const failures = readFailures() + 1;
    fs.writeFileSync(stateFile, String(failures));
    if (failures < FAILURES_TO_OPEN && !findOpenIncident(KEY)) {
      console.log(`Unhealthy (${failures}/${FAILURES_TO_OPEN}); waiting for the next check.`);
    } else if (failures === FAILURES_TO_OPEN || !findOpenIncident(KEY)) {
      const opened = openIncident({ key: KEY, title: "Bloxodes health check is failing", body: `The operational health check failed ${failures} times in a row.\n\n${summary(result)}` });
      console.log(`Unhealthy; ${opened.created ? "opened" : "updated"} issue #${opened.number}.`);
    } else {
      // Already reported; don't comment every 5 minutes.
      console.log(`Unhealthy (${failures} in a row); issue already open.`);
    }
  }
}

function reportErrorCache() {
  if (errorCache.cached.length > 0) {
    const body = [
      "Cloudflare served an error page from its cache. Search engines (Bing first) drop pages that return errors, and a cached error keeps being served after the site recovers.",
      "",
      "Fix: in Cloudflare → Caching → Cache Rules, every enabled rule needs Edge TTL status code TTLs 400–499 and 500–599 set to \"no store\". See `bloxodes-docs/infrastructure/cloudflare.md`.",
      "",
      ...errorCache.cached.map((line) => `- ${line}`),
      `- Checked: ${new Date().toISOString()}`
    ].join("\n");
    const existing = findOpenIncident(ERROR_CACHE_KEY);
    if (existing) {
      console.error(`Error pages are cached; issue #${existing.number} already open.`);
    } else {
      const opened = openIncident({ key: ERROR_CACHE_KEY, title: "Cloudflare is caching error pages", body });
      console.error(`Error pages are cached; opened issue #${opened.number}.`);
    }
    process.exitCode = 1;
  } else if (!errorCache.complete) {
    console.log("Error page cache check inconclusive (a probe failed or didn't return an error); leaving any issue as it is.");
  } else {
    const resolved = resolveIncident({ key: ERROR_CACHE_KEY, body: `Cloudflare no longer serves error pages from its cache.\n\n- Checked: ${new Date().toISOString()}` });
    console.log(resolved ? `Error pages not cached; closed issue #${resolved.number}.` : "Error pages not cached.");
  }
}

function reportContainers() {
  const state = readContainerState();
  if (!containers.ok) {
    state.sshFailures += 1;
    writeContainerState(state);
    if (state.sshFailures >= SSH_FAILURES_TO_FAIL) {
      console.error(`Container check failed ${state.sshFailures} times in a row: can't read docker ps on ${VPS_TARGET} (${containers.error}).`);
      process.exitCode = 1;
    } else {
      console.log(`Container check skipped (${state.sshFailures}/${SSH_FAILURES_TO_FAIL}): ${containers.error}`);
    }
    return;
  }
  state.sshFailures = 0;
  if (containers.watched === 0) {
    // The names changed or Docker answered with nothing: this won't fix itself.
    writeContainerState(state);
    console.error(`Container check found no Supabase or bloxodes-web containers on ${VPS_TARGET}; update WATCHED_CONTAINER.`);
    process.exitCode = 1;
    return;
  }
  const streaks = {};
  for (const container of containers.bad) streaks[container.name] = (state.streaks[container.name] || 0) + 1;
  state.streaks = streaks;
  // Save the streaks before any GitHub call, so a gh failure doesn't lose them.
  writeContainerState(state);
  const due = containers.bad.filter((container) => streaks[container.name] >= CONTAINER_CHECKS_TO_OPEN);
  if (due.length > 0) {
    const reported = due.map((container) => container.name).sort().join(",");
    if (reported !== state.reported || !findOpenIncident(CONTAINER_KEY)) {
      const body = [
        "A container on the VPS has been unhealthy or restarting in 3 or more checks in a row (at least 10 minutes). The site may still load while the service behind it is degraded.",
        "",
        ...due.map((container) => `- \`${container.name}\`: ${container.status} (bad in ${streaks[container.name]} checks in a row, 5 minutes apart)`),
        `- Checked: ${new Date().toISOString()}`,
        "",
        "`supabase-rest` unhealthy: run `docker restart supabase-rest`, then `docker restart supabase-rest-proxy` (see `bloxodes-docs/data/supabase.md`, PostgREST health). Anything else: start with `docker logs --tail 200 <name>` on the VPS."
      ].join("\n");
      // Save the set before commenting: a kill after this line can skip one
      // update comment on an open issue, but never posts it twice. If no issue
      // is open, the next run opens one anyway.
      const previous = state.reported;
      state.reported = reported;
      writeContainerState(state);
      let opened;
      try {
        opened = openIncident({ key: CONTAINER_KEY, title: "A VPS container is unhealthy", body });
      } catch (error) {
        state.reported = previous;
        writeContainerState(state);
        throw error;
      }
      console.log(`Unhealthy containers (${reported}); ${opened.created ? "opened" : "updated"} issue #${opened.number}.`);
    } else {
      console.log(`Unhealthy containers (${reported}); issue already open.`);
    }
  } else if (containers.bad.length > 0) {
    console.log(`Containers not healthy yet: ${containers.bad.map((container) => `${container.name} ${streaks[container.name]}/${CONTAINER_CHECKS_TO_OPEN}`).join(", ")}; waiting for the next check.`);
  } else {
    const resolved = resolveIncident({ key: CONTAINER_KEY, body: `All ${containers.watched} watched containers are healthy again.\n\n- Checked: ${new Date().toISOString()}` });
    state.reported = "";
    console.log(resolved ? `Containers healthy; closed issue #${resolved.number}.` : `Containers healthy (${containers.watched} watched).`);
  }
  writeContainerState(state);
}

// Containers first: their counters are saved before any GitHub call, so slow
// GitHub calls in the other reports can't stop them from being recorded.
for (const [name, report] of [["Containers", reportContainers], ["Health", reportHealth], ["Error page cache", reportErrorCache]]) {
  try {
    report();
  } catch (error) {
    console.error(`${name} incident update failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
