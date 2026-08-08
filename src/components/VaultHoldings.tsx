/**
 * Vault readout. Real holdings from the engine, marked live against Pyth
 * equity feeds. Rows only exist once the buy job has bought something, so
 * before that the table says so instead of inventing numbers.
 */
import { useQuery } from "@tanstack/react-query";
import { TickerLogo } from "@/components/TickerLogo";
import { getVault } from "@/lib/vault.functions";
import { TIERS } from "@/lib/universe";

const DASH = "\u2014";

function usd(n: number | null | undefined, digits = 2) {
  if (n === null || n === undefined || !Number.isFinite(n)) return DASH;
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function units(n: number) {
  return n.toLocaleString("en-US", {
    minimumFractionDigits: 4,
    maximumFractionDigits: 6,
  });
}

export function VaultHoldings() {
  const { data, isLoading } = useQuery({
    queryKey: ["vault"],
    queryFn: () => getVault(),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  const holdings = data?.holdings ?? [];
  const totals = data?.totals;
  const universe = data?.universe ?? [];
  const marketOpen = universe.some((u) => u.price !== null && !u.stale);

  return (
    <div>
      {/* Header */}
      <div className="flex items-baseline justify-between gap-4 border-b border-safelight pb-3">
        <p className="meta text-grey-card">Vault</p>
        <span className="meta flex items-center gap-2 text-safelight">
          <span
            aria-hidden
            className={`h-1.5 w-1.5 bg-safelight ${marketOpen ? "animate-pulse" : "opacity-40"}`}
          />
          {marketOpen ? "Live prices" : "Market closed"}
        </span>
      </div>

      {/* Totals */}
      <dl className="grid grid-cols-2 sm:grid-cols-3">
        <div className="border-b border-rule py-5 pr-6">
          <dt className="meta text-grey-card">Market value</dt>
          <dd className="display mt-1 text-4xl leading-none tabular-nums text-safelight">
            {usd(totals?.valueUsd ?? null, 0)}
          </dd>
          <p className="meta mt-3 text-grey-card">Σ (units held × live price)</p>
        </div>
        <div className="border-b border-rule py-5 pr-6">
          <dt className="meta text-grey-card">Cost paid</dt>
          <dd className="display mt-1 text-4xl leading-none tabular-nums">
            {usd(totals?.costUsd ?? null, 0)}
          </dd>
          <p className="meta mt-3 text-grey-card">Fees converted into assets</p>
        </div>
        <div className="col-span-2 border-b border-rule py-5 pr-6 sm:col-span-1">
          <dt className="meta text-grey-card">Positions</dt>
          <dd className="display mt-1 text-4xl leading-none tabular-nums">
            {totals?.positions ? totals.positions : DASH}
          </dd>
          <p className="meta mt-3 text-grey-card">Distinct assets held</p>
        </div>
      </dl>

      {/* Holdings table */}
      <div className="mt-10">
        <div className="flex items-baseline justify-between border-b border-rule pb-2">
          <p className="meta text-grey-card">Holdings</p>
          <p className="meta text-grey-card">Marked live</p>
        </div>

        {holdings.length === 0 ? (
          <p className="measure meta py-6 text-grey-card">
            {isLoading
              ? "Reading the vault"
              : "The vault holds nothing yet. Rows appear the moment the buy job converts its first fees into assets; until then there is nothing real to show."}
          </p>
        ) : (
          <ul>
            <li className="hidden grid-cols-12 gap-4 border-b border-rule py-2 sm:grid">
              <span className="meta col-span-4 text-grey-card">Asset</span>
              <span className="meta col-span-3 text-right text-grey-card">Units</span>
              <span className="meta col-span-2 text-right text-grey-card">Price</span>
              <span className="meta col-span-3 text-right text-grey-card">Value</span>
            </li>
            {holdings.map((h) => (
              <li
                key={h.ticker}
                className="grid grid-cols-12 items-center gap-4 border-b border-rule py-3"
              >
                <div className="col-span-12 flex items-center gap-3 sm:col-span-4">
                  <TickerLogo ticker={h.ticker} size={28} />
                  <span>
                    <span className="block text-sm">{h.ticker}</span>
                    <span className="meta block text-grey-card">{h.name}</span>
                  </span>
                </div>
                <span className="col-span-4 text-right text-sm tabular-nums sm:col-span-3">
                  {units(h.units)}
                </span>
                <span className="col-span-3 text-right text-sm tabular-nums text-grey-card sm:col-span-2">
                  {usd(h.price)}
                </span>
                <span className="col-span-5 text-right text-sm tabular-nums sm:col-span-3">
                  {usd(h.marketValueUsd, 2)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Live universe prices */}
      <div className="mt-12">
        <div className="flex items-baseline justify-between border-b border-rule pb-2">
          <p className="meta text-grey-card">Prize universe · live price</p>
          <p className="meta text-grey-card">Pyth</p>
        </div>
        {TIERS.map((tier) => {
          const rows = universe.filter((u) => u.tier === tier);
          if (!rows.length) return null;
          return (
            <div key={tier} className="border-b border-rule py-4">
              <p className="meta mb-3 text-safelight">{tier}</p>
              <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map((u) => (
                  <div key={u.ticker} className="flex items-center gap-3">
                    <TickerLogo ticker={u.ticker} size={24} />
                    <span className="flex-1 text-sm">{u.ticker}</span>
                    <span
                      className={`text-sm tabular-nums ${u.stale ? "text-grey-card" : ""}`}
                    >
                      {usd(u.price)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <p className="measure meta mt-6 text-grey-card">
        Prices are the latest on chain Pyth aggregate for each US equity feed, refreshed
        every 30 seconds. Outside US market hours the last close carries and is shown in
        grey. Units held come from the vault wallet, not from an estimate.
      </p>
    </div>
  );
}
