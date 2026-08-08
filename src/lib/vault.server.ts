/**
 * Vault readout. Server only.
 *
 * Holdings are the units the vault actually owns, recorded by the buy job.
 * Market value is those units marked at the live Pyth price, so the number
 * moves with the market rather than with a stored estimate.
 */
import { getQuotes } from "./prices.server";
import { UNIVERSE } from "./universe";

export type HoldingRow = {
  ticker: string;
  name: string;
  units: number;
  costBasisUsd: number;
  price: number | null;
  marketValueUsd: number | null;
  pnlUsd: number | null;
  stale: boolean;
  updatedAt: string;
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export async function readVault() {
  const db = await admin();

  const holdingsRes = await db
    .from("vault_holdings")
    .select("ticker, name, units, cost_basis_usd, updated_at")
    .gt("units", 0)
    .order("ticker", { ascending: true });

  const holdingRows = holdingsRes.data ?? [];
  const tickers = [
    ...new Set([...holdingRows.map((h) => h.ticker as string), ...UNIVERSE.map((u) => u.ticker)]),
  ];

  const quotes = await getQuotes(tickers);

  const holdings: HoldingRow[] = holdingRows.map((h) => {
    const units = Number(h.units);
    const cost = Number(h.cost_basis_usd);
    const q = quotes.get((h.ticker as string).toUpperCase()) ?? null;
    const value = q ? units * q.price : null;
    return {
      ticker: h.ticker as string,
      name: h.name as string,
      units,
      costBasisUsd: cost,
      price: q?.price ?? null,
      marketValueUsd: value,
      pnlUsd: value === null ? null : value - cost,
      stale: q?.stale ?? true,
      updatedAt: h.updated_at as string,
    };
  });

  const priced = holdings.filter((h) => h.marketValueUsd !== null);
  const totalValueUsd = priced.length
    ? priced.reduce((s, h) => s + (h.marketValueUsd ?? 0), 0)
    : null;
  const totalCostUsd = holdings.reduce((s, h) => s + h.costBasisUsd, 0);

  const universe = UNIVERSE.map((u) => {
    const q = quotes.get(u.ticker);
    return {
      ...u,
      price: q?.price ?? null,
      stale: q?.stale ?? true,
      publishTime: q?.publishTime ?? null,
    };
  });

  const publishTimes = [...quotes.values()].map((q) => q.publishTime);

  return {
    holdings,
    universe,
    totals: {
      valueUsd: totalValueUsd,
      costUsd: holdings.length ? totalCostUsd : null,
      pnlUsd: totalValueUsd === null ? null : totalValueUsd - totalCostUsd,
      positions: holdings.length,
      // Fully priced only when every held position has a live feed.
      complete: holdings.length > 0 && priced.length === holdings.length,
    },
    pricedAt: publishTimes.length ? Math.max(...publishTimes) : null,
  };
}
