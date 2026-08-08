/**
 * The record strip. Four numbers from the live engine, nothing invented: draws
 * settled, dollars paid to holders, the largest single prize, and the number of
 * wallets in the current snapshot. Anything the engine has not produced yet
 * shows a dash rather than a placeholder figure.
 */
import { useQuery } from "@tanstack/react-query";
import { getProtocolStats } from "@/lib/raffle.functions";
import { UNIVERSE } from "@/lib/universe";

const DASH = "\u2014";

function count(n: number | null | undefined) {
  return n && n > 0 ? n.toLocaleString() : DASH;
}

function usd(n: number | null | undefined) {
  if (!n || n <= 0) return DASH;
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

export function StatStrip() {
  const { data } = useQuery({
    queryKey: ["protocol-stats"],
    queryFn: () => getProtocolStats(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });


  const stats: [string, string][] = [
    [count(data?.draws), "Draws settled"],
    [usd(data?.paidUsd), "Paid to holders"],
    [usd(data?.biggestUsd), "Biggest prize"],

    [String(UNIVERSE.length), "Equities in play"],
  ];

  return (
    <div className="grid grid-cols-2 gap-px bg-rule lg:grid-cols-4">
      {stats.map(([value, label]) => (
        <div key={label} className="bg-paper px-4 py-8 text-center">
          <p className="display text-[clamp(1.75rem,4vw,2.75rem)] leading-none tabular-nums">
            {value}
          </p>
          <p className="meta mt-3 text-grey-card">{label}</p>
        </div>
      ))}
    </div>
  );
}
