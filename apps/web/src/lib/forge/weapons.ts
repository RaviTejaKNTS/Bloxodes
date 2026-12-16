import { unwrapDatasetItems } from "@/lib/local-datasets";
import {
  getTheForgeCollectionConfig,
  loadTheForgeCollectionDataset
} from "@/app/(site)/wiki/collections/games/the-forge";
import { WEAPON_CLASS_THRESHOLDS, type Weapon, type WeaponClass } from "./data";
import {
  parseDropChance,
  resolveSource,
  resolveUpdatedAt,
  toSlug,
  type ForgeDatasetSource
} from "./dataset-utils";

export type ForgeWeaponDataset = {
  weapons: Weapon[];
  dataLastUpdatedOn: string | null;
  source: string | null;
};

type ForgeWeaponRow = {
  name?: string | null;
  image?: string | null;
  class?: string | null;
  baseDamage?: string | null;
  attackSpeed?: string | null;
  range?: string | null;
  sellPrice?: string | null;
  chance?: string | null;
};

type ForgeWeaponJson = {
  meta?: {
    updatedAt?: string | null;
    sources?: ForgeDatasetSource[] | null;
  } | null;
  items?: ForgeWeaponRow[] | null;
};

async function readWeaponsJson(): Promise<ForgeWeaponJson> {
  const config = getTheForgeCollectionConfig("weapons");
  if (!config) throw new Error("The Forge weapons collection is not registered.");
  return loadTheForgeCollectionDataset(config) as Promise<ForgeWeaponJson>;
}

function parseNumber(value: string): number | null {
  const cleaned = value
    .replace(/[$,%]/g, "")
    .replace(/dmg/gi, "")
    .replace(/studs?/gi, "")
    .replace(/sec(onds?)?/gi, "")
    .replace(/\+/, "")
    .replace(/\s+/g, "")
    .replace(/s$/i, "")
    .trim();
  if (!cleaned) return null;
  const match = cleaned.match(/^([0-9]*\.?[0-9]+)([kKmM])?$/);
  if (!match) return null;
  let num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) return null;
  const suffix = match[2]?.toLowerCase();
  if (suffix === "k") num *= 1000;
  if (suffix === "m") num *= 1_000_000;
  return num;
}

function normalizeWeaponClass(value: string): WeaponClass | null {
  const normalized = value.toLowerCase().trim();
  const mapping: Record<string, WeaponClass> = {
    dagger: "Dagger",
    daggers: "Dagger",
    "straight sword": "Straight Sword",
    "straight swords": "Straight Sword",
    gauntlet: "Gauntlet",
    katanas: "Katana",
    katana: "Katana",
    "great sword": "Great Sword",
    "great swords": "Great Sword",
    "great axe": "Great Axe",
    "great axes": "Great Axe",
    "colossal sword": "Colossal Sword",
    "colossal swords": "Colossal Sword"
  };
  return mapping[normalized] ?? null;
}

export async function loadForgeWeaponDataset(): Promise<ForgeWeaponDataset> {
  const json = await readWeaponsJson();
  const items = unwrapDatasetItems<ForgeWeaponRow>(json);
  const sources = json.meta?.sources ?? null;
  const dataLastUpdatedOn = resolveUpdatedAt(sources ?? undefined, json.meta?.updatedAt ?? null);
  const source = resolveSource(sources ?? undefined);
  const weapons: Weapon[] = [];

  items.forEach((row) => {
    const name = row.name?.trim();
    if (!name) return;

    const weaponClass = normalizeWeaponClass(row.class ?? "");
    if (!weaponClass) return;

    const thresholds = WEAPON_CLASS_THRESHOLDS[weaponClass];
    if (!thresholds) return;

    const baseDamage = parseNumber(row.baseDamage ?? "") ?? 0;
    const baseSpeedSeconds = parseNumber(row.attackSpeed ?? "") ?? 0;
    const baseRange = parseNumber(row.range ?? "") ?? 0;
    const sellPrice = parseNumber(row.sellPrice ?? "");
    const internalWeightRatio = parseDropChance(row.chance ?? "", parseNumber) ?? 1;

    weapons.push({
      id: toSlug(name),
      name,
      imageUrl: row.image ?? null,
      class: weaponClass,
      baseDamage,
      baseSpeedSeconds,
      baseRange,
      sellPrice: sellPrice ?? 0,
      internalWeightRatio,
      classMinOre: thresholds.minOre,
      classOptimalOre: thresholds.optimalOre
    });
  });

  return {
    weapons,
    dataLastUpdatedOn,
    source
  };
}
