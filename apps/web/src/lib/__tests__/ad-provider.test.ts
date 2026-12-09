import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAdProvider, resolveNitroDemo, selectAdScripts } from "@/config/ad-provider";
import { inContentSizesForWidth, planInContentSlots, type ArticleChildMetrics } from "@/lib/ads/in-content-slots";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe("ad provider selection", () => {
  it("keeps Mediavine when the setting is unset, blank or unknown", () => {
    for (const value of [undefined, null, "", "  ", "adsense", "nitropay"]) {
      expect(resolveAdProvider(value)).toBe("mediavine");
    }
    expect(resolveAdProvider("mediavine")).toBe("mediavine");
  });

  it("accepts nitro and none in any case", () => {
    expect(resolveAdProvider("nitro")).toBe("nitro");
    expect(resolveAdProvider(" Nitro ")).toBe("nitro");
    expect(resolveAdProvider("NONE")).toBe("none");
  });

  it("turns on Nitro demo mode only for true", () => {
    expect(resolveNitroDemo("true")).toBe(true);
    expect(resolveNitroDemo(" TRUE ")).toBe(true);
    for (const value of [undefined, "", "1", "yes", "false"]) expect(resolveNitroDemo(value)).toBe(false);
  });

  it("loads only the selected provider, and only in production", () => {
    expect(selectAdScripts("mediavine", true)).toEqual({ mediavine: true, nitro: false });
    expect(selectAdScripts("nitro", true)).toEqual({ mediavine: false, nitro: true });
    expect(selectAdScripts("none", true)).toEqual({ mediavine: false, nitro: false });
    for (const provider of ["mediavine", "nitro", "none"] as const) {
      expect(selectAdScripts(provider, false)).toEqual({ mediavine: false, nitro: false });
    }
  });

  it("reads the build setting: the live build env (no setting) stays on Mediavine", async () => {
    vi.stubEnv("NEXT_PUBLIC_AD_PROVIDER", "");
    vi.stubEnv("NEXT_PUBLIC_NITRO_DEMO", "");
    let mod = await import("@/config/ad-provider");
    expect(mod.AD_PROVIDER).toBe("mediavine");
    expect(mod.NITRO_DEMO).toBe(false);

    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_AD_PROVIDER", "nitro");
    vi.stubEnv("NEXT_PUBLIC_NITRO_DEMO", "true");
    mod = await import("@/config/ad-provider");
    expect(mod.AD_PROVIDER).toBe("nitro");
    expect(mod.NITRO_DEMO).toBe(true);
  });
});

describe("in-content slot plan", () => {
  const block = (top: number, height: number, extra: Partial<ArticleChildMetrics> = {}): ArticleChildMetrics => ({
    top, bottom: top + height, heading: false, hidden: false, ...extra
  });

  it("places at most one slot per viewport height, never after a heading or at the end", () => {
    const children = [
      block(0, 400), // 0: too high for the first slot
      block(400, 400), // 1: bottom 800 >= 0.75 * 1000 -> slot
      block(800, 300), // 2: only 300 after the last slot
      { ...block(1100, 50), heading: true }, // 3: heading, skipped
      block(1150, 700), // 4: bottom 1850 -> slot
      block(1850, 2000) // 5: last child, never followed by a slot
    ];
    expect(planInContentSlots(children, { viewportHeight: 1000, spacing: 1 })).toEqual([1, 4]);
  });

  it("defaults to 1.5 viewport heights between slots and at most 4 per page", () => {
    const children = Array.from({ length: 40 }, (_, index) => block(index * 500, 500));
    // Bottoms 500, 1000, ...: first slot at 1000 (>= 750), then every 1500px, capped at 4.
    expect(planInContentSlots(children, { viewportHeight: 1000 })).toEqual([1, 4, 7, 10]);
  });

  it("skips hidden children and respects the slot cap", () => {
    const children = Array.from({ length: 20 }, (_, index) => block(index * 1000, 1000, { hidden: index === 1 }));
    const plan = planInContentSlots(children, { viewportHeight: 800, spacing: 1, maxSlots: 3 });
    expect(plan).toEqual([0, 2, 3]);
  });

  it("returns no slots for a short page", () => {
    expect(planInContentSlots([block(0, 300), block(300, 200)], { viewportHeight: 900 })).toEqual([]);
    // 1.9 viewport heights of content: a slot would fit, but the page is too short.
    const short = [block(0, 900), block(900, 500), block(1400, 500)];
    expect(planInContentSlots(short, { viewportHeight: 1000 })).toEqual([]);
    expect(planInContentSlots(short, { viewportHeight: 1000, minContent: 1 })).toEqual([0]);
  });

  it("offers only sizes that fit the column", () => {
    expect(inContentSizesForWidth(343)).toEqual([[336, 280], [300, 250], [320, 100], [320, 50]]);
    expect(inContentSizesForWidth(310)).toEqual([[300, 250]]);
    expect(inContentSizesForWidth(800)).toContainEqual([728, 90]);
    expect(inContentSizesForWidth(800)).not.toContainEqual([970, 90]);
  });
});
