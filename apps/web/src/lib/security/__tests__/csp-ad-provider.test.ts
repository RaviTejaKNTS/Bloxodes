import { afterEach, expect, it, vi } from "vitest";
import cspDirectives from "@/config/csp-directives.json";

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

async function loadCsp(provider: string) {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("GITHUB_ACTIONS", "");
  vi.stubEnv("BLOXODES_CI_DATA", "");
  vi.stubEnv("NEXT_PUBLIC_AD_PROVIDER", provider);
  return import("../csp");
}

it("keeps the production public policy byte-identical for Mediavine and unset providers", async () => {
  const expected = cspDirectives.publicProductionDirectives.join("; ");
  for (const provider of ["", "mediavine", "unknown", "none"]) {
    const { publicCsp, secureCsp } = await loadCsp(provider);
    expect(publicCsp).toBe(expected);
    expect(secureCsp).toBe(cspDirectives.secureProductionDirectives.join("; "));
  }
});

it("adds Nitro sources to the public policy of a Nitro build only", async () => {
  const { publicCsp, secureCsp } = await loadCsp("nitro");
  const directives = publicCsp.split("; ");
  expect(directives).toContain("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https:");
  expect(directives).toContain("font-src 'self' data: https://fonts.gstatic.com https:");
  expect(directives.filter((directive) => !directive.startsWith("style-src ") && !directive.startsWith("font-src ")))
    .toEqual(cspDirectives.publicProductionDirectives.filter((directive) => !directive.startsWith("style-src ") && !directive.startsWith("font-src ")));
  expect(secureCsp).toBe(cspDirectives.secureProductionDirectives.join("; "));
});
