import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const reports = new URL("../stats/reports/", import.meta.url);
const pages = readdirSync(reports).filter((name) => /^roblox-[a-z]+-\d{4}$/.test(name));

describe("monthly stats report links", () => {
  it("covers the published monthly reports", () => {
    expect(pages).toEqual(expect.arrayContaining(["roblox-june-2026", "roblox-july-2026", "roblox-august-2026", "roblox-september-2026"]));
  });

  // Game pages live at <slug>-<universe ID>. A link without the ID only reaches
  // the page through a redirect.
  it.each(pages)("%s links every game by its canonical universe-ID slug", (page) => {
    const source = readFileSync(new URL(`${page}/page.tsx`, reports), "utf8");
    const links = Array.from(source.matchAll(/\/stats\/games\/([a-z0-9-]+)/g), (match) => match[1]);
    expect(links.length).toBeGreaterThan(0);
    expect(links.filter((slug) => !/-\d{5,}$/.test(slug))).toEqual([]);
  });
});
