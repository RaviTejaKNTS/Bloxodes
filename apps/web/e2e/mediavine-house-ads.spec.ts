import { expect, test } from "@playwright/test";
import { MEDIAVINE_SCRIPT_SRC } from "../src/config/mediavine";

// Use the production hostname required by the wrapper, but serve our own PR
// build on loopback. Never add a loader here. Its absence must fail the test.
test.use({ serviceWorkers: "block" });
test.skip(process.env.BLOXODES_CI_DATA !== "1" || process.env.CHECK_HOUSE_ADS !== "true", "Opt-in GitHub fixture audit");

for (const path of ["/games/roblox", "/games/roblox?q=Grow", "/codes/blox-fruits"]) {
  test(`Mediavine house ads on ${path}`, async ({ page, baseURL }, info) => {
    test.setTimeout(75_000);
    const origin = "https://bloxodes.com";
    const preview = new URL(baseURL!);
    expect(preview.hostname).toBe("127.0.0.1");
    await page.context().route(origin + "/**", async route => {
      const request = route.request();
      if (request.method() !== "GET" && request.method() !== "HEAD") return route.abort();
      const url = new URL(request.url());
      const response = await route.fetch({ url: preview.origin + url.pathname + url.search, maxRedirects: 0 });
      await route.fulfill({ response });
    });
    const url = new URL(path, origin);
    url.searchParams.set("test", "houseads");
    const loader = page.waitForResponse(res => res.url() === MEDIAVINE_SCRIPT_SRC);
    const [documentResponse, script] = await Promise.all([page.goto(url.href, { waitUntil: "domcontentloaded" }), loader]);
    expect(documentResponse?.status()).toBe(200);
    expect(script.ok()).toBeTruthy();
    await expect(page.locator("script#mediavine-script")).toHaveCount(1);
    await expect(page.locator("#article-body")).toHaveCount(1);
    if (path.includes("?q=")) await expect(page.locator("#article-body > [data-journey-item]")).toHaveCount(2);

    const units = page.locator(".adunitwrapper:visible");
    await expect(page.locator(".adunitwrapper").first()).toBeAttached({ timeout: 25_000 });
    for (let step = 0; step < 24; step++) {
      const atEnd = await page.evaluate(() => {
        window.scrollBy(0, innerHeight * 0.8);
        return scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
      });
      await page.waitForTimeout(300);
      if (atEnd) break;
    }
    await expect(units.first()).toBeVisible();
    const content = page.locator("#article-body .adunitwrapper:visible");
    const sidebar = page.locator("aside#sidebar .adunitwrapper:visible");
    if (path === "/games/roblox") await expect(content.first()).toBeVisible();
    if (path === "/codes/blox-fruits" && info.project.name === "desktop-chromium") {
      await expect(sidebar.first()).toBeVisible();
    }
    const placements = await units.evaluateAll(nodes => nodes.map(node => ({
      id: node.id, width: node.clientWidth, height: node.clientHeight,
      content: Boolean(node.closest("#article-body")), sidebar: Boolean(node.closest("aside#sidebar")),
      creative: Boolean(node.querySelector("iframe, img, video"))
    })));
    console.log(info.project.name, path, JSON.stringify(placements));
    await info.attach("house-ad-placements", { body: JSON.stringify(placements), contentType: "application/json" });
    await info.attach("house-ads", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    // A reserved rectangle alone doesn't show that any creative loaded.
    await expect(units.locator("iframe:visible, img:visible, video:visible").first()).toBeVisible();
  });
}
