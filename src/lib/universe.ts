/**
 * The prize universe. Client safe: tickers, names and mints only, no prices.
 *
 * Every entry is a real xStock: a Backed Finance tokenised share that trades on
 * Solana and can be transferred to any wallet. The `ticker` is the underlying
 * equity symbol used for the Pyth price feed; `mint` is the SPL token the vault
 * actually buys and pays out.
 *
 * Anything without a real, transferable token on Solana is deliberately absent.
 * There is no honest way to hold it, so it is not in the universe.
 */
export type Tier = "Index" | "Large cap" | "High beta";

/**
 * Rarity is the draw weight of an asset, nothing else. A rarer asset is simply
 * pulled less often; it carries no claim about future performance.
 */
export type Rarity = "Common" | "Uncommon" | "Rare" | "Prime";

/** Relative pick weight per rarity. Lower weight, rarer pull. */
export const RARITY_WEIGHT: Record<Rarity, number> = {
  Common: 55,
  Uncommon: 27,
  Rare: 13,
  Prime: 5,
};

/**
 * Share of the carried prize reserve that a rarity spends when it lands.
 * A Common hour spends a quarter and leaves the rest to build; a Prime hour
 * empties the reserve. That is what makes the slot you pull actually matter.
 */
export const RARITY_SPEND: Record<Rarity, number> = {
  Common: 0.25,
  Uncommon: 0.4,
  Rare: 0.65,
  Prime: 1,
};

export function spendShareOf(ticker: string): number {
  const r = rarityOf(ticker);
  return r ? RARITY_SPEND[r] : 0;
}

export const RARITIES: Rarity[] = ["Common", "Uncommon", "Rare", "Prime"];

export type UniverseAsset = {
  /** Underlying equity symbol. Used for the Pyth feed. */
  ticker: string;
  /** Symbol of the tokenised share on Solana. */
  symbol: string;
  name: string;
  tier: Tier;
  rarity: Rarity;
  /** SPL mint address of the xStock. */
  mint: string;
};


export const UNIVERSE: UniverseAsset[] = [
  {
    ticker: "SPY",
    rarity: "Common",
    symbol: "SPYx",
    name: "S&P 500 index",
    tier: "Index",
    mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W",
  },
  {
    ticker: "QQQ",
    rarity: "Common",
    symbol: "QQQx",
    name: "Nasdaq 100 index",
    tier: "Index",
    mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ",
  },
  {
    ticker: "GLD",
    rarity: "Common",
    symbol: "GLDx",
    name: "Gold",
    tier: "Index",
    mint: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re",
  },
  {
    ticker: "KO",
    rarity: "Common",
    symbol: "KOx",
    name: "Coca-Cola",
    tier: "Large cap",
    mint: "XsaBXg8dU5cPM6ehmVctMkVqoiRG2ZjMo1cyBJ3AykQ",
  },
  {
    ticker: "WMT",
    rarity: "Common",
    symbol: "WMTx",
    name: "Walmart",
    tier: "Large cap",
    mint: "Xs151QeqTCiuKtinzfRATnUESM2xTU6V9Wy8Vy538ci",
  },
  {
    ticker: "PEP",
    rarity: "Common",
    symbol: "PEPx",
    name: "PepsiCo",
    tier: "Large cap",
    mint: "Xsv99frTRUeornyvCfvhnDesQDWuvns1M852Pez91vF",
  },
  {
    ticker: "V",
    rarity: "Uncommon",
    symbol: "Vx",
    name: "Visa",
    tier: "Large cap",
    mint: "XsqgsbXwWogGJsNcVZ3TyVouy2MbTkfCFhCGGGcQZ2p",
  },
  {
    ticker: "JPM",
    rarity: "Uncommon",
    symbol: "JPMx",
    name: "JPMorgan Chase",
    tier: "Large cap",
    mint: "XsMAqkcKsUewDrzVkait4e5u4y8REgtyS7jWgCpLV2C",
  },
  {
    ticker: "UNH",
    rarity: "Uncommon",
    symbol: "UNHx",
    name: "UnitedHealth",
    tier: "Large cap",
    mint: "XszvaiXGPwvk2nwb3o9C1CX4K6zH8sez11E6uyup6fe",
  },
  {
    ticker: "XOM",
    rarity: "Uncommon",
    symbol: "XOMx",
    name: "Exxon Mobil",
    tier: "Large cap",
    mint: "XsaHND8sHyfMfsWPj6kSdd5VwvCayZvjYgKmmcNL5qh",
  },
  {
    ticker: "LLY",
    rarity: "Uncommon",
    symbol: "LLYx",
    name: "Eli Lilly",
    tier: "Large cap",
    mint: "Xsnuv4omNoHozR6EEW5mXkw8Nrny5rB3jVfLqi6gKMH",
  },
  {
    ticker: "AAPL",
    rarity: "Uncommon",
    symbol: "AAPLx",
    name: "Apple",
    tier: "Large cap",
    mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp",
  },
  {
    ticker: "MSFT",
    rarity: "Uncommon",
    symbol: "MSFTx",
    name: "Microsoft",
    tier: "Large cap",
    mint: "XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX",
  },
  {
    ticker: "ORCL",
    rarity: "Uncommon",
    symbol: "ORCLx",
    name: "Oracle",
    tier: "Large cap",
    mint: "XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL",
  },
  {
    ticker: "INTC",
    rarity: "Uncommon",
    symbol: "INTCx",
    name: "Intel",
    tier: "Large cap",
    mint: "XshPgPdXFRWB8tP1j82rebb2Q9rPgGX37RuqzohmArM",
  },
  {
    ticker: "AMZN",
    rarity: "Rare",
    symbol: "AMZNx",
    name: "Amazon",
    tier: "Large cap",
    mint: "Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg",
  },
  {
    ticker: "GOOGL",
    rarity: "Rare",
    symbol: "GOOGLx",
    name: "Alphabet",
    tier: "Large cap",
    mint: "XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN",
  },
  {
    ticker: "META",
    rarity: "Rare",
    symbol: "METAx",
    name: "Meta",
    tier: "Large cap",
    mint: "Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu",
  },
  {
    ticker: "NFLX",
    rarity: "Rare",
    symbol: "NFLXx",
    name: "Netflix",
    tier: "Large cap",
    mint: "XsEH7wWfJJu2ZT3UCFeVfALnVA6CP5ur7Ee11KmzVpL",
  },
  {
    ticker: "AVGO",
    rarity: "Rare",
    symbol: "AVGOx",
    name: "Broadcom",
    tier: "Large cap",
    mint: "XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo",
  },
  {
    ticker: "AMD",
    rarity: "Rare",
    symbol: "AMDx",
    name: "AMD",
    tier: "High beta",
    mint: "XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF",
  },
  {
    ticker: "CRWD",
    rarity: "Rare",
    symbol: "CRWDx",
    name: "CrowdStrike",
    tier: "High beta",
    mint: "Xs7xXqkcK7K8urEqGg52SECi79dRp2cEKKuYjUePYDw",
  },
  {
    ticker: "HOOD",
    rarity: "Rare",
    symbol: "HOODx",
    name: "Robinhood",
    tier: "High beta",
    mint: "XsvNBAYkrDRNhA7wPHQfX3ZUXZyZLdnCQDfHZ56bzpg",
  },
  {
    ticker: "COIN",
    rarity: "Prime",
    symbol: "COINx",
    name: "Coinbase",
    tier: "High beta",
    mint: "Xs7ZdzSHLU9ftNJsii5fCeJhoRWSC32SQGzGQtePxNu",
  },
  {
    ticker: "CRCL",
    rarity: "Prime",
    symbol: "CRCLx",
    name: "Circle",
    tier: "High beta",
    mint: "XsueG8BtpquVJX9LVLLEGuViXUungE6WmK5YZ3p3bd1",
  },
  {
    ticker: "MSTR",
    rarity: "Prime",
    symbol: "MSTRx",
    name: "MicroStrategy",
    tier: "High beta",
    mint: "XsP7xzNPvEHS1m6qfanPUGjNmdnmsLKEoNAnHjdxxyZ",
  },
  {
    ticker: "PLTR",
    rarity: "Prime",
    symbol: "PLTRx",
    name: "Palantir",
    tier: "High beta",
    mint: "XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4",
  },
  {
    ticker: "TSLA",
    rarity: "Prime",
    symbol: "TSLAx",
    name: "Tesla",
    tier: "Large cap",
    mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB",
  },
  {
    ticker: "NVDA",
    rarity: "Prime",
    symbol: "NVDAx",
    name: "NVIDIA",
    tier: "Large cap",
    mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh",
  },
  {
    ticker: "SPCX",
    rarity: "Prime",
    symbol: "SPCXx",
    name: "SpaceX",
    tier: "High beta",
    mint: "Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8",
  },
];

export const TIERS: Tier[] = ["Index", "Large cap", "High beta"];

export function tierOf(ticker: string): Tier | null {
  return UNIVERSE.find((u) => u.ticker === ticker)?.tier ?? null;
}

export function assetOf(ticker: string): UniverseAsset | null {
  return UNIVERSE.find((u) => u.ticker === ticker.toUpperCase()) ?? null;
}

export function assetByMint(mint: string): UniverseAsset | null {
  return UNIVERSE.find((u) => u.mint === mint) ?? null;
}

export function rarityOf(ticker: string): Rarity | null {
  return UNIVERSE.find((u) => u.ticker === ticker.toUpperCase())?.rarity ?? null;
}

/** Chance an asset is the one drawn, as a fraction of 1. */
export function pullChance(ticker: string): number {
  const asset = assetOf(ticker);
  if (!asset) return 0;
  const total = UNIVERSE.reduce((s, u) => s + RARITY_WEIGHT[u.rarity], 0);
  return RARITY_WEIGHT[asset.rarity] / total;
}

/* ── rarity map ────────────────────────────────────────────────────────────
 * Bands are curated and stable. Raw share price is not a quality signal because
 * stock splits can move it dramatically without changing the underlying asset.
 * NVDA and SPCX therefore remain Prime, as defined in the universe above.
 */

/** Number of slots in each band, cheapest band first. Sums to the universe. */
export const RARITY_BAND_SIZE: Record<Rarity, number> = {
  Common: 6,
  Uncommon: 9,
  Rare: 8,
  Prime: 7,
};

/** Cheapest band first. */
export const RARITY_LADDER: Rarity[] = ["Common", "Uncommon", "Rare", "Prime"];

export type RarityMap = Record<string, Rarity>;

/** The canonical curated bands. */
export function baselineRarityMap(): RarityMap {
  const map: RarityMap = {};
  for (const u of UNIVERSE) map[u.ticker] = u.rarity;
  return map;
}

/**
 * Ranks every priced asset from cheapest to most expensive and cuts the list
 * into the four bands, keeping each band's share of the universe. Assets with
 * no live price keep their fallback band.
 */
export function rarityMapFromPrices(
  prices: Record<string, number | null | undefined>,
): RarityMap {
  const map = baselineRarityMap();
  const priced = UNIVERSE.map((u) => ({ ticker: u.ticker, price: Number(prices[u.ticker] ?? 0) }))
    .filter((p) => p.price > 0)
    .sort((a, b) => a.price - b.price);

  if (priced.length < RARITY_LADDER.length) return map;

  const total = UNIVERSE.length;
  let cursor = 0;
  RARITY_LADDER.forEach((rarity, i) => {
    const last = i === RARITY_LADDER.length - 1;
    const size = last
      ? priced.length - cursor
      : Math.max(1, Math.round((RARITY_BAND_SIZE[rarity] / total) * priced.length));
    for (const p of priced.slice(cursor, cursor + size)) map[p.ticker] = rarity;
    cursor += size;
  });

  return map;
}

export function rarityIn(map: RarityMap, ticker: string): Rarity {
  return map[ticker.toUpperCase()] ?? rarityOf(ticker) ?? "Common";
}

/** Chance an asset is drawn under a given rarity map, as a fraction of 1. */
export function pullChanceIn(map: RarityMap, ticker: string): number {
  const total = UNIVERSE.reduce((s, u) => s + RARITY_WEIGHT[rarityIn(map, u.ticker)], 0);
  return total ? RARITY_WEIGHT[rarityIn(map, ticker)] / total : 0;
}

/** Share of the reserve this asset releases under a given rarity map. */
export function spendShareIn(map: RarityMap, ticker: string): number {
  return RARITY_SPEND[rarityIn(map, ticker)];
}
