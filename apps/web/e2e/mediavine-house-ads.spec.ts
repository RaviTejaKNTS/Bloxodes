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
    const failures = new Set<string>();
    page.on("requestfailed", request => {
      const host = new URL(request.url()).hostname;
      if (host !== "bloxodes.com") failures.add(`${host} ${request.failure()?.errorText}`);
    });
    page.on("pageerror", error => failures.add(error.message.slice(0, 160)));
    page.on("console", message => {
      if (message.type() === "error") failures.add(message.text().split("?")[0].slice(0, 160));
    });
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
    // The loader can wait for interaction before it creates any units.
    // Visit the whole document and give late placements a second pass.
    await expect(page.locator("body")).toHaveClass(/\bmv-loaded\b/, { timeout: 20_000 });
    const viewport = page.viewportSize()!;
    await page.mouse.move(viewport.width / 2, viewport.height / 2);
    for (let pass = 0; pass < 2; pass++) {
      await page.evaluate(() => window.scrollTo(0, 0));
      for (let step = 0; step < 32; step++) {
        await page.mouse.wheel(0, Math.round(viewport.height * 0.6));
        await page.waitForTimeout(300);
        if (await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 1)) break;
      }
      await page.waitForTimeout(2000);
    }
    console.log(info.project.name, path, "Mediavine", await page.evaluate(() => ({
      body: document.body.className, height: document.documentElement.scrollHeight,
      units: document.querySelectorAll(".adunitwrapper").length,
      boxes: document.querySelectorAll(".mv-ad-box").length,
      frames: document.querySelectorAll("iframe").length
    })), Array.from(failures).slice(0, 8));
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
