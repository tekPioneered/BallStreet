/**
 * Live equity prices from the Pyth Hermes API. Server only.
 *
 * Pyth publishes on-chain US equity feeds (Equity.US.<TICKER>/USD). We resolve
 * the feed id once per ticker, then read the latest aggregate price. Nothing is
 * estimated: if a feed is missing or stale the ticker comes back with a null
 * price and the UI shows a dash.
 */

import { assetOf } from "./universe";

const HERMES = "https://hermes.pyth.network";
const JUP_PRICE = "https://lite-api.jup.ag/price/v3";

/** Feed ids are immutable, so they are cached for the life of the worker. */
const feedIdCache = new Map<string, string | null>();

/** Prices are cached briefly so a page full of rows is one upstream call. */
let priceCache: { at: number; data: Map<string, Quote> } | null = null;
const PRICE_TTL_MS = 15_000;

export type Quote = {
  ticker: string;
  price: number;
  /** Pyth confidence interval, in USD. */
  conf: number;
  /** Unix seconds of the last on-chain publish for this feed. */
  publishTime: number;
  /** True when the feed has not published for over 15 minutes (market closed). */
  stale: boolean;
  /** On-chain pool depth in USD, when the source reports it. */
  liquidityUsd?: number | undefined;
};

type HermesFeed = { id: string; attributes: { symbol: string } };
type HermesPrice = {
  id: string;
  price: { price: string; conf: string; expo: number; publish_time: number };
};

async function resolveFeedId(ticker: string): Promise<string | null> {
  const key = ticker.toUpperCase();
  if (feedIdCache.has(key)) return feedIdCache.get(key)!;

  const symbol = `Equity.US.${key}/USD`;
  try {
    const res = await fetch(
      `${HERMES}/v2/price_feeds?query=${encodeURIComponent(key)}&asset_type=equity`,
    );
    if (!res.ok) throw new Error(`hermes ${res.status}`);
    const feeds = (await res.json()) as HermesFeed[];
    // Exact symbol only. The query also returns .PRE/.POST/.ON variants and
    // unrelated tickers that merely contain the same letters.
    const match = feeds.find((f) => f.attributes?.symbol === symbol);
    const id = match?.id ?? null;
    feedIdCache.set(key, id);
    return id;
  } catch {
    return null;
  }
}

type JupPrice = {
  usdPrice?: number;
  liquidity?: number;
  scaledUiConfig?: { usdPricePrescaled?: number };
};

/**
 * On-chain price of one token unit, from Jupiter.
 *
 * This is the primary source, because the unit the protocol holds, pays out and
 * values is the token itself, not the underlying share. Several tokenised
 * equities carry a scaled UI multiplier (a split or an accrued dividend), so
 * the displayed share price and the price of one token unit differ, by 10x in
 * the case of NFLXx. `usdPricePrescaled` is the per token figure and is used
 * whenever the mint reports one.
 */
async function jupiterQuotes(tickers: string[], out: Map<string, Quote>) {
  const mints = tickers
    .map((t) => [t, assetOf(t)?.mint] as const)
    .filter((pair): pair is readonly [string, string] => Boolean(pair[1]));
  if (!mints.length) return;
  try {
    const res = await fetch(`${JUP_PRICE}?ids=${mints.map(([, m]) => m).join(",")}`);
    if (!res.ok) return;
    const body = (await res.json()) as Record<string, JupPrice>;
    const nowSec = Math.floor(Date.now() / 1000);
    for (const [ticker, mint] of mints) {
      const row = body[mint];
      if (!row) continue;
      const price = row.scaledUiConfig?.usdPricePrescaled ?? row.usdPrice;
      if (!Number.isFinite(price) || !price || price <= 0) continue;
      out.set(ticker, {
        ticker,
        price,
        conf: 0,
        publishTime: nowSec,
        stale: false,
        liquidityUsd: Number.isFinite(row.liquidity) ? Number(row.liquidity) : undefined,
      });
    }
  } catch {
    /* leave the ticker to the Pyth pass, or to a dash in the UI */
  }
}

/** Latest USD price per token unit for each ticker. */
export async function getQuotes(tickers: string[]): Promise<Map<string, Quote>> {
  const wanted = [...new Set(tickers.map((t) => t.toUpperCase()))].filter(Boolean);
  if (!wanted.length) return new Map();

  if (priceCache && Date.now() - priceCache.at < PRICE_TTL_MS) {
    const cached = priceCache.data;
    if (wanted.every((t) => cached.has(t))) return cached;
  }

  const out = new Map<string, Quote>();
  await jupiterQuotes(wanted, out);

  // Pyth covers anything the on-chain market could not price. Its figure is the
  // underlying share price, which matches the token one for one on every mint
  // without a scaling multiplier.
  const missing = wanted.filter((t) => !out.has(t));
  if (missing.length) {
    const ids = await Promise.all(missing.map(async (t) => [t, await resolveFeedId(t)] as const));
    const live = ids.filter((pair): pair is [string, string] => Boolean(pair[1]));

    if (live.length) {
      try {
        const params = live.map(([, id]) => `ids%5B%5D=${id}`).join("&");
        const res = await fetch(
          `${HERMES}/v2/updates/price/latest?${params}&parsed=true&encoding=hex`,
        );
        if (!res.ok) throw new Error(`hermes ${res.status}`);
        const body = (await res.json()) as { parsed?: HermesPrice[] };
        const byId = new Map((body.parsed ?? []).map((p) => [p.id, p]));
        const nowSec = Math.floor(Date.now() / 1000);

        for (const [ticker, id] of live) {
          const row = byId.get(id);
          if (!row) continue;
          const price = Number(row.price.price) * 10 ** row.price.expo;
          const conf = Number(row.price.conf) * 10 ** row.price.expo;
          if (!Number.isFinite(price) || price <= 0) continue;
          out.set(ticker, {
            ticker,
            price,
            conf,
            publishTime: row.price.publish_time,
            stale: nowSec - row.price.publish_time > 900,
          });
        }
      } catch {
        /* the ticker stays absent and the UI shows a dash */
      }
    }
  }

  if (out.size) priceCache = { at: Date.now(), data: out };
  return out;
}


/** Pyth's Crypto.SOL/USD feed. Fixed id, so no lookup is needed. */
const SOL_FEED_ID =
  "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";

/** Live SOL price in USD, or null when the feed cannot be read. */
export async function getSolUsd(): Promise<number | null> {
  try {
    const res = await fetch(
      `${HERMES}/v2/updates/price/latest?ids%5B%5D=${SOL_FEED_ID}&parsed=true&encoding=hex`,
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { parsed?: HermesPrice[] };
    const row = body.parsed?.[0];
    if (!row) return null;
    const price = Number(row.price.price) * 10 ** row.price.expo;
    return Number.isFinite(price) && price > 0 ? price : null;
  } catch {
    return null;
  }
}

