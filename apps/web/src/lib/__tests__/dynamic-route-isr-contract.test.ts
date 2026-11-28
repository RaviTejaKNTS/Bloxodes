import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// A page with a URL parameter ([slug], [...slug]) that sets `revalidate` is only
// cached when it also exports generateStaticParams (an empty list is enough).
// Without it, Next renders the page on every request and sends
// `private, no-store`, so Cloudflare never caches it either. Nothing warns.
// See bloxodes-docs/operations/cache.md.

const APP_DIR = fileURLToPath(new URL("../../app/", import.meta.url));

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : pageFiles(path);
    return name === "page.tsx" || name === "page.ts" ? [path] : [];
  });
}

function hasDynamicSegment(file: string): boolean {
  return relative(APP_DIR, file)
    .split(sep)
    .slice(0, -1)
    .some((segment) => segment.startsWith("["));
}

function revalidateSeconds(source: string): number | null {
  const match = source.match(/export\s+const\s+revalidate\s*=\s*(\d+)/);
  return match ? Number(match[1]) : null;
}

describe("dynamic route ISR", () => {
  const pages = pageFiles(APP_DIR).filter(hasDynamicSegment);

  it("finds dynamic pages", () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it("exports generateStaticParams on every dynamic page that sets revalidate", () => {
    const missing = pages
      .filter((file) => {
        const source = readFileSync(file, "utf8");
        const seconds = revalidateSeconds(source);
        return seconds !== null && seconds > 0 && !source.includes("generateStaticParams");
      })
      .map((file) => relative(APP_DIR, file));
    expect(
      missing,
      "These pages set revalidate but Next renders them on every request. Add `export async function generateStaticParams() { return []; }`."
    ).toEqual([]);
  });
});
