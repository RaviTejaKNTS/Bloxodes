// @vitest-environment jsdom
import { act } from "react-dom/test-utils";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { LocalConsent } from "./LocalConsent";

vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));
vi.mock("./ConsentMode", () => ({ ConsentMode: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

it.each([
  ["Accept all", true],
  ["Reject non-essential", false]
] as const)("holds back ads and analytics until the visitor chooses %s", async (choice, allowed) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ requiresConsent: true })));
  const container = document.createElement("div");
  const root = createRoot(container);
  const ads = vi.fn(() => <div>Ad loader</div>);
  const AdLoader = ads;
  try {
    await act(async () => {
      root.render(<LocalConsent ads={<AdLoader />} analytics={<div>Analytics</div>}>Page</LocalConsent>);
    });
    expect(container.textContent).toContain("Page");
    expect(ads).not.toHaveBeenCalled();
    expect(container.textContent).not.toContain("Analytics");
    const button = [...container.querySelectorAll("button")].find(node => node.textContent?.trim() === choice);
    expect(button).toBeDefined();
    await act(async () => { button!.click(); });
    expect(ads.mock.calls.length > 0).toBe(allowed);
    expect(container.textContent?.includes("Analytics")).toBe(allowed);
  } finally {
    await act(async () => root.unmount());
  }
});
