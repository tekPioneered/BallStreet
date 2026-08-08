/**
 * Holder snapshot. Server only.
 *
 * Entries are not something a user submits. At the moment a window closes we
 * read every token account for the $RAW mint straight from an RPC node and
 * write one entry per holder, weighted by the balance they actually held.
 * Nothing is estimated and nothing is self reported.
 *
 * The mint is configuration, not code, so the same engine can be pointed at a
 * live mint for end to end testing before $RAW exists.
 */

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

/** Empty accounts are skipped; a balance of zero is not a holder. */
const MIN_BALANCE = 1;


export type Holder = { address: string; balance: number };

export function getMint(): string | null {
  const mint = process.env["RAW_MINT"]?.trim();
  return mint ? mint : null;
}

/**
 * Wallets that never enter the draw: the dev wallet, the treasury itself,
 * liquidity pools, and anything else the operator lists. A pool or the team
 * holding a large share would otherwise win most rounds.
 */
const ALWAYS_EXCLUDED = [
  /** Dev wallet. Barred from winning, permanently. */
  "4LQzRfc6rx1ErpF7mA297ikQBL9pfn2viSB9YkLvtTuq",
];

function excludedAddresses(): Set<string> {
  const raw = process.env["RAW_EXCLUDED_ADDRESSES"] ?? "";
  const treasury = process.env["TREASURY_PUBLIC_KEY"]?.trim();
  return new Set([
    ...ALWAYS_EXCLUDED,
    ...(treasury ? [treasury] : []),
    ...raw
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean),
  ]);
}


type RawAccount = { account: { data: [string, string] } };

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const url = process.env["SOLANA_RPC_URL"] || "https://api.mainnet-beta.solana.com";
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${method} ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(`rpc ${method}: ${body.error.message}`);
  return body.result as T;
}

/**
 * Token accounts for one mint.
 *
 * Only the two fields that matter are requested: the owner at byte 32 and the
 * balance at byte 64. A parsed response carries roughly ten times the bytes per
 * account, which is the difference between a snapshot that works with a hundred
 * holders and one that works with fifty thousand.
 */
async function accountsForProgram(programId: string, mint: string) {
  return rpc<RawAccount[]>("getProgramAccounts", [
    programId,
    {
      encoding: "base64",
      dataSlice: { offset: 32, length: 40 },
      filters: [{ memcmp: { offset: 0, bytes: mint } }],
    },
  ]);
}

const B64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/=+$/, "");
  const out = new Uint8Array(Math.floor((clean.length * 6) / 8));
  let buf = 0;
  let bits = 0;
  let o = 0;
  for (const ch of clean) {
    buf = (buf << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buf >> bits) & 0xff;
    }
  }
  return out;
}

function toBase58(bytes: Uint8Array): string {
  const digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i += 1) {
      const x = (digits[i]! << 8) + carry;
      digits[i] = x % 58;
      carry = (x / 58) | 0;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (const b of bytes) {
    if (b === 0) out += "1";
    else break;
  }
  for (let i = digits.length - 1; i >= 0; i -= 1) out += B58[digits[i]!];
  return out;
}

/** Little endian u64 at the given offset, as a Number. */
function readU64(bytes: Uint8Array, offset: number): number {
  let v = 0;
  for (let i = 7; i >= 0; i -= 1) v = v * 256 + bytes[offset + i]!;
  return v;
}

/**
 * Every wallet holding the mint, with its balance. Multiple token accounts for
 * the same owner are summed, so a holder is a wallet, not an account.
 *
 * Balances are returned in raw units. Weighting only cares about relative size,
 * so the decimal scale cancels out and no extra mint lookup is needed.
 */
export async function readHolders(mint: string): Promise<Holder[]> {
  const results = await Promise.allSettled([
    accountsForProgram(TOKEN_PROGRAM, mint),
    accountsForProgram(TOKEN_2022_PROGRAM, mint),
  ]);

  const accounts = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  if (!accounts.length && results.every((r) => r.status === "rejected")) {
    throw new Error("no RPC response for holder snapshot");
  }

  const excluded = excludedAddresses();
  const byOwner = new Map<string, number>();

  for (const acc of accounts) {
    const raw = acc.account?.data?.[0];
    if (!raw) continue;
    const bytes = fromBase64(raw);
    if (bytes.length < 40) continue;
    const amount = readU64(bytes, 32);
    if (!(amount >= MIN_BALANCE)) continue;
    const owner = toBase58(bytes.subarray(0, 32));
    if (excluded.has(owner)) continue;
    byOwner.set(owner, (byOwner.get(owner) ?? 0) + amount);
  }

  return [...byOwner.entries()]
    .map(([address, balance]) => ({ address, balance }))
    .sort((a, b) => b.balance - a.balance);
}


/**
 * Writes the snapshot as the entry set for a draw. Replaces whatever was there,
 * so re-running before settlement simply refreshes the balances.
 *
 * Returns null when no mint is configured: the engine stays honest rather than
 * inventing an entry list.
 */
export async function snapshotHoldersIntoDraw(drawId: number) {
  const mint = getMint();
  if (!mint) return null;

  const holders = await readHolders(mint);
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

  await db.from("draw_entries").delete().eq("draw_id", drawId);
  if (!holders.length) return { drawId, holders: 0, totalWeight: 0 };

  // Written in batches, a few batches at a time. Sequential writes would take
  // minutes for a large holder set and the window close cannot wait.
  const CHUNK = 1000;
  const LANES = 4;
  const batches: { draw_id: number; address: string; weight: number }[][] = [];
  for (let i = 0; i < holders.length; i += CHUNK) {
    batches.push(
      holders.slice(i, i + CHUNK).map((h) => ({
        draw_id: drawId,
        address: h.address,
        weight: h.balance,
      })),
    );
  }
  for (let i = 0; i < batches.length; i += LANES) {
    const slice = batches.slice(i, i + LANES);
    const results = await Promise.all(
      slice.map((rows) => db.from("draw_entries").insert(rows)),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      // A partial entry set would understate the field and skew the walk, so
      // the snapshot fails rather than settling against half the holders.
      await db.from("draw_entries").delete().eq("draw_id", drawId);
      throw new Error(`holder snapshot write failed: ${failed.error.message}`);
    }
  }

  const totalWeight = holders.reduce((s, h) => s + h.balance, 0);
  return { drawId, holders: holders.length, totalWeight };
}

