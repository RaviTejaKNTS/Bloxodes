export type TraitType =
  | "weapon"
  | "armor"
  | "both"
  | "armor_aoe"
  | "weapon_aoe"
  | "armor_defense"
  | "movement"
  | null;

export type Ore = {
  id: string;
  name: string;
  imageUrl?: string | null;
  rarity: "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary" | "Mythical" | "Divine" | "Relic" | "Exotic";
  areaGroup:
    | "Stonewake"
    | "Stone Wakes Cross"
    | "Forgotten Kingdom"
    | "Goblin Cave"
    | "Enemy Drop"
    | "Frostpire Expanse"
    | "Raven's Cave"
    | "Exclusive"
    | "The Peak";
  dropChanceRatio: number; // denominator for 1/x drop
  multiplier: number;
  sellPrice: number | null;
  hasTrait: boolean;
  traitName: string | null;
  traitEffectShort: string | null;
  traitType: TraitType;
};

export type WeaponClass =
  | "Dagger"
  | "Straight Sword"
  | "Gauntlet"
  | "Katana"
  | "Great Sword"
  | "Great Axe"
  | "Colossal Sword";

export type Weapon = {
  id: string;
  name: string;
  imageUrl?: string | null;
  class: WeaponClass;
  baseDamage: number;
  baseSpeedSeconds: number;
  baseRange: number;
  sellPrice: number;
  internalWeightRatio: number; // denominator for 1/x chance inside the class
  classMinOre: number;
  classOptimalOre: number;
};

export type ArmorSlot = "Helmet" | "Chestplate" | "Leggings";
export type ArmorWeightClass = "Light" | "Medium" | "Heavy" | "Samurai" | "Knight" | "Dark Knight";
export type ArmorWeightGroup = "Light" | "Medium" | "Heavy";

export type ArmorPiece = {
  id: string;
  name: string;
  imageUrl?: string | null;
  weightClass: ArmorWeightClass;
  slot: ArmorSlot;
  baseHealthPercent: number;
  chanceRatio: number; // denominator for 1/x chance inside the weight class group
  sellPrice: number;
  baseWeightGroup: ArmorWeightGroup;
};

export const MIN_TOTAL_ORE_COUNT = 3;
export const MAX_TOTAL_ORE_COUNT = 120;
export const MAX_ORE_TYPES = 4;

export type QualityTier = "Broken" | "Worn" | "Standard" | "Fine" | "Masterwork";

export const QUALITY_TIERS: Array<{ tier: QualityTier; multiplier: number }> = [
  { tier: "Broken", multiplier: 0.85 },
  { tier: "Worn", multiplier: 0.95 },
  { tier: "Standard", multiplier: 1 },
  { tier: "Fine", multiplier: 1.1 },
  { tier: "Masterwork", multiplier: 1.2 }
];

export const WEAPON_CLASS_THRESHOLDS: Record<WeaponClass, { minOre: number; optimalOre: number }> = {
  Dagger: { minOre: 3, optimalOre: 3 },
  "Straight Sword": { minOre: 4, optimalOre: 6 },
  Gauntlet: { minOre: 7, optimalOre: 9 },
  Katana: { minOre: 9, optimalOre: 12 },
  "Great Sword": { minOre: 12, optimalOre: 16 },
  "Great Axe": { minOre: 16, optimalOre: 22 },
  "Colossal Sword": { minOre: 21, optimalOre: 50 }
};

export type ProbabilityAnchor = {
  minOre: number;
  minChance: number;
  optimalOre: number;
  optimalChance: number;
};

export const WEAPON_CLASS_ANCHORS: Record<WeaponClass, ProbabilityAnchor> = {
  Dagger: { minOre: 3, minChance: 1, optimalOre: 3, optimalChance: 1 },
  "Straight Sword": { minOre: 4, minChance: 0.14, optimalOre: 6, optimalChance: 0.86 },
  Gauntlet: { minOre: 7, minChance: 0.2, optimalOre: 9, optimalChance: 0.65 },
  Katana: { minOre: 9, minChance: 0.1, optimalOre: 12, optimalChance: 0.72 },
  "Great Sword": { minOre: 12, minChance: 0.03, optimalOre: 16, optimalChance: 0.69 },
  "Great Axe": { minOre: 16, minChance: 0.01, optimalOre: 22, optimalChance: 0.67 },
  "Colossal Sword": { minOre: 21, minChance: 0.02, optimalOre: 50, optimalChance: 0.7 }
};

export type ArmorPieceAnchorKey = `${ArmorWeightGroup}-${ArmorSlot}`;

export const ARMOR_PIECE_ANCHORS: Record<ArmorPieceAnchorKey, ProbabilityAnchor> = {
  "Light-Helmet": { minOre: 3, minChance: 1, optimalOre: 3, optimalChance: 1 },
  "Light-Leggings": { minOre: 5, minChance: 0.11, optimalOre: 7, optimalChance: 0.67 },
  "Light-Chestplate": { minOre: 7, minChance: 0.01, optimalOre: 10, optimalChance: 0.53 },
  "Medium-Helmet": { minOre: 10, minChance: 0.12, optimalOre: 13, optimalChance: 0.6 },
  "Medium-Leggings": { minOre: 13, minChance: 0.01, optimalOre: 17, optimalChance: 0.57 },
  "Medium-Chestplate": { minOre: 17, minChance: 0.01, optimalOre: 21, optimalChance: 0.63 },
  "Heavy-Helmet": { minOre: 20, minChance: 0.05, optimalOre: 25, optimalChance: 0.51 },
  "Heavy-Leggings": { minOre: 25, minChance: 0.01, optimalOre: 30, optimalChance: 0.46 },
  "Heavy-Chestplate": { minOre: 30, minChance: 0.01, optimalOre: 40, optimalChance: 0.84 }
};

export const ARMOR_SLOTS: ArmorSlot[] = ["Helmet", "Chestplate", "Leggings"];
