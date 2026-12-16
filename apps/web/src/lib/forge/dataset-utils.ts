export type ForgeDatasetSource = {
  label?: string | null;
  url?: string | null;
  accessed?: string | null;
};

export function toSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Read the denominator of a "1/x" chance. Each dataset passes its own number parser. */
export function parseDropChance(value: string, parseNumber: (value: string) => number | null): number | null {
  const cleaned = value.replace(/\s+/g, "").trim();
  const match = cleaned.match(/^1\/(.+)$/);
  if (!match) return null;
  return parseNumber(match[1]);
}

export function resolveSource(sources: ForgeDatasetSource[] | null | undefined): string | null {
  if (!sources || sources.length === 0) return null;
  const primary = sources.find((source) => (source.label ?? "").toLowerCase() === "source" && source.url);
  return primary?.url ?? sources.find((source) => source.url)?.url ?? null;
}

export function resolveUpdatedAt(sources: ForgeDatasetSource[] | null | undefined, updatedAt?: string | null): string | null {
  if (updatedAt) return updatedAt;
  return sources?.find((source) => source.accessed)?.accessed ?? null;
}
