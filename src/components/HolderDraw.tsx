/**
 * The wallet draw.
 *
 * The asset reel is a reel because the asset is one of a fixed set. The wallet
 * is not: it is a point on a line of weights, so this shows exactly that. Every
 * entered wallet is a segment sized by its share of the entry weight, the
 * marker sweeps that line, and it stops on the point the seed picked.
 *
 * It reads the same whether there are five holders or fifty thousand: the
 * listed wallets keep their own segments and everyone below them is one honest
 * block on the right, so the line always totals the whole field.
 *
 * Transform only, one text node updated per frame, no re-render while running.
 */
import { useEffect, useMemo, useRef, useState } from "react";

const SPIN_MS = 2100;
const LAND_MS = 1900;
/** Sweeps completed before the marker starts easing into its point. */
const SWEEPS = 3;

function short(a: string) {
  return a.length > 12 ? `${a.slice(0, 5)}…${a.slice(-4)}` : a;
}

type Segment = {
  address: string | null;
  pct: number;
  start: number;
  width: number;
  count?: number;
};

export function HolderDraw({
  candidates,
  winner,
  winnerPct = 0,
  field,
  running,
  startDelayMs = 700,
}: {
  candidates: { address: string; winPct: number }[];
  /** Settled winning address, or null while the draw has not resolved. */
  winner: string | null;
  /** The winner's own share of the entry weight, from the server. */
  winnerPct?: number;
  /** Everyone outside the listed wallets, kept as one aggregate block. */
  field?: { count: number; pct: number } | null;
  /** True only once the asset has landed and a winner is known. */
  running: boolean;
  startDelayMs?: number;
}) {
  const segments = useMemo<Segment[]>(() => {
    const listed = candidates.map((c) => ({
      address: c.address,
      pct: Math.max(c.winPct, 0),
    }));


    // The winner always gets its own segment, even when it sits below the
    // listed wallets, so the marker never lands on an anonymous block.
    let rest = field ? { count: field.count, pct: Math.max(field.pct, 0) } : null;
    if (winner && !listed.some((c) => c.address === winner)) {
      const pct = winnerPct > 0 ? winnerPct : Math.min(rest?.pct ?? 0, 0.01);
      listed.push({ address: winner, pct });
      if (rest) rest = { count: Math.max(0, rest.count - 1), pct: Math.max(0, rest.pct - pct) };
    }

    const all: { address: string | null; pct: number; count?: number }[] = [...listed];
    if (rest && rest.pct > 0.0001) all.push({ address: null, pct: rest.pct, count: rest.count });

    const total = all.reduce((s, a) => s + a.pct, 0);
    if (!(total > 0)) return [];

    // Widths are drawn with a floor so a small holder is still visible, then
    // normalised. The numbers on screen stay the true shares.
    const MIN_W = 1.4;
    const raw = all.map((a) => Math.max((a.pct / total) * 100, MIN_W));
    const scale = 100 / raw.reduce((s, w) => s + w, 0);

    let cursor = 0;
    return all.map((a, i) => {
      const width = raw[i]! * scale;
      const seg: Segment = { address: a.address, pct: a.pct, start: cursor, width };
      if (a.count !== undefined) seg.count = a.count;
      cursor += width;
      return seg;
    });
  }, [candidates, winner, winnerPct, field]);

  const winnerIndex = useMemo(
    () => segments.findIndex((s) => s.address && s.address === winner),
    [segments, winner],
  );

  const markerRef = useRef<HTMLDivElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);
  const rafRef = useRef(0);
  const startedRef = useRef(false);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");

  const target = useMemo(() => {
    const seg = segments[winnerIndex];
    return seg ? seg.start + seg.width / 2 : 50;
  }, [segments, winnerIndex]);

  useEffect(() => {
    if (!running || startedRef.current || segments.length < 2 || winnerIndex < 0) return;
    startedRef.current = true;

    const marker = markerRef.current;
    if (!marker) return;

    const place = (pos: number) => {
      marker.style.transform = `translate3d(${pos}%, 0, 0)`;
      const node = readoutRef.current;
      if (!node) return;
      const seg = segments.find((s) => pos >= s.start && pos < s.start + s.width);
      node.textContent = seg
        ? seg.address
          ? short(seg.address)
          : `field · ${seg.count ?? 0} wallets`
        : "";
    };

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduce) {
      place(target);
      setPhase("done");
      return;
    }

    setPhase("running");
    const startAt = performance.now() + startDelayMs;

    const tick = (now: number) => {
      if (now < startAt) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      const t = now - startAt;
      if (t < SPIN_MS) {
        // Constant sweep, easing only at the very end of the phase so the
        // handover into the landing is not a visible speed jump.
        const p = t / SPIN_MS;
        place(((p * SWEEPS) % 1) * 100);
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, (t - SPIN_MS) / LAND_MS);
      const eased = 1 - Math.pow(1 - p, 4);
      // One last full pass, then settle onto the point.
      const from = 0;
      const to = 100 + target;
      const pos = (from + (to - from) * eased) % 100;
      place(p < 1 ? pos : target);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPhase("done");
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running, segments, winnerIndex, target, startDelayMs]);

  // Without a real field there is nothing honest to draw.
  if (segments.length < 2 || winnerIndex < 0) return null;

  const done = phase === "done";

  return (
    <div className="border border-rule bg-paper">
      <div className="flex items-baseline justify-between border-b border-rule px-4 py-2">
        <p className="meta text-grey-card">Step 2 · Winning wallet</p>
        <p className="meta text-safelight">
          {done ? "Winner locked" : phase === "running" ? "Walking the weights" : "Starting"}
        </p>
      </div>

      {/* The weight line. Segment width is the wallet's share of the draw. */}
      <div className="px-4 pt-5">
        <div className="relative h-16 border border-rule bg-paper-shade">
          {segments.map((s, i) => {
            const isWinner = i === winnerIndex;
            return (
              <div
                key={`${s.address ?? "field"}-${i}`}
                className={`absolute inset-y-0 border-r border-paper transition-colors duration-700 ${
                  done && isWinner
                    ? "bg-safelight"
                    : s.address
                      ? "bg-ink/15"
                      : "bg-ink/[0.06]"
                } ${done && !isWinner ? "opacity-40" : "opacity-100"}`}
                style={{ left: `${s.start}%`, width: `${s.width}%` }}
              />
            );
          })}

          {/* The marker. One transform per frame. */}
          <div
            ref={markerRef}
            aria-hidden
            className="absolute inset-y-[-6px] left-0 w-px bg-safelight will-change-transform"
            style={{ transform: "translate3d(0,0,0)" }}
          >
            <span className="absolute -top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 bg-safelight" />
            <span className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 bg-safelight" />
          </div>
        </div>

        <div className="mt-2 flex items-baseline justify-between">
          <span
            ref={readoutRef}
            className="meta tabular-nums text-ink"
            aria-live="off"
          />
          <span className="meta text-grey-card">
            {segments.length - (segments.some((s) => !s.address) ? 1 : 0)} wallets shown
            {field?.count ? ` · ${field.count.toLocaleString()} in the field` : ""}
          </span>
        </div>
      </div>

      <div className="mt-4 border-t border-rule px-4 py-3">
        {done && winner ? (
          <div className="row-in flex flex-wrap items-baseline justify-between gap-2">
            <span className="display text-xl text-safelight">Winner selected</span>
            <span className="meta text-grey-card tabular-nums">
              {winnerPct > 0 ? `${winnerPct.toFixed(2)}% of the weight` : ""}
            </span>
            <a
              className="meta text-safelight underline decoration-rule underline-offset-4"
              href={`https://solscan.io/account/${winner}`}
              target="_blank"
              rel="noreferrer"
            >
              {short(winner)} takes the position
            </a>
          </div>
        ) : (
          <p className="meta text-grey-card">
            Every entered wallet holds a length of the line equal to its balance. The seed
            picks one point.
          </p>
        )}
      </div>
    </div>
  );
}
