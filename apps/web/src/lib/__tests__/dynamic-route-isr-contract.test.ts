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

const EXPORTS_STATIC_PARAMS = /export\s+(?:async\s+)?(?:function\s+generateStaticParams\b|const\s+generateStaticParams\b)/;
const FORCE_STATIC = /export\s+const\s+dynamic\s*=\s*["']force-static["']/;
const FORCE_DYNAMIC = /export\s+const\s+dynamic\s*=\s*["']force-dynamic["']/;

function revalidateSeconds(source: string): number | null {
  const match = source.match(/export\s+const\s+revalidate\s*=\s*(\d+)/);
  return match ? Number(match[1]) : null;
}

describe("dynamic route ISR", () => {
  const pages = pageFiles(APP_DIR).filter(hasDynamicSegment);

  it("finds dynamic pages", () => {
    expect(pages.length).toBeGreaterThan(0);
  });

  it("recognises the export forms", () => {
    expect(EXPORTS_STATIC_PARAMS.test("export async function generateStaticParams() {")).toBe(true);
    expect(EXPORTS_STATIC_PARAMS.test("export function generateStaticParams() {")).toBe(true);
    expect(EXPORTS_STATIC_PARAMS.test("// add generateStaticParams here")).toBe(false);
    expect(revalidateSeconds("export const revalidate = 3600;")).toBe(3600);
    expect(revalidateSeconds("const x = 1;")).toBeNull();
  });

  it("exports generateStaticParams on every dynamic page that sets revalidate", () => {
    const missing = pages
      .filter((file) => {
        const source = readFileSync(file, "utf8");
        const seconds = revalidateSeconds(source);
        if (seconds === null || seconds <= 0) return false;
        // Pages that read the query or ask for dynamic rendering are dynamic on purpose.
        if (source.includes("searchParams") || FORCE_DYNAMIC.test(source)) return false;
        return !EXPORTS_STATIC_PARAMS.test(source) && !FORCE_STATIC.test(source);
      })
      .map((file) => relative(APP_DIR, file));
    expect(
      missing,
      "These pages set revalidate but Next renders them on every request. Add `export async function generateStaticParams() { return []; }`."
    ).toEqual([]);
  });
});
