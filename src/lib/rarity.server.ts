/**
 * Stable rarity bands. Server only.
 *
 * Share price is distorted by stock splits and does not measure the quality or
 * desirability of an underlying company. Use the curated bands in universe.ts
 * so marquee prizes such as NVIDIA and SpaceX cannot be downgraded by price.
 */
import { baselineRarityMap, type RarityMap } from "./universe";

export async function liveRarityMap(): Promise<{ map: RarityMap; live: boolean }> {
  return { map: baselineRarityMap(), live: false };
}
