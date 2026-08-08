/**
 * Raffle engine. Server only.
 *
 * One draw every 30 minutes (UTC, on the hour and the half). A seed is committed (sha256) when the window opens and
 * revealed when it settles, so any winner can be recomputed by hand.
 */
import { createHash, randomBytes } from "crypto";

export type DrawRow = {
  id: number;
  window_start: string;
  window_end: string;
  status: string;
  seed: string | null;
  seed_hash: string;
  winner_address: string | null;
  entry_count: number;
  prize_value_usd: string | number;
  settled_at: string | null;
};

export type PrizeItem = {
  ticker: string;
  name: string;
  units: string | number;
  value_usd: string | number;
};

function sha256(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

/** Length of one draw window. Two windows per UTC hour, on the hour and the half. */
export const WINDOW_MS = 1_800_000;

export function windowStartFor(now = new Date()) {
  const d = new Date(now);
  d.setUTCMinutes(d.getUTCMinutes() < 30 ? 0 : 30, 0, 0);
  return d;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Returns the open draw for the current hour, creating it if needed. */
export async function ensureCurrentDraw(from = windowStartFor()): Promise<DrawRow> {
  const db = await admin();
  const start = from;
  const end = new Date(start.getTime() + WINDOW_MS);

  const existing = await db
    .from("draws")
    .select("*")
    .eq("window_start", start.toISOString())
    .maybeSingle();

  if (existing.data) {
    // A window that has already settled is not the live one, even if the clock
    // still sits inside its slot. Roll forward to the next boundary that has
    // not passed, so the board never sits on a closed draw at 00:00.
    if (existing.data.status !== "open") {
      const nextMs = Math.max(start.getTime() + WINDOW_MS, windowStartFor().getTime());
      if (nextMs <= start.getTime()) return existing.data as DrawRow;
      return ensureCurrentDraw(new Date(nextMs));
    }
    return existing.data as DrawRow;
  }




  const seed = randomBytes(32).toString("hex");
  // Golden hour is shelved for now: every window is an ordinary window.
  const isGolden = false;
  const inserted = await db
    .from("draws")
    .insert({
      window_start: start.toISOString(),
      window_end: end.toISOString(),
      status: "open",
      seed_hash: sha256(seed),
      is_golden: isGolden,
    })
    .select("*")
    .single();

  if (inserted.error) {
    // Another request created it in the same tick.
    const again = await db
      .from("draws")
      .select("*")
      .eq("window_start", start.toISOString())
      .single();
    return again.data as DrawRow;
  }

  await db.from("draw_seeds").insert({ draw_id: inserted.data.id, seed });

  // Before the mint is live there is no holder snapshot to enter people
  // automatically, so the previous window's test entries carry forward. Without
  // this a window closes with an empty field and voids instead of drawing.
  const { getMint } = await import("./holders.server");
  if (!getMint()) {
    const prev = await db
      .from("draws")
      .select("id")
      .lt("id", inserted.data.id)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (prev.data) {
      const carried = await db
        .from("draw_entries")
        .select("address, weight")
        .eq("draw_id", prev.data.id);
      const rows = (carried.data ?? []).map((e) => ({
        draw_id: inserted.data.id as number,
        address: e.address as string,
        weight: Number(e.weight),
      }));
      if (rows.length) await db.from("draw_entries").insert(rows);
    }
  }

  return inserted.data as DrawRow;
}


/**
 * Winner selection: sha256(seed + ":" + drawId) reduced over the cumulative
 * entry weights, entries ordered by id. Deterministic and checkable.
 */
export function pickWinner(
  seed: string,
  drawId: number,
  entries: { address: string; weight: number }[],
) {
  const total = entries.reduce((s, e) => s + e.weight, 0);
  if (total <= 0) return null;
  const digest = sha256(`${seed}:${drawId}`);
  // 13 hex chars keeps the value inside Number.MAX_SAFE_INTEGER.
  const draw = parseInt(digest.slice(0, 13), 16) / 2 ** 52;
  let cursor = draw * total;
  for (const e of entries) {
    cursor -= e.weight;
    if (cursor <= 0) return e.address;
  }
  return entries[entries.length - 1]!.address;
}

/** The point on the weight line this seed lands on, as a fraction of the total. */
export function drawFraction(seed: string, drawId: number) {
  const digest = sha256(`${seed}:${drawId}`);
  // 13 hex chars keeps the value inside Number.MAX_SAFE_INTEGER.
  return parseInt(digest.slice(0, 13), 16) / 2 ** 52;
}

/**
 * The same weighted walk, run inside the database.
 *
 * Reading every entry row into the worker would stop at the first page once
 * $RAW has more holders than a single fetch returns, which would quietly limit
 * winning to the earliest wallets. The database walks the whole set.
 */
export async function pickWinnerForDraw(seed: string, drawId: number) {
  const db = await admin();
  const { data, error } = await db.rpc("pick_entry_at", {
    _draw_id: drawId,
    _fraction: drawFraction(seed, drawId),
  });
  if (error) throw new Error(`winner walk failed: ${error.message}`);
  return (data as string | null) ?? null;
}


/**
 * Phase one of a close: pick the asset and the winning wallet. Both are pure
 * computation from the committed seed and the entry snapshot, so this returns
 * in milliseconds and both reels can land immediately. The purchase and the
 * transfer follow in the background and cannot change either result.
 */
export async function revealDueDraws() {
  const db = await admin();
  const now = new Date().toISOString();
  const { pickAsset } = await import("./prize.server");
  const { baselineRarityMap } = await import("./universe");

  const due = await db
    .from("draws")
    .select("id, seed_hash, drawn_ticker, winner_address, is_golden")
    .eq("status", "open")
    .lt("window_end", now);

  const revealed: { id: number; ticker: string; winner: string | null }[] = [];
  const bands = baselineRarityMap();

  for (const row of due.data ?? []) {
    const id = row.id as number;
    const patch: {
      drawn_ticker?: string;
      winner_address?: string;
      entry_count?: number;
    } = {};

    let ticker = (row.drawn_ticker as string | null) ?? null;
    if (!ticker) {
      ticker = pickAsset(
        row.seed_hash as string,
        row.is_golden ? ["Prime"] : undefined,
        bands,
      ).ticker;
      patch.drawn_ticker = ticker;
    }

    // The wallet is drawn from the entry set as it stood at the close, using
    // the revealed seed. No chain call is involved, so the second reel lands
    // right after the first instead of waiting on the swap.
    let winner = (row.winner_address as string | null) ?? null;
    if (!winner) {
      const seedRow = await db
        .from("draw_seeds")
        .select("seed")
        .eq("draw_id", id)
        .maybeSingle();
      const stat = await db.rpc("draw_entry_stats", { _draw_id: id }).maybeSingle();
      const count = Number(
        (stat.data as { entry_count?: number } | null)?.entry_count ?? 0,
      );
      if (seedRow.data && count > 0) {
        winner = await pickWinnerForDraw(seedRow.data.seed as string, id);
        if (winner) {
          patch.winner_address = winner;
          patch.entry_count = count;
        }
      }
    }


    if (Object.keys(patch).length) {
      await db.from("draws").update(patch).eq("id", id);
      invalidateBoard();
    }
    revealed.push({ id, ticker: ticker!, winner });
  }

  return revealed;
}


/** Settles every open draw whose window has closed. */
export async function settleDueDraws() {
  await revealDueDraws();
  const { withJobLock } = await import("./locks.server");
  const run = await withJobLock("settle-draws", 50, settleDueDrawsLocked);
  if (run.ran && Array.isArray(run.result) && run.result.length) invalidateBoard();
  return run.ran ? run.result : [];
}


/** Money movement and winner selection run under one cross-worker lock. */
async function settleDueDrawsLocked() {
  const db = await admin();
  const now = new Date().toISOString();

  const due = await db
    .from("draws")
    .select("id, winner_address")
    .eq("status", "open")
    .lt("window_end", now);

  const settled: number[] = [];

  for (const row of due.data ?? []) {
    const seedRow = await db
      .from("draw_seeds")
      .select("seed")
      .eq("draw_id", row.id)
      .maybeSingle();
    if (!seedRow.data) continue;

    // The winning wallet is locked at the close by the reveal pass. Settlement
    // never re-draws it; it only snapshots entries when the reveal had none.
    let winner = (row as { winner_address?: string | null }).winner_address ?? null;

    if (!winner) {
      try {
        const { snapshotHoldersIntoDraw } = await import("./holders.server");
        await snapshotHoldersIntoDraw(row.id);
      } catch {
        // A failed snapshot must not settle the draw against a stale entry set.
        continue;
      }
    }

    const stat = await db.rpc("draw_entry_stats", { _draw_id: row.id }).maybeSingle();
    const entryTotal = Number((stat.data as { entry_count?: number } | null)?.entry_count ?? 0);

    if (!winner && entryTotal > 0) {
      winner = await pickWinnerForDraw(seedRow.data.seed as string, row.id);
    }


    // No entries means nobody is owed anything. Void before spending: buying an
    // asset for a window with no winner would strand it in the treasury and
    // take the money out of the pool for good.
    if (!winner) {
      await db
        .from("draws")
        .update({
          status: "void",
          seed: seedRow.data.seed,
          entry_count: 0,
          settled_at: new Date().toISOString(),
          outcome: "none",
        })
        .eq("id", row.id);
      continue;
    }

    // The asset is bought only once a winner exists, so every purchase has a
    // destination. On-chain order: asset draw -> buy -> transfer.
    const { buyPrizeBasket } = await import("./treasury.server");
    const purchase = await buyPrizeBasket(row.id);
    if (!purchase.bought.length) {
      // Too little budget to buy anything worth paying out: leave the window
      // open-ended and carry the reserve rather than voiding a real winner.
      if (purchase.skipped === "budget carried to the next hour") {
        await db
          .from("draws")
          .update({
            status: "void",
            seed: seedRow.data.seed,
            entry_count: entryTotal,
            settled_at: new Date().toISOString(),
            outcome: "none",
          })
          .eq("id", row.id);
      }
      continue;
    }

    await db
      .from("draws")
      .update({
        status: "settled",
        seed: seedRow.data.seed,
        winner_address: winner,
        entry_count: entryTotal,
        settled_at: new Date().toISOString(),
        // There is no decision window. A settled draw is owed immediately, so
        // the outcome is final at settlement and payout runs in the same pass.
        outcome: "keep",
        outcome_deadline: null,
      })
      .eq("id", row.id);



    settled.push(row.id);
  }

  // Pay every draw settled in this pass before returning, so a winner is never
  // shown as owed-but-unpaid.
  if (settled.length) {
    const { payoutDraw } = await import("./treasury.server");
    for (const id of settled) {
      try {
        await payoutDraw(id);
      } catch {
        // Swept below on this and every later pass.
      }
    }
  }

  // Sweep anything still owed from an earlier pass. This runs on every
  // settlement check rather than only from the payout hook, so a transient RPC
  // failure is retried within seconds instead of waiting for the next cron.
  try {
    const { payoutPendingDraws } = await import("./treasury.server");
    await payoutPendingDraws(3);
  } catch {
    // Never let a payout retry block the board.
  }


  await ensureCurrentDraw();
  return settled;
}

/** Live snapshots are throttled so a busy page is not a busy RPC node. */
let lastLiveSnapshot = { drawId: 0, at: 0 };
const LIVE_SNAPSHOT_TTL_MS = 60_000;

/**
 * All time totals, computed by the database rather than by pulling every
 * settled draw into the worker. Memoised briefly so a busy page does not turn
 * into one query per visitor.
 */
let statsMemo: { at: number; value: { draws: number; paidUsd: number; biggestUsd: number } } | null =
  null;
const STATS_TTL_MS = 30_000;

export async function readProtocolStats() {
  if (statsMemo && Date.now() - statsMemo.at < STATS_TTL_MS) return statsMemo.value;
  const db = await admin();
  const { data, error } = await db.rpc("protocol_stats");
  const row = Array.isArray(data) ? data[0] : data;
  const value = error
    ? (statsMemo?.value ?? { draws: 0, paidUsd: 0, biggestUsd: 0 })
    : {
        draws: Number(row?.draws ?? 0),
        paidUsd: Number(row?.paid_usd ?? 0),
        biggestUsd: Number(row?.biggest_usd ?? 0),
      };
  statsMemo = { at: Date.now(), value };
  return value;
}

/**
 * Anonymous board reads are identical for everyone, so they are served from a
 * short shared memo. Traffic scales without multiplying database work; a read
 * with an address always computes fresh.
 */
let boardMemo: { at: number; value: Awaited<ReturnType<typeof computeBoard>> } | null = null;
const BOARD_TTL_MS = 5_000;

/**
 * Drops the shared memo. Called the moment a window reveals or settles, so the
 * new draw, the new winner and the reduced reserve appear on the next read
 * instead of a stale board being served for the rest of the memo window.
 */
export function invalidateBoard() {
  boardMemo = null;
}

export async function readBoard(address?: string) {
  if (address) return computeBoard(address);
  if (boardMemo && Date.now() - boardMemo.at < BOARD_TTL_MS) return boardMemo.value;
  const value = await computeBoard();
  boardMemo = { at: Date.now(), value };
  return value;
}


/** Everything the board renders, in one read. */
async function computeBoard(address?: string) {
  const db = await admin();
  // Only the fast phase runs on a read. The heavy settlement pass is driven by
  // the client's settle call and the cron job, so a board read is never blocked
  // behind an on-chain swap.
  await revealDueDraws();

  const current = await ensureCurrentDraw();


  const { getMint, snapshotHoldersIntoDraw } = await import("./holders.server");
  const holderMode = Boolean(getMint());

  // Keep the open window's entry list roughly current so the board shows the
  // real holder set, not a stale one. Settlement re-reads it at the close.
  if (
    holderMode &&
    (lastLiveSnapshot.drawId !== current.id ||
      Date.now() - lastLiveSnapshot.at > LIVE_SNAPSHOT_TTL_MS)
  ) {
    lastLiveSnapshot = { drawId: current.id, at: Date.now() };
    try {
      await snapshotHoldersIntoDraw(current.id);
    } catch {
      // Show the last good entry set rather than an empty board.
    }
  }


  const [stat, top, prizes, log, mine, settledAll, feed, payouts] = await Promise.all([
    // Counts and totals are computed in the database. A row fetch would stop at
    // the first page, which would silently misreport odds once $RAW has more
    // holders than one page of rows.
    db.rpc("draw_entry_stats", { _draw_id: current.id }).maybeSingle(),
    db.rpc("draw_top_holders", { _draw_id: current.id, _limit: 20 }),

    db
      .from("draw_prize_items")
      .select("ticker, name, units, value_usd")
      .eq("draw_id", current.id),
    db
      .from("draws")
      .select("id, window_end, winner_address, prize_value_usd, entry_count, status, seed, seed_hash")
      .in("status", ["settled", "void"])
      .order("window_end", { ascending: false })
      .limit(8),
    address
      ? db
          .from("draw_entries")
          .select("weight")
          .eq("draw_id", current.id)
          .eq("address", address)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    // Only the biggest settled draws are needed for the leaderboard; the all
    // time totals come from the database aggregate below.
    db
      .from("draws")
      .select("id, prize_value_usd, winner_address")
      .eq("status", "settled")
      .order("prize_value_usd", { ascending: false })
      .limit(25),

    db
      .from("draw_prize_items")
      .select("ticker, name, units, value_usd, created_at, draw_id")
      .order("id", { ascending: false })
      .limit(12),
    db
      .from("prize_payouts")
      .select("draw_id, ticker, tx_signature, status, value_usd")
      .order("id", { ascending: false })
      .limit(50),
  ]);

  const { readGoldenState } = await import("./golden.server");
  const { readPendingDecision } = await import("./outcome.server");
  const { unspentPrizeSol } = await import("./treasury.server");
  const { getSolUsd } = await import("./prices.server");
  const [golden, decision, reserveSol, solUsd, stats] = await Promise.all([
    readGoldenState(),
    address ? readPendingDecision(address) : Promise.resolve(null),
    unspentPrizeSol().catch(() => 0),
    getSolUsd().catch(() => null),
    readProtocolStats().catch(() => ({ draws: 0, paidUsd: 0, biggestUsd: 0 })),
  ]);


  const statRow = (stat.data ?? null) as { entry_count: number; total_weight: number } | null;
  const entryCount = Number(statRow?.entry_count ?? 0);
  const totalWeight = Number(statRow?.total_weight ?? 0);
  const entryList = ((top.data ?? []) as { address: string; weight: number }[]).map((e) => ({
    address: e.address,
    weight: Number(e.weight),
  }));
  const myWeight = mine.data ? Number((mine.data as { weight: number }).weight) : 0;


  const settledRows = settledAll.data ?? [];
  const paidUsd = stats.paidUsd;
  const biggest = stats.biggestUsd;


  /** Confirmed transfer per draw, so the board can link the proof on chain. */
  const payoutByDraw = new Map<
    number,
    { ticker: string; tx: string | null; status: string }
  >();
  for (const p of payouts.data ?? []) {
    const key = p.draw_id as number;
    if (payoutByDraw.has(key)) continue;
    payoutByDraw.set(key, {
      ticker: p.ticker as string,
      tx: (p.tx_signature as string | null) ?? null,
      status: p.status as string,
    });
  }

  const topDraws = [...settledRows]
    .filter((d) => d.winner_address)
    .sort((a, b) => Number(b.prize_value_usd ?? 0) - Number(a.prize_value_usd ?? 0))
    .slice(0, 5)
    .map((d) => ({
      id: d.id as number,
      winner: d.winner_address as string,
      prizeValueUsd: Number(d.prize_value_usd ?? 0),
      ticker: payoutByDraw.get(d.id as number)?.ticker ?? null,
      tx: payoutByDraw.get(d.id as number)?.tx ?? null,
    }));

  /**
   * The most recent settled draw, with everything needed to replay the two
   * reels on screen: the asset that landed and the entry list it was drawn
   * from. Without this a visitor who was not watching at the close never sees
   * the run happen.
   */
  const lastSettled = (log.data ?? []).find((d) => d.winner_address) ?? null;
  let lastDraw: {
    id: number;
    closedAt: string;
    winner: string;
    ticker: string | null;
    name: string | null;
    valueUsd: number;
    tx: string | null;
    candidates: { address: string; winPct: number }[];
    fieldPct: number;
    fieldCount: number;
    winnerPct: number;
  } | null = null;


  if (lastSettled) {
    const lastId = lastSettled.id as number;
    const winnerAddr = lastSettled.winner_address as string;
    const [lastStat, lastTop, lastItem, winnerShare] = await Promise.all([
      db.rpc("draw_entry_stats", { _draw_id: lastId }).maybeSingle(),
      db.rpc("draw_top_holders", { _draw_id: lastId, _limit: 24 }),
      db
        .from("draw_prize_items")
        .select("ticker, name, value_usd")
        .eq("draw_id", lastId)
        .maybeSingle(),
      db.rpc("draw_entry_share", { _draw_id: lastId, _address: winnerAddr }),
    ]);
    const lastStatRow = (lastStat.data ?? null) as
      | { entry_count: number; total_weight: number }
      | null;
    const weightSum = Number(lastStatRow?.total_weight ?? 0);
    const rows = ((lastTop.data ?? []) as { address: string; weight: number }[]).map((e) => ({
      address: e.address,
      winPct: weightSum ? (Number(e.weight) / weightSum) * 100 : 0,
    }));
    const shown = rows.reduce((s, r) => s + r.winPct, 0);
    lastDraw = {
      id: lastId,
      closedAt: lastSettled.window_end as string,
      winner: winnerAddr,
      ticker: (lastItem.data?.ticker as string | undefined) ?? null,
      name: (lastItem.data?.name as string | undefined) ?? null,
      valueUsd: Number(lastItem.data?.value_usd ?? lastSettled.prize_value_usd ?? 0),
      tx: payoutByDraw.get(lastId)?.tx ?? null,
      candidates: rows,
      /** Everyone outside the listed wallets, so the odds bar always totals 100. */
      fieldPct: Math.max(0, 100 - shown),
      fieldCount: Math.max(0, Number(lastStatRow?.entry_count ?? 0) - rows.length),
      winnerPct: Number(winnerShare.data ?? 0),
    };
  }


  return {
    lastDraw,

    /**
     * "holders" once a mint is configured: entry is automatic and weighted by
     * balance. "manual" is the pre-launch test path.
     */
    entryMode: holderMode ? ("holders" as const) : ("manual" as const),
    draw: {
      id: current.id,
      windowStart: current.window_start,
      windowEnd: current.window_end,
      seedHash: current.seed_hash,
      /** Set the moment the window closes, before the purchase settles. */
      drawnTicker:
        ((current as DrawRow & { drawn_ticker?: string | null }).drawn_ticker as
          | string
          | null) ?? null,

      /** Locked at the same moment as the ticker, before the transfer lands. */
      drawnWinner:
        ((current as DrawRow & { winner_address?: string | null }).winner_address as
          | string
          | null) ?? null,
      prizeValueUsd: Number(current.prize_value_usd ?? 0),
      isGolden: Boolean((current as DrawRow & { is_golden?: boolean }).is_golden),
    },
    golden,
    /** Prize budget claimed but not yet spent. This is what a Prime hour empties. */
    reserve: { sol: reserveSol, usd: solUsd ? reserveSol * solUsd : null },
    decision,
    entryCount,
    totalWeight,
    myWeight,
    entered: myWeight > 0,

    /**
     * Leaderboard for the open window. Shares are measured against the full
     * entry weight from the database, so the listed wallets stay correct no
     * matter how many holders sit below them.
     */
    topHolders: entryList.map((e) => ({
      address: e.address,
      weight: e.weight,
      holdPct: totalWeight ? (e.weight / totalWeight) * 100 : 0,
      winPct: totalWeight ? (e.weight / totalWeight) * 100 : 0,
    })),
    /** Everyone below the listed wallets, kept honest as one aggregate. */
    field: {
      count: Math.max(0, entryCount - entryList.length),
      pct: totalWeight
        ? Math.max(0, 100 - (entryList.reduce((s, e) => s + e.weight, 0) / totalWeight) * 100)
        : 0,
    },

    prizes: (prizes.data ?? []).map((p) => ({
      ticker: p.ticker as string,
      name: p.name as string,
      units: Number(p.units),
      valueUsd: Number(p.value_usd),
    })),
    vaultFeed: (feed.data ?? []).map((p) => ({
      drawId: p.draw_id as number,
      ticker: p.ticker as string,
      name: p.name as string,
      units: Number(p.units),
      valueUsd: Number(p.value_usd),
      at: p.created_at as string,
    })),
    allTime: {
      draws: stats.draws,
      paidUsd,
      biggestUsd: biggest,
    },

    topDraws,
    log: (log.data ?? []).map((d) => ({
      id: d.id as number,
      closedAt: d.window_end as string,
      winner: d.winner_address as string | null,
      prizeValueUsd: Number(d.prize_value_usd ?? 0),
      entryCount: d.entry_count as number,
      status: d.status as string,
      seed: d.seed as string | null,
      seedHash: d.seed_hash as string,
      ticker: payoutByDraw.get(d.id as number)?.ticker ?? null,
      tx: payoutByDraw.get(d.id as number)?.tx ?? null,
    })),
  };
}


/**
 * Pre-launch test entry: one address, one entry, current window only.
 * Refused once a mint is configured, because from that point the entry set is
 * the holder snapshot and nothing may be inserted by hand.
 */
export async function enterCurrentDraw(address: string) {
  const { getMint } = await import("./holders.server");
  if (getMint()) {
    throw new Error("Entry is automatic: holders are entered by balance snapshot");
  }
  const db = await admin();
  await settleDueDraws();
  const current = await ensureCurrentDraw();
  await db
    .from("draw_entries")
    .upsert(
      { draw_id: current.id, address, weight: 1 },
      { onConflict: "draw_id,address", ignoreDuplicates: true },
    );
  return readBoard(address);
}

