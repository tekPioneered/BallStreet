/**
 * Treasury cycle. Server only.
 *
 * The whole money path, in order:
 *   1. claim pump.fun creator fees into the treasury wallet;
 *   2. allocate half to the prize budget, half stays as operations runway;
 *   3. when the raffle window closes, swap its prize budget into the tokenised
 *      equity chosen by the draw's committed seed;
 *   4. record what was actually bought as the hour's prize and as vault stock;
 *   5. when the draw settles, send those exact units to the winner's wallet.
 *
 * Every figure written here comes from a confirmed transaction. Nothing is
 * projected, and if a step cannot complete it is logged as failed rather than
 * papered over.
 */

import { UNIVERSE, RARITY_SPEND, rarityIn } from "./universe";
import { getQuotes, getSolUsd } from "./prices.server";
import { pickAsset } from "./prize.server";
import {
  claimCreatorFees,
  buySolTo,
  transferToken,
  transferSol,
  getSolBalance,
  WSOL_MINT,
  getTreasuryAddress,
  MAX_SOL_PER_CYCLE,
  SOL_FEE_BUFFER,
} from "./solana.server";

/** Share of claimed creator fees that becomes prize inventory. */
export const PRIZE_SHARE = 0.5;

/** Below this the budget is carried to the next hour instead of being spent. */
export const MIN_BASKET_USD = 2;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

type OpInput = {
  kind: "claim" | "allocate" | "buy" | "payout";
  drawId?: number | null;
  ticker?: string | null;
  mint?: string | null;
  units?: number | null;
  solAmount?: number | null;
  usdAmount?: number | null;
  txSignature?: string | null;
  status: "pending" | "confirmed" | "failed";
  error?: string | null;
};

async function logOp(op: OpInput) {
  const db = await admin();
  await db.from("treasury_ops").insert({
    kind: op.kind,
    draw_id: op.drawId ?? null,
    ticker: op.ticker ?? null,
    mint: op.mint ?? null,
    units: op.units ?? null,
    sol_amount: op.solAmount ?? null,
    usd_amount: op.usdAmount ?? null,
    tx_signature: op.txSignature ?? null,
    status: op.status,
    error: op.error ?? null,
  });
}

/** Prize budget that has been allocated but not yet spent, in SOL. */
export async function unspentPrizeSol(): Promise<number> {
  const db = await admin();
  const rows = await db
    .from("treasury_ops")
    .select("kind, sol_amount")
    .in("kind", ["allocate", "buy"])
    .eq("status", "confirmed");

  let reserve = 0;
  for (const r of rows.data ?? []) {
    const amount = Number(r.sol_amount ?? 0);
    if (!Number.isFinite(amount)) continue;
    reserve += r.kind === "allocate" ? amount : -amount;
  }
  return Math.max(0, reserve);
}




/**
 * Step 1 and 2: claim fees, split them, leave the runway half alone.
 *
 * On a golden hour the whole claim goes to the prize instead of half, which is
 * exactly what makes that window worth watching.
 */
export async function claimAndAllocate(share = PRIZE_SHARE) {
  const { signature, solReceived } = await claimCreatorFees();

  if (solReceived <= 0) {
    return { claimedSol: 0, prizeSol: 0, opsSol: 0, signature };
  }

  const prizeSol = solReceived * share;
  const solUsd = await getSolUsd();

  await logOp({
    kind: "claim",
    solAmount: solReceived,
    usdAmount: solUsd ? solReceived * solUsd : null,
    txSignature: signature,
    status: "confirmed",
  });
  await logOp({
    kind: "allocate",
    solAmount: prizeSol,
    usdAmount: solUsd ? prizeSol * solUsd : null,
    txSignature: signature,
    status: "confirmed",
  });

  return {
    claimedSol: solReceived,
    prizeSol,
    opsSol: solReceived - prizeSol,
    signature,
  };
}

/**
 * Step 3 and 4: spend the accumulated prize budget on the single asset drawn
 * for this window, and write it as the prize and as vault inventory.
 */
export async function buyPrizeBasket(drawId: number) {
  // Two settlement passes can overlap (cron plus a client trigger). Only one of
  // them may submit the swap for a window, or the same asset is bought twice.
  const { withJobLock } = await import("./locks.server");
  const run = await withJobLock(`prize-buy-${drawId}`, 90, () => buyPrizeBasketLocked(drawId));
  if (!run.ran) return { bought: [], skipped: "purchase already running" as const };
  return run.result;
}

async function buyPrizeBasketLocked(drawId: number) {
  const db = await admin();


  const draw = await db
    .from("draws")
    .select("id, seed_hash, status, is_golden, drawn_ticker")
    .eq("id", drawId)
    .maybeSingle();
  if (!draw.data || draw.data.status !== "open") {
    return { bought: [], skipped: "draw is not open" as const };
  }

  // Settlement may retry after a holder snapshot or database failure. A
  // confirmed prize row means this draw already bought its asset, so reuse the
  // fill rather than ever submitting the swap twice.
  const existingPrize = await db
    .from("draw_prize_items")
    .select("ticker, name, units, value_usd")
    .eq("draw_id", drawId);
  if (existingPrize.data?.length) {
    return {
      bought: existingPrize.data.map((item) => ({
        ticker: item.ticker as string,
        name: item.name as string,
        units: Number(item.units),
        valueUsd: Number(item.value_usd),
        signature: "",
      })),
      skipped: "already bought" as const,
    };
  }
  const golden = Boolean(draw.data.is_golden);

  const solUsd = await getSolUsd();
  if (!solUsd) return { bought: [], skipped: "no SOL price" as const };

  const reserveSol = await unspentPrizeSol();
  const walletSol = await getSolBalance();
  const availableSol = Math.min(
    reserveSol,
    Math.max(0, walletSol - SOL_FEE_BUFFER),
    MAX_SOL_PER_CYCLE,
  );

  // The asset was already drawn and published the moment the window closed, so
  // the purchase must honour that exact ticker. Only fall back to deriving it
  // from the seed if the reveal pass has not run yet.
  const { baselineRarityMap } = await import("./universe");
  const bands = baselineRarityMap();
  const drawn = (draw.data as { drawn_ticker?: string | null }).drawn_ticker ?? null;
  const asset =
    (drawn ? UNIVERSE.find((u) => u.ticker === drawn) : null) ??
    pickAsset(draw.data.seed_hash as string, golden ? ["Prime"] : undefined, bands);
  const spendableSol = availableSol * RARITY_SPEND[rarityIn(bands, asset.ticker)];


  if (spendableSol * solUsd < MIN_BASKET_USD) {
    return { bought: [], skipped: "budget carried to the next hour" as const };
  }

  const picks = [{ asset, sol: spendableSol }].filter((p) => p.sol > 0);

  const quotes = await getQuotes(picks.map((p) => p.asset.ticker));
  const bought: {
    ticker: string;
    name: string;
    units: number;
    valueUsd: number;
    signature: string;
  }[] = [];

  for (const pick of picks) {
    try {
      const result = await buySolTo(pick.asset.mint, pick.sol);
      const price = quotes.get(pick.asset.ticker)?.price ?? null;
      const valueUsd = price ? result.unitsReceived * price : result.solSpent * solUsd;

      await logOp({
        kind: "buy",
        drawId,
        ticker: pick.asset.ticker,
        mint: pick.asset.mint,
        units: result.unitsReceived,
        solAmount: result.solSpent,
        usdAmount: valueUsd,
        txSignature: result.signature,
        status: "confirmed",
      });

      bought.push({
        ticker: pick.asset.ticker,
        name: pick.asset.name,
        units: result.unitsReceived,
        valueUsd,
        signature: result.signature,
      });
    } catch (err) {
      await logOp({
        kind: "buy",
        drawId,
        ticker: pick.asset.ticker,
        mint: pick.asset.mint,
        solAmount: pick.sol,
        status: "failed",
        error: err instanceof Error ? err.message : "buy failed",
      });
    }
  }

  if (!bought.length) return { bought: [], skipped: "no fills" as const };

  // The prize is exactly what was filled, so the table matches the chain.
  await db.from("draw_prize_items").delete().eq("draw_id", drawId);
  await db.from("draw_prize_items").insert(
    bought.map((b) => ({
      draw_id: drawId,
      ticker: b.ticker,
      name: b.name,
      units: b.units,
      value_usd: b.valueUsd,
    })),
  );
  await db
    .from("draws")
    .update({ prize_value_usd: bought.reduce((s, b) => s + b.valueUsd, 0) })
    .eq("id", drawId);

  for (const b of bought) {
    const existing = await db
      .from("vault_holdings")
      .select("id, units, cost_basis_usd")
      .eq("ticker", b.ticker)
      .maybeSingle();

    if (existing.data) {
      await db
        .from("vault_holdings")
        .update({
          units: Number(existing.data.units) + b.units,
          cost_basis_usd: Number(existing.data.cost_basis_usd) + b.valueUsd,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.data.id);
    } else {
      await db.from("vault_holdings").insert({
        ticker: b.ticker,
        name: b.name,
        units: b.units,
        cost_basis_usd: b.valueUsd,
      });
    }
  }

  return { bought, skipped: null };
}

/**
 * Claim and allocate creator fees for the reserve. Asset selection and buying
 * deliberately do not happen here: the closed draw owns that step so the prize
 * cannot leak while its entry window is still open.
 *
 * Held behind a database lock: a duplicate cron fire, a retry, or a second
 * worker gets `skipped: "cycle already running"` instead of claiming and
 * buying twice.
 */
export async function runTreasuryCycle() {
  const { withJobLock } = await import("./locks.server");
  // 50s: shorter than the one-minute cron tick, so a normal run never blocks
  // the next one, while a crashed run self-clears within a minute.
  const run = await withJobLock("treasury-cycle", 50, async () => {
    const { ensureCurrentDraw } = await import("./raffle.server");
    const draw = await ensureCurrentDraw();
    const { isGoldenWindow, GOLDEN_PRIZE_SHARE } = await import("./golden.server");
    const golden = await isGoldenWindow(new Date(draw.window_start));
    const claim = await claimAndAllocate(golden ? GOLDEN_PRIZE_SHARE : PRIZE_SHARE);
    return { drawId: draw.id, golden, treasury: getTreasuryAddress(), claim };
  });

  if (!run.ran) return { skipped: "cycle already running" as const };
  return run.result;
}


/**
 * A flipped prize: the tokenised share stays in the vault and the winner is
 * paid its recorded value plus the flip premium, in SOL, at the live rate.
 */
async function payoutFlip(drawId: number, winner: string, usdAmount: number) {
  const db = await admin();
  if (!(usdAmount > 0)) return { sent: [], skipped: "nothing to pay" as const };

  const already = await db
    .from("prize_payouts")
    .select("id, status")
    .eq("draw_id", drawId)
    .eq("ticker", "SOL")
    .maybeSingle();
  if (already.data && already.data.status !== "failed") {
    return { sent: [], skipped: "already paid" as const };
  }

  const solUsd = await getSolUsd();
  if (!solUsd) return { sent: [], skipped: "no SOL price" as const };
  const amountSol = usdAmount / solUsd;

  const row = already.data
    ? already.data
    : (
        await db
          .from("prize_payouts")
          .insert({
            draw_id: drawId,
            winner_address: winner,
            ticker: "SOL",
            mint: WSOL_MINT,
            units: amountSol,
            value_usd: usdAmount,
            status: "pending",
          })
          .select("id, status")
          .single()
      ).data;
  if (!row) return { sent: [], skipped: "could not record payout" as const };

  try {
    const result = await transferSol(winner, amountSol);
    await db
      .from("prize_payouts")
      .update({
        status: "confirmed",
        tx_signature: result.signature,
        error: null,
        units: result.solSent,
        confirmed_at: new Date().toISOString(),
      })
      .eq("id", row.id);
    await logOp({
      kind: "payout",
      drawId,
      ticker: "SOL",
      mint: WSOL_MINT,
      units: result.solSent,
      usdAmount,
      txSignature: result.signature,
      status: "confirmed",
    });
    return {
      sent: [{ ticker: "SOL", units: result.solSent, signature: result.signature }],
      skipped: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "flip payout failed";
    await db.from("prize_payouts").update({ status: "failed", error: message }).eq("id", row.id);
    await logOp({
      kind: "payout",
      drawId,
      ticker: "SOL",
      mint: WSOL_MINT,
      units: amountSol,
      status: "failed",
      error: message,
    });
    return { sent: [], skipped: "flip payout failed" as const };
  }
}

/**
 * Step 5: send a settled draw's prize to its winner.
 *
 * The recipient is read from the settled draw, never from the request, so this
 * endpoint cannot be pointed at another wallet. Each asset pays once.
 */
export async function payoutDraw(drawId: number) {
  const db = await admin();

  const { resolveExpiredOutcomes } = await import("./outcome.server");
  await resolveExpiredOutcomes();

  const draw = await db
    .from("draws")
    .select("id, status, winner_address, outcome, flip_value_usd")
    .eq("id", drawId)
    .maybeSingle();

  if (!draw.data) return { sent: [], skipped: "unknown draw" as const };
  if (draw.data.status !== "settled" || !draw.data.winner_address) {
    return { sent: [], skipped: "draw has no settled winner" as const };
  }
  const winner = draw.data.winner_address as string;

  // A winner still inside their decision window is not paid yet.
  if (draw.data.outcome === "pending") {
    return { sent: [], skipped: "winner is still deciding" as const };
  }

  // Flipped: the vault keeps the position and pays SOL at value plus premium.
  if (draw.data.outcome === "flip") {
    return payoutFlip(drawId, winner, Number(draw.data.flip_value_usd ?? 0));
  }

  const items = await db
    .from("draw_prize_items")
    .select("ticker, name, units, value_usd")
    .eq("draw_id", drawId);

  const sent: { ticker: string; units: number; signature: string }[] = [];

  for (const item of items.data ?? []) {
    const asset = UNIVERSE.find((u) => u.ticker === item.ticker);
    if (!asset) continue;

    const already = await db
      .from("prize_payouts")
      .select("id, status")
      .eq("draw_id", drawId)
      .eq("ticker", asset.ticker)
      .maybeSingle();
    if (already.data && already.data.status !== "failed") continue;

    const units = Number(item.units);
    const valueUsd = Number(item.value_usd ?? 0);

    const row = already.data
      ? already.data
      : (
          await db
            .from("prize_payouts")
            .insert({
              draw_id: drawId,
              winner_address: winner,
              ticker: asset.ticker,
              mint: asset.mint,
              units,
              value_usd: valueUsd,
              status: "pending",
            })
            .select("id, status")
            .single()
        ).data;
    if (!row) continue;

    try {
      const result = await transferToken(asset.mint, winner, units);

      await db
        .from("prize_payouts")
        .update({
          status: "confirmed",
          tx_signature: result.signature,
          error: null,
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", row.id);

      await logOp({
        kind: "payout",
        drawId,
        ticker: asset.ticker,
        mint: asset.mint,
        units: result.unitsSent,
        usdAmount: valueUsd,
        txSignature: result.signature,
        status: "confirmed",
      });

      // The vault no longer owns what it just paid out.
      const holding = await db
        .from("vault_holdings")
        .select("id, units, cost_basis_usd")
        .eq("ticker", asset.ticker)
        .maybeSingle();
      if (holding.data) {
        const remaining = Math.max(0, Number(holding.data.units) - result.unitsSent);
        await db
          .from("vault_holdings")
          .update({
            units: remaining,
            cost_basis_usd: remaining === 0 ? 0 : Number(holding.data.cost_basis_usd),
            updated_at: new Date().toISOString(),
          })
          .eq("id", holding.data.id);
      }

      sent.push({ ticker: asset.ticker, units: result.unitsSent, signature: result.signature });
    } catch (err) {
      const message = err instanceof Error ? err.message : "transfer failed";
      await db
        .from("prize_payouts")
        .update({ status: "failed", error: message })
        .eq("id", row.id);
      await logOp({
        kind: "payout",
        drawId,
        ticker: asset.ticker,
        mint: asset.mint,
        units,
        status: "failed",
        error: message,
      });
    }
  }

  return { sent, skipped: null };
}

/**
 * Pays out every settled draw that still owes its winner. Locked, so a retry
 * or an overlapping cron fire cannot send the same prize twice.
 */
export async function payoutPendingDraws(limit = 5) {
  const { withJobLock } = await import("./locks.server");
  const run = await withJobLock("payout-draws", 300, async () => {
    const db = await admin();
    const due = await db
      .from("draws")
      .select("id")
      .eq("status", "settled")
      .neq("outcome", "pending")
      .not("winner_address", "is", null)
      .order("id", { ascending: false })
      .limit(limit);

    const results: { drawId: number; sent: number }[] = [];
    for (const row of due.data ?? []) {
      const out = await payoutDraw(row.id as number);
      if (out.sent.length) results.push({ drawId: row.id as number, sent: out.sent.length });
    }
    return results;
  });

  return run.ran ? run.result : [];
}

