/**
 * Golden hour. Server only.
 *
 * Once per UTC day one window pays double and draws only from the Prime slots.
 * Which window is not announced. A seed is generated when the day opens and its
 * sha256 is published immediately; when the day is over the seed is revealed and
 * anyone can recompute the hour and check it against the draw that was marked
 * golden while it was live.
 *
 * The commitment is what makes this honest: the hour is fixed before the first
 * window of the day opens and cannot be moved afterwards.
 */
import { createHash, randomBytes } from "crypto";

export const GOLDEN_PRIZE_SHARE = 1;

function sha256(input: string) {
  return createHash("sha256").update(input).digest("hex");
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export function dayKeyFor(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/** The golden hour of a day, 0 to 23, derived from that day's seed. */
export function goldenHourFromSeed(seed: string) {
  return parseInt(sha256(`${seed}:hour`).slice(0, 8), 16) % 24;
}

/** Creates the day's commitment if it does not exist, and returns the secret hour. */
export async function ensureGoldenDay(day = dayKeyFor()) {
  const db = await admin();

  const existing = await db
    .from("golden_day_seeds")
    .select("seed")
    .eq("day", day)
    .maybeSingle();

  if (existing.data) {
    return { day, seed: existing.data.seed as string, hour: goldenHourFromSeed(existing.data.seed as string) };
  }

  const seed = randomBytes(32).toString("hex");
  const inserted = await db.from("golden_day_seeds").insert({ day, seed });

  if (inserted.error) {
    const again = await db
      .from("golden_day_seeds")
      .select("seed")
      .eq("day", day)
      .single();
    const s = again.data?.seed as string;
    return { day, seed: s, hour: goldenHourFromSeed(s) };
  }

  await db
    .from("golden_days")
    .upsert({ day, seed_hash: sha256(seed) }, { onConflict: "day" });

  return { day, seed, hour: goldenHourFromSeed(seed) };
}

/** True when the given window start is the day's golden hour. */
export async function isGoldenWindow(windowStart: Date) {
  const { hour } = await ensureGoldenDay(dayKeyFor(windowStart));
  return windowStart.getUTCHours() === hour;
}

/** Publishes the seed and hour for every day that has fully elapsed. */
export async function revealFinishedDays() {
  const db = await admin();
  const today = dayKeyFor();

  const pending = await db
    .from("golden_days")
    .select("day")
    .is("seed", null)
    .lt("day", today)
    .order("day", { ascending: false })
    .limit(7);

  for (const row of pending.data ?? []) {
    const seedRow = await db
      .from("golden_day_seeds")
      .select("seed")
      .eq("day", row.day)
      .maybeSingle();
    if (!seedRow.data) continue;
    const seed = seedRow.data.seed as string;
    await db
      .from("golden_days")
      .update({ seed, golden_hour: goldenHourFromSeed(seed) })
      .eq("day", row.day);
  }
}

export type GoldenState = {
  /** Today's published commitment. The hour it hides is not readable yet. */
  day: string;
  commitHash: string;
  /** Whether a golden window has already run today, and which one. */
  spentHour: number | null;
  /** Yesterday's revealed proof, so the commitment can be checked. */
  lastProof: { day: string; seed: string; seedHash: string; hour: number } | null;
};

/** Everything the board may know about golden hour without leaking today's. */
export async function readGoldenState(): Promise<GoldenState> {
  const db = await admin();
  const day = dayKeyFor();
  await ensureGoldenDay(day);
  await revealFinishedDays();

  const [todayRow, proofRow, spent] = await Promise.all([
    db.from("golden_days").select("seed_hash").eq("day", day).maybeSingle(),
    db
      .from("golden_days")
      .select("day, seed, seed_hash, golden_hour")
      .not("seed", "is", null)
      .order("day", { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from("draws")
      .select("window_start")
      .eq("is_golden", true)
      .gte("window_start", `${day}T00:00:00.000Z`)
      .order("window_start", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    day,
    commitHash: (todayRow.data?.seed_hash as string) ?? "",
    spentHour: spent.data
      ? new Date(spent.data.window_start as string).getUTCHours()
      : null,
    lastProof: proofRow.data
      ? {
          day: proofRow.data.day as string,
          seed: proofRow.data.seed as string,
          seedHash: proofRow.data.seed_hash as string,
          hour: proofRow.data.golden_hour as number,
        }
      : null,
  };
}
