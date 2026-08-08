/**
 * Prize construction. Server only.
 *
 * A draw pays exactly one asset. Which asset is drawn from the universe by
 * rarity weight, derived from the draw's committed seed hash, so the pick is
 * reproducible from public data once the seed is revealed.
 *
 * Nothing here invents a budget. The caller passes the real USD amount that the
 * hour's fees bought; if that is zero, no prize rows are written.
 */
import {
  UNIVERSE,
  RARITY_WEIGHT,
  baselineRarityMap,
  rarityIn,
  type Rarity,
  type RarityMap,
} from "./universe";
import { getQuotes } from "./prices.server";

/** Deterministic 0..1 value from a hex seed hash. */
function unitFrom(seedHash: string, salt: string) {
  let h = 2166136261;
  const input = `${seedHash}:${salt}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 2 ** 32;
}

/**
 * Picks the single asset for a draw, weighted by rarity.
 *
 * `only` narrows the pool: a golden hour draws from the Prime slots alone.
 */
export function pickAsset(seedHash: string, only?: Rarity[], bands?: RarityMap) {
  const map = bands ?? baselineRarityMap();
  const pool = only?.length
    ? UNIVERSE.filter((u) => only.includes(rarityIn(map, u.ticker)))
    : UNIVERSE;
  const slots = pool.length ? pool : UNIVERSE;
  const total = slots.reduce((s, u) => s + RARITY_WEIGHT[rarityIn(map, u.ticker)], 0);
  let cursor = unitFrom(seedHash, "asset") * total;
  for (const asset of slots) {
    cursor -= RARITY_WEIGHT[rarityIn(map, asset.ticker)];
    if (cursor <= 0) return asset;
  }
  return slots[slots.length - 1]!;
}

export type BuiltPrizeItem = {
  ticker: string;
  name: string;
  units: number;
  valueUsd: number;
};

/** Sizes the drawn asset at the live price for the whole budget. */
export async function buildBasket(
  seedHash: string,
  budgetUsd: number,
): Promise<BuiltPrizeItem[]> {
  if (!(budgetUsd > 0)) return [];

  const { map } = await (await import("./rarity.server")).liveRarityMap();
  const pick = pickAsset(seedHash, undefined, map);
  const quotes = await getQuotes([pick.ticker]);
  const quote = quotes.get(pick.ticker);
  if (!quote || !(quote.price > 0)) return []; // no price, no fabricated units

  return [
    {
      ticker: pick.ticker,
      name: pick.name,
      units: budgetUsd / quote.price,
      valueUsd: budgetUsd,
    },
  ];
}


/** Writes the basket for a draw, replacing anything already staged for it. */
export async function stagePrizeForDraw(drawId: number, budgetUsd: number) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

  const draw = await db
    .from("draws")
    .select("id, seed_hash, status")
    .eq("id", drawId)
    .maybeSingle();

  if (!draw.data || draw.data.status !== "open") return { items: [], totalUsd: 0 };

  const items = await buildBasket(draw.data.seed_hash as string, budgetUsd);
  if (!items.length) return { items: [], totalUsd: 0 };

  await db.from("draw_prize_items").delete().eq("draw_id", drawId);
  await db.from("draw_prize_items").insert(
    items.map((i) => ({
      draw_id: drawId,
      ticker: i.ticker,
      name: i.name,
      units: i.units,
      value_usd: i.valueUsd,
    })),
  );

  const totalUsd = items.reduce((s, i) => s + i.valueUsd, 0);
  await db.from("draws").update({ prize_value_usd: totalUsd }).eq("id", drawId);

  return { items, totalUsd };
}
