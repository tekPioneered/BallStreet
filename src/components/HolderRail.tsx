/**
 * Top wallets rail. Mirrors the left section rail, on the raffle page only:
 * a fixed column of the largest $RAW holders with their share of supply and the
 * chance that share buys in the open window. Collapses into a normal panel
 * below the rail breakpoint.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

const DASH = "\u2014";

export type RailHolder = { address: string; holdPct: number; winPct: number };

function short(addr: string) {
  return `${addr.slice(0, 4)}\u2026${addr.slice(-4)}`;
}

function Rows({
  holders,
  mine,
  limit,
  fill = false,
}: {
  holders: RailHolder[];
  mine?: string | undefined;
  limit: number;
  fill?: boolean;
}) {
  // The rail always shows a full column: real holders first, empty slots after,
  // so the list reads as a instrument scale rather than a short stub.
  const real = holders.slice(0, limit);
  const slots: (RailHolder | null)[] = fill
    ? [...real, ...Array.from({ length: Math.max(0, limit - real.length) }, () => null)]
    : real.length
      ? real
      : Array.from({ length: 6 }, () => null);

  return (
    <ol className={`flex flex-col ${fill ? "h-full" : ""}`}>
      {slots.map((h, i) => {
        const you = Boolean(h && mine && h.address === mine);
        return (
          <li
            key={h?.address ?? `slot-${i}`}
            className={`border-t border-rule ${fill ? "flex-1 min-h-0 flex flex-col justify-center py-1.5" : "py-2.5"} ${
              i === slots.length - 1 ? "border-b" : ""
            } ${you ? "bg-paper-shade/60" : ""}`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="meta text-grey-card/70 tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className={`meta flex-1 ${you ? "text-safelight" : "text-ink"}`}>
                {h ? short(h.address) : DASH}
                {you ? " \u00b7 you" : ""}
              </span>
              <span
                className={`meta tabular-nums ${you ? "text-safelight" : "text-grey-card"}`}
              >
                {h ? `${h.winPct.toFixed(h.winPct < 1 ? 2 : 1)}%` : DASH}
              </span>
            </div>
            <span aria-hidden className="mt-2 block h-px w-full bg-rule">
              <span
                className="block h-px origin-left bg-safelight transition-transform duration-700"
                style={{ transform: `scaleX(${h ? Math.min(1, h.winPct / 100) : 0})` }}
              />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function HolderRail({
  holders = [],
  mine,
}: {
  holders?: RailHolder[];
  mine?: string | undefined;
}) {
  // The board sits inside transformed reveal wrappers, which would trap a fixed
  // element. The rail is portalled to the body so it pins to the viewport.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const rail = (
    <aside
        aria-label="Top wallets"
        className="fixed inset-y-0 right-0 z-30 hidden w-[15rem] flex-col border-l border-rule bg-paper/70 px-5 py-8 backdrop-blur-sm xl:flex"
      >
        <p className="meta text-grey-card">Top wallets</p>
        <p className="meta mt-1 text-grey-card/70">Share of supply, win chance</p>
        <div className="mt-4 min-h-0 flex-1">
          <Rows holders={holders} mine={mine} limit={15} fill />
        </div>
      <p className="meta mt-4 text-grey-card/70">
        {holders.length ? "Read from chain each window" : "Empty until the mint is live"}
      </p>
    </aside>
  );

  return (
    <>
      {mounted ? createPortal(rail, document.body) : null}

      {/* Inline fallback below the rail breakpoint */}
      <section className="bg-paper p-6 xl:hidden lg:p-8" aria-label="Top wallets">
        <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-3">
          <p className="meta text-grey-card">Top wallets</p>
          <p className="meta text-grey-card/70">Win chance</p>
        </div>
        <div className="pt-4">
          <Rows holders={holders} mine={mine} limit={10} />
        </div>
      </section>
    </>
  );
}
