import {
  GAG_MUTATIONS,
  GAG_VARIANTS,
  type Mutation,
  type Variant
} from "./mutations";
import type { CropRecord } from "./crops";

export type CalculationInput = {
  crop: CropRecord;
  weightKg: number;
  quantity: number;
  variantName: string;
  mutationNames: string[];
  baseMode: "average" | "baseline";
};

export type CalculationResult = {
  total: number;
  perCrop: number;
  weightFactor: number;
  baseValue: number;
  baseWeightKg: number;
  variantMultiplier: number;
  mutationMultiplier: number;
  appliedMutations: Mutation[];
  skippedMutations: Mutation[]; // missing multipliers
};

const mutationMap = new Map(GAG_MUTATIONS.map((m) => [m.name, m]));
const variantMap = new Map(GAG_VARIANTS.map((v) => [v.name, v]));

function uniqueList(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

function resolveVariant(name: string): Variant {
  return variantMap.get(name) ?? GAG_VARIANTS[0];
}

export function normalizeMutations(selectedNames: string[]): { names: string[] } {
  // Simplified: keep unique selections only; no conflict or fusion enforcement.
  const unique = new Set(uniqueList(selectedNames));
  return { names: Array.from(unique) };
}

function mutationMultiplier(selectedNames: string[]): {
  multiplier: number;
  applied: Mutation[];
  skipped: Mutation[];
} {
  let sum = 0;
  let count = 0;
  const applied: Mutation[] = [];
  const skipped: Mutation[] = [];

  selectedNames.forEach((name) => {
    const mut = mutationMap.get(name);
    if (!mut) return;
    if (mut.multiplier === null) {
      skipped.push(mut);
      return;
    }
    sum += mut.multiplier;
    count += 1;
    applied.push(mut);
  });

  const multiplier = 1 + sum - count;
  return { multiplier, applied, skipped };
}

export function computeCalculation(input: CalculationInput): CalculationResult {
  const { crop, weightKg, quantity, variantName, mutationNames, baseMode } = input;

  const safeWeight = Math.max(weightKg, 0);
  const safeQuantity = Math.max(Math.floor(quantity) || 1, 1);
  const variant = resolveVariant(variantName);
  const normalizedMutations = normalizeMutations(mutationNames);
  const { multiplier: mutationMulti, applied, skipped } = mutationMultiplier(normalizedMutations.names);

  const useBaseline = baseMode === "baseline";
  const baseValue = useBaseline ? crop.baseValueFloor ?? crop.baseValue : crop.baseValue;
  const baseWeight = useBaseline ? crop.baseWeightFloorKg ?? crop.baseWeightKg : crop.baseWeightKg;

  const effectiveBaseWeight = baseWeight || 1;
  const weightFactor = Math.pow(safeWeight / effectiveBaseWeight, 2);

  const cropValue = baseValue * weightFactor;
  const variantMultiplier = variant.multiplier;
  const totalMultiplier = variantMultiplier * mutationMulti;
  const total = cropValue * totalMultiplier * safeQuantity;

  return {
    total,
    perCrop: total / safeQuantity,
    weightFactor,
    baseValue,
    baseWeightKg: effectiveBaseWeight,
    variantMultiplier,
    mutationMultiplier: mutationMulti,
    appliedMutations: applied,
    skippedMutations: skipped
  };
}
