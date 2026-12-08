// Which ad network the public site loads. It is a build-time setting (NEXT_PUBLIC_*), so
// each image is built for one provider. Unset or unknown values keep Mediavine, which is
// what the live site runs.
export type AdProvider = "mediavine" | "nitro" | "none";

export const DEFAULT_AD_PROVIDER: AdProvider = "mediavine";

export function resolveAdProvider(value: string | undefined | null): AdProvider {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "nitro" || normalized === "none" || normalized === "mediavine") return normalized;
  return DEFAULT_AD_PROVIDER;
}

export function resolveNitroDemo(value: string | undefined | null): boolean {
  return value?.trim().toLowerCase() === "true";
}

export type AdScriptSelection = { mediavine: boolean; nitro: boolean };

// Ad scripts load only in production builds, and only for the selected provider.
export function selectAdScripts(provider: AdProvider, isProduction: boolean): AdScriptSelection {
  return {
    mediavine: isProduction && provider === "mediavine",
    nitro: isProduction && provider === "nitro"
  };
}

export const AD_PROVIDER: AdProvider = resolveAdProvider(process.env.NEXT_PUBLIC_AD_PROVIDER);
export const NITRO_DEMO: boolean = resolveNitroDemo(process.env.NEXT_PUBLIC_NITRO_DEMO);
