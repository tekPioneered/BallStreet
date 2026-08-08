/**
 * Pre-launch dry run. Server only, gated behind TREASURY_HOOK_SECRET.
 *
 * $RAW does not exist yet, so there are no creator fees to claim and no holder
 * snapshot to take. This module exercises the exact same money path with an
 * explicit SOL amount and an explicit test entry, so the engine can be proven
 * end to end before the mint is live:
 *
 *   buy -> prize rows + vault stock -> entry -> settle -> payout.
 *
 * Nothing here is reachable once RAW_MINT is configured, and the spend is hard
 * capped well below the treasury cycle cap.
 */
import { getQuotes, getSolUsd } from "./prices.server";
import { pickAsset } from "./prize.server";
import { buySolTo, getSolBalance, getTreasuryAddress, SOL_FEE_BUFFER } from "./solana.server";

/** Ceiling for a single dry run. Testing never moves size. */
export const MAX_TEST_SOL = 0.5;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

function guardPreLaunch() {
  const mint = process.env["RAW_MINT"]?.trim();
  if (mint) throw new Error("dry run is disabled once RAW_MINT is configured");
}

/** Treasury address, live SOL balance, and the current open window. */
export async function testStatus() {
  const { ensureCurrentDraw } = await import("./raffle.server");
  const draw = await ensureCurrentDraw();
  const { map } = await (await import("./rarity.server")).liveRarityMap();
  const asset = pickAsset(draw.seed_hash as string, undefined, map);
  return {
    treasury: getTreasuryAddress(),
    solBalance: await getSolBalance(),
    solUsd: await getSolUsd(),
    draw: {
      id: draw.id,
      windowStart: draw.window_start,
      windowEnd: draw.window_end,
      status: draw.status,
      seedHash: draw.seed_hash,
    },
    drawnAsset: { ticker: asset.ticker, name: asset.name, mint: asset.mint },
  };
}

/**
 * Allocates SOL already sitting in the treasury to the prize reserve, the same
 * row a real fee claim writes. The close then spends it on the drawn asset.
 */
export async function testFund(solAmount: number) {
  guardPreLaunch();
  if (!(solAmount > 0) || solAmount > MAX_TEST_SOL) {
    throw new Error(`solAmount must be between 0 and ${MAX_TEST_SOL}`);
  }
  const db = await admin();
  const balance = await getSolBalance();
  if (balance - SOL_FEE_BUFFER < solAmount) {
    throw new Error(`treasury holds ${balance.toFixed(4)} SOL, not enough to allocate`);
  }
  const solUsd = await getSolUsd();
  await db.from("treasury_ops").insert({
    kind: "allocate",
    sol_amount: solAmount,
    usd_amount: solUsd ? solAmount * solUsd : null,
    status: "confirmed",
  });
  const { unspentPrizeSol } = await import("./treasury.server");
  return { allocatedSol: solAmount, reserveSol: await unspentPrizeSol() };
}

/**
 * Buys the window's drawn asset with an explicit SOL amount and records it as
 * the prize and as vault stock, exactly as a real cycle would.
 */

export async function testBuy(solAmount: number) {
  guardPreLaunch();
  if (!(solAmount > 0) || solAmount > MAX_TEST_SOL) {
    throw new Error(`solAmount must be between 0 and ${MAX_TEST_SOL}`);
  }

  const db = await admin();
  const { ensureCurrentDraw } = await import("./raffle.server");
  const draw = await ensureCurrentDraw();

  const balance = await getSolBalance();
  if (balance - SOL_FEE_BUFFER < solAmount) {
    throw new Error(`treasury holds ${balance.toFixed(4)} SOL, not enough for this run`);
  }

  const solUsd = await getSolUsd();
  const { map } = await (await import("./rarity.server")).liveRarityMap();
  const asset = pickAsset(draw.seed_hash as string, undefined, map);

  const result = await buySolTo(asset.mint, solAmount);
  const quote = (await getQuotes([asset.ticker])).get(asset.ticker);
  const valueUsd =
    quote && quote.price > 0
      ? result.unitsReceived * quote.price
      : solUsd
        ? result.solSpent * solUsd
        : 0;

  await db.from("treasury_ops").insert({
    kind: "buy",
    draw_id: draw.id,
    ticker: asset.ticker,
    mint: asset.mint,
    units: result.unitsReceived,
    sol_amount: result.solSpent,
    usd_amount: valueUsd,
    tx_signature: result.signature,
    status: "confirmed",
  });

  await db.from("draw_prize_items").delete().eq("draw_id", draw.id);
  await db.from("draw_prize_items").insert({
    draw_id: draw.id,
    ticker: asset.ticker,
    name: asset.name,
    units: result.unitsReceived,
    value_usd: valueUsd,
  });
  await db.from("draws").update({ prize_value_usd: valueUsd }).eq("id", draw.id);

  const existing = await db
    .from("vault_holdings")
    .select("id, units, cost_basis_usd")
    .eq("ticker", asset.ticker)
    .maybeSingle();

  if (existing.data) {
    await db
      .from("vault_holdings")
      .update({
        units: Number(existing.data.units) + result.unitsReceived,
        cost_basis_usd: Number(existing.data.cost_basis_usd) + valueUsd,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.data.id);
  } else {
    await db.from("vault_holdings").insert({
      ticker: asset.ticker,
      name: asset.name,
      units: result.unitsReceived,
      cost_basis_usd: valueUsd,
    });
  }

  return {
    drawId: draw.id,
    ticker: asset.ticker,
    name: asset.name,
    units: result.unitsReceived,
    solSpent: result.solSpent,
    valueUsd,
    signature: result.signature,
  };
}

/** Adds a single test entry to the current window. */
export async function testEnter(address: string) {
  guardPreLaunch();
  const db = await admin();
  const { ensureCurrentDraw } = await import("./raffle.server");
  const draw = await ensureCurrentDraw();
  await db
    .from("draw_entries")
    .upsert(
      { draw_id: draw.id, address, weight: 1 },
      { onConflict: "draw_id,address", ignoreDuplicates: true },
    );
  const entries = await db.from("draw_entries").select("address, weight").eq("draw_id", draw.id);
  return { drawId: draw.id, entries: entries.data ?? [] };
}

/**
 * Moves the current window's close to a few seconds out, so the live board can
 * be watched running the reveal in real time instead of being settled headless.
 */
export async function testSchedule(seconds: number) {
  guardPreLaunch();
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 600) : 30;
  const db = await admin();
  const { ensureCurrentDraw } = await import("./raffle.server");
  const draw = await ensureCurrentDraw();
  const windowEnd = new Date(Date.now() + s * 1000).toISOString();
  await db.from("draws").update({ window_end: windowEnd }).eq("id", draw.id);
  return { drawId: draw.id, windowEnd };
}

/**
 * Closes the current window early and settles it with the committed seed, so a
 * full hour does not have to elapse to see the draw resolve.
 */

export async function testSettle() {
  guardPreLaunch();
  const db = await admin();
  const { ensureCurrentDraw, settleDueDraws } = await import("./raffle.server");
  const draw = await ensureCurrentDraw();
  await db
    .from("draws")
    .update({ window_end: new Date(Date.now() - 1000).toISOString() })
    .eq("id", draw.id);
  const settled = await settleDueDraws();
  const after = await db
    .from("draws")
    .select("id, status, seed, winner_address, entry_count, prize_value_usd, outcome, outcome_deadline")
    .eq("id", draw.id)
    .maybeSingle();
  return { settled, draw: after.data };
}

/** Marks the settled winner as keeping the position and sends the prize. */
export async function testPayout(drawId: number) {
  guardPreLaunch();
  const db = await admin();
  await db
    .from("draws")
    .update({ outcome: "keep", outcome_chosen_at: new Date().toISOString() })
    .eq("id", drawId)
    .eq("status", "settled");
  const { payoutDraw } = await import("./treasury.server");
  return payoutDraw(drawId);
}

/**
 * Clears assets stranded in the treasury.
 *
 * Anything the treasury still holds either belongs to a winner who was not
 * actually paid, or belongs to nobody because its window voided. The first case
 * is re-sent; the second is sold back to SOL and allocated to the prize pool,
 * so no money is ever left parked in the vault.
 */
export async function sweepStranded() {
  guardPreLaunch();
  const db = await admin();
  const { UNIVERSE } = await import("./universe");
  const { getTokenBalance, transferToken, sellTokenToSol } = await import("./solana.server");
  const solUsd = await getSolUsd();

  const results: Record<string, unknown>[] = [];

  for (const asset of UNIVERSE) {
    const held = await getTokenBalance(asset.mint);
    // Anything under a cent of exposure is transfer dust, not a stranded prize.
    if (held <= 0) continue;
    const quote = (await getQuotes([asset.ticker])).get(asset.ticker);
    const usd = quote && quote.price > 0 ? held * quote.price : 0;
    if (usd < 0.25) continue;

    // Was this bought for a draw that ended with a real winner?
    const owed = await db
      .from("draws")
      .select("id, winner_address, status, draw_prize_items!inner(ticker)")
      .eq("status", "settled")
      .eq("draw_prize_items.ticker", asset.ticker)
      .not("winner_address", "is", null)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();

    try {
      if (owed.data?.winner_address) {
        const sent = await transferToken(asset.mint, owed.data.winner_address as string, held);
        await db.from("treasury_ops").insert({
          kind: "payout",
          draw_id: owed.data.id as number,
          ticker: asset.ticker,
          mint: asset.mint,
          units: sent.unitsSent,
          usd_amount: usd,
          tx_signature: sent.signature,
          status: "confirmed",
        });
        results.push({ ticker: asset.ticker, action: "sent", to: owed.data.winner_address, usd });
      } else {
        const sold = await sellTokenToSol(asset.mint, held);
        await db.from("treasury_ops").insert({
          kind: "allocate",
          ticker: asset.ticker,
          mint: asset.mint,
          units: sold.unitsSold,
          sol_amount: sold.solReceived,
          usd_amount: solUsd ? sold.solReceived * solUsd : usd,
          tx_signature: sold.signature,
          status: "confirmed",
        });
        results.push({ ticker: asset.ticker, action: "returned to pool", usd });
      }
      await db
        .from("vault_holdings")
        .update({ units: 0, cost_basis_usd: 0, updated_at: new Date().toISOString() })
        .eq("ticker", asset.ticker);
    } catch (err) {
      results.push({
        ticker: asset.ticker,
        action: "failed",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const { unspentPrizeSol } = await import("./treasury.server");
  return { swept: results, reserveSol: await unspentPrizeSol() };
}


/**
 * Retries the transfer for a settled draw and surfaces the raw failure, logs
 * included. Dry run only: the recipient is read from the settled draw.
 */
export async function testTransferDebug(drawId: number) {
  guardPreLaunch();
  const db = await admin();
  const draw = await db
    .from("draws")
    .select("winner_address")
    .eq("id", drawId)
    .maybeSingle();
  const item = await db
    .from("draw_prize_items")
    .select("ticker, units")
    .eq("draw_id", drawId)
    .maybeSingle();
  if (!draw.data?.winner_address || !item.data) return { error: "nothing to transfer" };

  const { UNIVERSE } = await import("./universe");
  const asset = UNIVERSE.find((u) => u.ticker === item.data!.ticker);
  if (!asset) return { error: "unknown asset" };

  const { transferToken } = await import("./solana.server");
  try {
    return await transferToken(
      asset.mint,
      draw.data.winner_address as string,
      Number(item.data.units),
    );
  } catch (err) {
    const e = err as { message?: string; logs?: string[]; name?: string };
    return {
      error: e?.message || String(err),
      name: e?.name ?? null,
      logs: e?.logs ?? null,
      stack: (err as Error)?.stack?.split("\n").slice(0, 6) ?? null,
    };
  }
}
