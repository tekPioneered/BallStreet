import { useMemo, useState } from "react";

/**
 * Entry weight calculator. Pure arithmetic on numbers the user types in, so
 * nothing here is simulated market data: it is the published draw formula
 * evaluated live.
 *
 * One entry per token held at snapshot. P(win) = your balance / eligible supply.
 */

const GENESIS = 1_000_000_000;

function fmt(n: number) {
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export function OddsCalculator() {
  const [holdingLog, setHoldingLog] = useState(5.7); // ~500k
  const [eligiblePct, setEligiblePct] = useState(35);

  const holding = useMemo(
    () => Math.round(Math.pow(10, holdingLog) / 1000) * 1000,
    [holdingLog],
  );
  const eligible = Math.round((GENESIS * eligiblePct) / 100);
  const p = Math.min(1, holding / eligible);

  const perDay = 1 - Math.pow(1 - p, 48);
  const perWeek = 1 - Math.pow(1 - p, 48 * 7);
  const expectedHours = p > 0 ? 0.5 / p : Infinity;

  const stat = [
    ["Per draw", `${(p * 100).toFixed(p * 100 < 1 ? 3 : 2)}%`, "One 30 minute window"],
    ["In 24 hours", `${(perDay * 100).toFixed(perDay * 100 < 1 ? 3 : 1)}%`, "48 windows"],
    ["In a week", `${(perWeek * 100).toFixed(perWeek * 100 < 1 ? 3 : 1)}%`, "336 windows"],
    [
      "Expected wait",
      expectedHours === Infinity
        ? "—"
        : expectedHours < 48
          ? `${expectedHours.toFixed(1)} h`
          : `${(expectedHours / 24).toFixed(1)} d`,
      "Average, not a schedule",
    ],
  ] as const;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-rule pb-3">
        <p className="meta text-grey-card">Entry weight</p>
        <p className="meta text-safelight">One entry per token held</p>
      </div>

      <div className="grid gap-px bg-rule lg:grid-cols-2">
        {/* inputs */}
        <div className="space-y-8 bg-paper py-7 lg:pr-8">
          <label className="block">
            <span className="flex items-baseline justify-between">
              <span className="meta text-grey-card">Your balance at snapshot</span>
              <span className="display text-xl tabular-nums">{fmt(holding)}</span>
            </span>
            <input
              type="range"
              min={3}
              max={7.3}
              step={0.01}
              value={holdingLog}
              onChange={(e) => setHoldingLog(Number(e.target.value))}
              className="mt-3 w-full accent-[var(--safelight)]"
              aria-label="Your $RAW balance"
            />
            <span className="meta mt-1 flex justify-between text-grey-card">
              <span>1,000</span>
              <span>20,000,000</span>
            </span>
          </label>

          <label className="block">
            <span className="flex items-baseline justify-between">
              <span className="meta text-grey-card">Eligible supply in wallets</span>
              <span className="display text-xl tabular-nums">{eligiblePct}%</span>
            </span>
            <input
              type="range"
              min={5}
              max={100}
              step={1}
              value={eligiblePct}
              onChange={(e) => setEligiblePct(Number(e.target.value))}
              className="mt-3 w-full accent-[var(--safelight)]"
              aria-label="Share of supply held in eligible wallets"
            />
            <span className="meta mt-1 text-grey-card">
              {fmt(eligible)} tokens entered. Vault, liquidity and burn addresses are
              excluded from the draw, so the true figure is set at snapshot.
            </span>
          </label>
        </div>

        {/* outputs */}
        <div className="bg-paper py-7 lg:pl-8">
          <dl className="grid grid-cols-2 gap-px bg-rule">
            {stat.map(([k, v, note], i) => (
              <div key={k} className="bg-paper p-5">
                <dt className="meta text-grey-card">{k}</dt>
                <dd
                  className={`display mt-1 text-3xl leading-none tabular-nums ${
                    i === 0 ? "text-safelight" : ""
                  }`}
                >
                  {v}
                </dd>
                <p className="meta mt-2 text-grey-card">{note}</p>
              </div>
            ))}
          </dl>
          <p className="measure meta mt-4 text-grey-card">
            Odds are your balance over the eligible supply, nothing else. No tiers, no
            multipliers, no lock-up.
          </p>
        </div>
      </div>
    </div>
  );
}
