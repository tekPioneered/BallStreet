import { baselineRarityMap, type RarityMap } from "./universe";

/**
 * Stable curated rarity for the client. Share price is not used because stock
 * splits can change it without changing the underlying asset's quality.
 */
export function useRarityMap(): { map: RarityMap; live: boolean } {
  return { map: baselineRarityMap(), live: false };
}
