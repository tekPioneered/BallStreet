import { createServerFn } from "@tanstack/react-start";

/** Current price ranked rarity bands for the whole universe. */
export const getRarityBands = createServerFn({ method: "GET" }).handler(async () => {
  const { liveRarityMap } = await import("./rarity.server");
  return liveRarityMap();
});
