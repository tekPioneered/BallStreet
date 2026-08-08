/**
 * Hold or flip. Server only.
 *
 * When a draw settles the winner gets one real decision and a short clock:
 * keep the tokenised share, or flip it back to the treasury at spot plus a
 * premium and be paid in SOL. Keeping is the default, so doing nothing is safe.
 *
 * The choice is authorised by an ed25519 signature from the winning wallet over
 * a message that names the draw, the choice and the deadline. Nothing else is
 * accepted, so a decision cannot be made on someone else's behalf and cannot be
 * replayed onto a different draw.
 */

/** Paid on top of the position's recorded value when a winner flips. */
export const FLIP_PREMIUM = 0.05;

/** How long a winner has to decide before the prize is simply sent to them. */
export const DECISION_WINDOW_MS = 30 * 60_000;

export type Choice = "keep" | "flip";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** The exact text a winner signs. Any deviation fails verification. */
export function outcomeMessage(drawId: number, choice: Choice, deadlineIso: string) {
  return `RAW draw #${drawId}\nchoice: ${choice}\ndeadline: ${deadlineIso}`;
}

async function verifySignature(address: string, message: string, signatureB58: string) {
  const bs58 = (await import("bs58")).default;
  let pubkey: Uint8Array;
  let signature: Uint8Array;
  try {
    pubkey = bs58.decode(address);
    signature = bs58.decode(signatureB58);
  } catch {
    return false;
  }
  if (pubkey.length !== 32 || signature.length !== 64) return false;

  try {
    const key = await crypto.subtle.importKey("raw", pubkey as BufferSource, { name: "Ed25519" }, false, [
      "verify",
    ]);
    return await crypto.subtle.verify(
      "Ed25519",
      key,
      signature as BufferSource,
      new TextEncoder().encode(message) as BufferSource,
    );
  } catch {
    return false;
  }
}

/** Any decision window that ran out defaults to keeping the position. */
export async function resolveExpiredOutcomes() {
  const db = await admin();
  await db
    .from("draws")
    .update({ outcome: "keep" })
    .eq("outcome", "pending")
    .lt("outcome_deadline", new Date().toISOString());
}

export async function chooseDrawOutcome(input: {
  drawId: number;
  address: string;
  choice: Choice;
  signature: string;
}) {
  const db = await admin();

  const draw = await db
    .from("draws")
    .select("id, status, winner_address, outcome, outcome_deadline, prize_value_usd")
    .eq("id", input.drawId)
    .maybeSingle();

  if (!draw.data) throw new Error("Unknown draw");
  if (draw.data.status !== "settled" || !draw.data.winner_address) {
    throw new Error("That draw has no settled winner");
  }
  if (draw.data.winner_address !== input.address) {
    throw new Error("That wallet did not win this draw");
  }
  if (draw.data.outcome !== "pending") {
    throw new Error("This draw is already decided");
  }
  const deadline = draw.data.outcome_deadline as string | null;
  if (!deadline || new Date(deadline).getTime() < Date.now()) {
    throw new Error("The decision window has closed");
  }

  const ok = await verifySignature(
    input.address,
    outcomeMessage(input.drawId, input.choice, deadline),
    input.signature,
  );
  if (!ok) throw new Error("Signature does not match this wallet");

  const valueUsd = Number(draw.data.prize_value_usd ?? 0);

  await db
    .from("draws")
    .update({
      outcome: input.choice,
      outcome_chosen_at: new Date().toISOString(),
      flip_value_usd: input.choice === "flip" ? valueUsd * (1 + FLIP_PREMIUM) : null,
    })
    .eq("id", input.drawId)
    .eq("outcome", "pending");

  return { drawId: input.drawId, choice: input.choice };
}

/** The open decision for a wallet, if it has one. */
export async function readPendingDecision(address: string) {
  const db = await admin();
  await resolveExpiredOutcomes();

  const row = await db
    .from("draws")
    .select("id, prize_value_usd, outcome_deadline, is_golden")
    .eq("winner_address", address)
    .eq("outcome", "pending")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!row.data) return null;

  const items = await db
    .from("draw_prize_items")
    .select("ticker, name, units, value_usd")
    .eq("draw_id", row.data.id);

  const item = items.data?.[0];
  const deadline = row.data.outcome_deadline as string;

  return {
    drawId: row.data.id as number,
    deadline,
    isGolden: Boolean(row.data.is_golden),
    valueUsd: Number(row.data.prize_value_usd ?? 0),
    flipUsd: Number(row.data.prize_value_usd ?? 0) * (1 + FLIP_PREMIUM),
    ticker: (item?.ticker as string) ?? null,
    name: (item?.name as string) ?? null,
    units: item ? Number(item.units) : null,
    keepMessage: outcomeMessage(row.data.id as number, "keep", deadline),
    flipMessage: outcomeMessage(row.data.id as number, "flip", deadline),
  };
}
