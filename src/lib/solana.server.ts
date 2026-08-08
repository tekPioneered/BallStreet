/**
 * Solana treasury wallet. Server only, and never importable from the client.
 *
 * This module holds the only code path that can move funds. Its rules:
 *   - the private key is read from the environment inside the function that
 *     needs it, is never logged, returned, or put in a response;
 *   - every destination is derived from data the protocol already committed to
 *     (the prize universe, the settled winner), never from request input;
 *   - amounts are capped per cycle so a bug or a repeated call cannot drain.
 */
import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransaction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";
import bs58 from "bs58";

export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/** Hard ceiling on how much SOL a single treasury cycle may spend. */
export const MAX_SOL_PER_CYCLE = 25;

/** Left in the wallet so it can always pay transaction fees and rent. */
export const SOL_FEE_BUFFER = 0.02;

function rpcUrl() {
  return process.env["SOLANA_RPC_URL"] || "https://api.mainnet-beta.solana.com";
}

export function getConnection() {
  return new Connection(rpcUrl(), { commitment: "confirmed" });
}

/**
 * Loads the treasury keypair. Accepts a base58 secret key (Phantom export) or a
 * JSON byte array (solana-keygen). Throws if absent: nothing runs keyless.
 */
export function getTreasuryKeypair(): Keypair {
  const raw = process.env["TREASURY_PRIVATE_KEY"];
  if (!raw) throw new Error("TREASURY_PRIVATE_KEY is not configured");
  const trimmed = raw.trim();
  try {
    if (trimmed.startsWith("[")) {
      return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(trimmed) as number[]));
    }
    return Keypair.fromSecretKey(bs58.decode(trimmed));
  } catch {
    // Deliberately opaque: never echo any part of the key material.
    throw new Error("TREASURY_PRIVATE_KEY is not a valid Solana secret key");
  }
}

/** Public address only. Safe to show. */
export function getTreasuryAddress(): string {
  return getTreasuryKeypair().publicKey.toBase58();
}

export async function getSolBalance(): Promise<number> {
  const conn = getConnection();
  const lamports = await conn.getBalance(getTreasuryKeypair().publicKey);
  return lamports / LAMPORTS_PER_SOL;
}

async function signSendConfirm(tx: VersionedTransaction, kp: Keypair) {
  const conn = getConnection();
  tx.sign([kp]);
  const sig = await conn.sendTransaction(tx, {
    skipPreflight: false,
    maxRetries: 3,
  });
  const latest = await conn.getLatestBlockhash("confirmed");
  await conn.confirmTransaction(
    { signature: sig, ...latest },
    "confirmed",
  );
  return sig;
}

/**
 * Claims accrued pump.fun creator fees to the treasury wallet.
 *
 * The unsigned collect transaction is built remotely and signed here, so the
 * key never leaves this process.
 *
 * The amount claimed is read from the confirmed transaction itself: the
 * treasury account's pre/post lamport balances in that transaction, plus the
 * network fee it paid. That is exact and immune to anything else touching the
 * wallet at the same moment, unlike polling the balance before and after.
 */
export async function claimCreatorFees(): Promise<{
  signature: string | null;
  solReceived: number;
}> {
  const kp = getTreasuryKeypair();
  const before = await getSolBalance();

  const res = await fetch("https://pumpportal.fun/api/trade-local", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      publicKey: kp.publicKey.toBase58(),
      action: "collectCreatorFee",
      priorityFee: 0.000001,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`creator fee collect failed (${res.status}): ${detail.slice(0, 200)}`);
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < 64) return { signature: null, solReceived: 0 };

  const signature = await signSendConfirm(VersionedTransaction.deserialize(bytes), kp);

  const exact = await readClaimedFromTx(signature, kp.publicKey);
  if (exact !== null) return { signature, solReceived: exact };

  // Fallback only if the transaction cannot be re-read: balance delta.
  const after = await getSolBalance();
  return { signature, solReceived: Math.max(0, after - before) };
}

/**
 * Exact SOL credited to `owner` by one confirmed transaction. Returns null if
 * the transaction is not readable yet, so the caller can fall back rather than
 * book a wrong figure.
 */
async function readClaimedFromTx(
  signature: string,
  owner: PublicKey,
): Promise<number | null> {
  const conn = getConnection();
  for (let attempt = 0; attempt < 3; attempt++) {
    const tx = await conn
      .getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      })
      .catch(() => null);

    if (tx?.meta) {
      const keys = tx.transaction.message.getAccountKeys({
        accountKeysFromLookups: tx.meta.loadedAddresses ?? null,
      });

      const index = keys.staticAccountKeys.findIndex((k) => k.equals(owner));
      if (index < 0) return null;
      const delta =
        (tx.meta.postBalances[index] ?? 0) - (tx.meta.preBalances[index] ?? 0);
      // The payer also paid the network fee out of the same account: add it
      // back so the claim is the gross amount received.
      const gross = index === 0 ? delta + (tx.meta.fee ?? 0) : delta;
      return Math.max(0, gross) / LAMPORTS_PER_SOL;
    }
    await new Promise((r) => setTimeout(r, 800));
  }
  return null;
}


/** On-chain decimals for a mint. Cached for the life of the worker. */
const decimalsCache = new Map<string, number>();

export async function getMintDecimals(mint: string): Promise<number> {
  const hit = decimalsCache.get(mint);
  if (hit !== undefined) return hit;
  const conn = getConnection();
  const info = await conn.getParsedAccountInfo(new PublicKey(mint));
  const value = info.value?.data;
  const decimals =
    value && typeof value === "object" && "parsed" in value
      ? Number((value.parsed as { info?: { decimals?: number } })?.info?.decimals ?? 8)
      : 8;
  decimalsCache.set(mint, decimals);
  return decimals;
}

/**
 * Which token program owns a mint. The tokenised equities are Token-2022 mints
 * (they use the scaled UI amount extension for splits and dividends), so a
 * transfer built against the legacy token program cannot even find their token
 * accounts. Cached for the life of the worker.
 */
const programCache = new Map<string, string>();

export async function getMintProgramId(mint: string): Promise<PublicKey> {
  const hit = programCache.get(mint);
  if (hit) return new PublicKey(hit);
  const conn = getConnection();
  const info = await conn.getAccountInfo(new PublicKey(mint));
  if (!info) throw new Error("mint account not found");
  programCache.set(mint, info.owner.toBase58());
  return info.owner;
}

type JupQuote = {
  outAmount: string;
  inAmount: string;
  priceImpactPct?: string;
};

/**
 * Swaps SOL into a tokenised equity through Jupiter.
 *
 * The output mint is only ever one of the universe mints; callers pass a value
 * from `UNIVERSE`, never anything derived from a request body.
 */
export async function buySolTo(
  outputMint: string,
  solAmount: number,
  slippageBps = 150,
): Promise<{ signature: string; unitsReceived: number; solSpent: number }> {
  if (!(solAmount > 0)) throw new Error("swap amount must be positive");
  if (solAmount > MAX_SOL_PER_CYCLE) throw new Error("swap exceeds the per-cycle cap");

  const kp = getTreasuryKeypair();
  const lamports = Math.floor(solAmount * LAMPORTS_PER_SOL);

  const quoteRes = await fetch(
    `https://lite-api.jup.ag/swap/v1/quote?inputMint=${WSOL_MINT}&outputMint=${outputMint}` +
      `&amount=${lamports}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`,
  );
  if (!quoteRes.ok) throw new Error(`no route for ${outputMint} (${quoteRes.status})`);
  const quote = (await quoteRes.json()) as JupQuote;
  if (!quote?.outAmount) throw new Error(`no route for ${outputMint}`);

  const swapRes = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: kp.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
    }),
  });
  if (!swapRes.ok) {
    const detail = await swapRes.text().catch(() => "");
    throw new Error(`swap build failed (${swapRes.status}): ${detail.slice(0, 200)}`);
  }
  const { swapTransaction } = (await swapRes.json()) as { swapTransaction: string };

  const tx = VersionedTransaction.deserialize(
    Uint8Array.from(atob(swapTransaction), (c) => c.charCodeAt(0)),
  );
  const signature = await signSendConfirm(tx, kp);

  const decimals = await getMintDecimals(outputMint);
  return {
    signature,
    unitsReceived: Number(quote.outAmount) / 10 ** decimals,
    solSpent: Number(quote.inAmount) / LAMPORTS_PER_SOL,
  };
}

/**
 * Swaps a tokenised equity back into SOL. Used only to recover an asset that
 * ended up with no owner, so the money returns to the prize pool instead of
 * sitting in the treasury.
 */
export async function sellTokenToSol(
  inputMint: string,
  uiAmount: number,
  slippageBps = 200,
): Promise<{ signature: string; solReceived: number; unitsSold: number }> {
  if (!(uiAmount > 0)) throw new Error("sell amount must be positive");

  const kp = getTreasuryKeypair();
  const decimals = await getMintDecimals(inputMint);
  const raw = BigInt(Math.floor(uiAmount * 10 ** decimals));
  if (raw <= 0n) throw new Error("sell rounds to zero units");

  const quoteRes = await fetch(
    `https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${WSOL_MINT}` +
      `&amount=${raw}&slippageBps=${slippageBps}&restrictIntermediateTokens=true`,
  );
  if (!quoteRes.ok) throw new Error(`no route out of ${inputMint} (${quoteRes.status})`);
  const quote = (await quoteRes.json()) as JupQuote;
  if (!quote?.outAmount) throw new Error(`no route out of ${inputMint}`);

  const swapRes = await fetch("https://lite-api.jup.ag/swap/v1/swap", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      quoteResponse: quote,
      userPublicKey: kp.publicKey.toBase58(),
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
      dynamicSlippage: false,
    }),
  });
  if (!swapRes.ok) {
    const detail = await swapRes.text().catch(() => "");
    throw new Error(`sell build failed (${swapRes.status}): ${detail.slice(0, 200)}`);
  }
  const { swapTransaction } = (await swapRes.json()) as { swapTransaction: string };
  const tx = VersionedTransaction.deserialize(
    Uint8Array.from(atob(swapTransaction), (c) => c.charCodeAt(0)),
  );
  const signature = await signSendConfirm(tx, kp);

  return {
    signature,
    solReceived: Number(quote.outAmount) / LAMPORTS_PER_SOL,
    unitsSold: Number(quote.inAmount) / 10 ** decimals,
  };
}

/** Treasury balance of one mint, in UI units. */
export async function getTokenBalance(mint: string): Promise<number> {
  const { getAssociatedTokenAddressSync } = await import("@solana/spl-token");
  const conn = getConnection();
  const kp = getTreasuryKeypair();
  const programId = await getMintProgramId(mint);
  const ata = getAssociatedTokenAddressSync(
    new PublicKey(mint),
    kp.publicKey,
    false,
    programId,
  );
  try {
    const bal = await conn.getTokenAccountBalance(ata, "confirmed");
    return Number(bal.value.amount) / 10 ** bal.value.decimals;
  } catch {
    return 0;
  }
}


/**
 * Sends tokenised shares to a winner.
 *
 * The recipient never signs anything and never connects a wallet: holding $RAW
 * is the whole interaction. If they have no token account for the asset, the
 * treasury creates and pays for it.
 */
export async function transferToken(
  mint: string,
  recipient: string,
  uiAmount: number,
): Promise<{ signature: string; unitsSent: number }> {
  if (!(uiAmount > 0)) throw new Error("transfer amount must be positive");

  const { getOrCreateAssociatedTokenAccount, createTransferCheckedInstruction } = await import(
    "@solana/spl-token"
  );
  const { TransactionMessage } = await import("@solana/web3.js");

  const conn = getConnection();
  const kp = getTreasuryKeypair();
  const mintKey = new PublicKey(mint);
  const toKey = new PublicKey(recipient);
  const decimals = await getMintDecimals(mint);
  // Legacy SPL or Token-2022, read from the mint itself rather than assumed.
  const programId = await getMintProgramId(mint);

  const from = await getOrCreateAssociatedTokenAccount(
    conn,
    kp,
    mintKey,
    kp.publicKey,
    false,
    "confirmed",
    undefined,
    programId,
  );
  const to = await getOrCreateAssociatedTokenAccount(
    conn,
    kp,
    mintKey,
    toKey,
    true,
    "confirmed",
    undefined,
    programId,
  );

  const wanted = BigInt(Math.floor(uiAmount * 10 ** decimals));
  if (wanted <= 0n) throw new Error("transfer rounds to zero units");

  // The swap that funded this prize may have landed moments ago, so the token
  // account read can still be behind. Poll the balance until it covers the
  // prize instead of clamping to a stale number: clamping to a stale read is
  // how a payout can confirm while the asset stays in the treasury.
  let held = 0n;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const bal = await conn.getTokenAccountBalance(from.address, "confirmed");
    held = BigInt(bal.value.amount);
    if (held >= wanted) break;
    // A Token-2022 mint can shave a few base units on receipt; a shortfall
    // under half a percent is dust, anything larger is a stale read.
    if (Number(held) >= Number(wanted) * 0.995) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (held <= 0n) throw new Error("vault holds none of this asset");
  if (Number(held) < Number(wanted) * 0.995) {
    throw new Error(
      `vault holds ${held} base units, prize needs ${wanted}; leaving unpaid for retry`,
    );
  }
  const rawAmount = held < wanted ? held : wanted;



  const ix = createTransferCheckedInstruction(
    from.address,
    mintKey,
    to.address,
    kp.publicKey,
    rawAmount,
    decimals,
    [],
    programId,
  );


  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: kp.publicKey,
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message(),
  );

  const signature = await signSendConfirm(tx, kp);
  return { signature, unitsSent: Number(rawAmount) / 10 ** decimals };
}

/**
 * Pays SOL out of the treasury. Used when a winner flips their position back
 * instead of keeping it, so the vault keeps the share and the winner is paid in
 * the asset they asked for.
 */
export async function transferSol(
  recipient: string,
  amountSol: number,
): Promise<{ signature: string; solSent: number }> {
  if (!(amountSol > 0)) throw new Error("transfer amount must be positive");

  const { SystemProgram, TransactionMessage } = await import("@solana/web3.js");

  const conn = getConnection();
  const kp = getTreasuryKeypair();
  const balance = await getSolBalance();
  if (balance - SOL_FEE_BUFFER < amountSol) {
    throw new Error("treasury SOL balance is below the flip amount");
  }

  const lamports = Math.floor(amountSol * LAMPORTS_PER_SOL);
  const ix = SystemProgram.transfer({
    fromPubkey: kp.publicKey,
    toPubkey: new PublicKey(recipient),
    lamports,
  });

  const { blockhash } = await conn.getLatestBlockhash("confirmed");
  const tx = new VersionedTransaction(
    new TransactionMessage({
      payerKey: kp.publicKey,
      recentBlockhash: blockhash,
      instructions: [ix],
    }).compileToV0Message(),
  );

  const signature = await signSendConfirm(tx, kp);
  return { signature, solSent: lamports / LAMPORTS_PER_SOL };
}
