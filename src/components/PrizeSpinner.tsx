/**
 * The draw reel. Every slot is sealed: you see a rarity band and a question
 * mark, never the asset. The reel spins while the window closes, eases onto the
 * slot the seed picked, and only reveals the asset after its purchase is
 * confirmed. The holder draw is mounted after this reveal.
 *
 * GPU-driven transform only, no layout thrash.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { TickerLogo, preloadTickerLogos } from "./TickerLogo";
import { UNIVERSE, RARITY_WEIGHT, RARITY_SPEND, rarityIn, type Rarity } from "@/lib/universe";
import { useRarityMap } from "@/lib/useRarity";

const DASH = "\u2014";

const CARD_WIDTH = 156;
const SPEED_PX_PER_MS = 0.65;
/** Slow drift while the window is still open and no asset exists yet. */
const IDLE_SPEED_PX_PER_MS = 0.035;
/** Free spin held after the window closes so the result is never instant. */
const SPIN_OUT_MS = 2000;
const LAND_MS = 2000;

const TOTAL_WEIGHT = UNIVERSE.reduce((s, u) => s + RARITY_WEIGHT[u.rarity], 0);

/** Band sizes are fixed, so a band's odds hold even as its members change. */
function chanceOf(rarity: Rarity) {
  return (RARITY_WEIGHT[rarity] / TOTAL_WEIGHT) * 100;
}

const RARITY_STYLE: Record<Rarity, { seal: string; band: string }> = {
  Common: { seal: "text-grey-card", band: "bg-rule" },
  Uncommon: { seal: "text-grey-card", band: "bg-grey-card" },
  Rare: { seal: "text-ink", band: "bg-ink" },
  Prime: { seal: "text-safelight", band: "bg-safelight" },
};

export function PrizeSpinner({
  prizes,
  closing,
  prizeUsd = 0,
  golden = false,
  onRevealChange,
}: {
  prizes: { ticker: string; name: string }[];
  closing: boolean;
  /** Dollar value the winner receives, shown with the reveal. */
  prizeUsd?: number;
  /** A golden hour reel carries Prime slots only. */
  golden?: boolean;
  /** Fires true only when the purchased asset is revealed, false for a new spin. */
  onRevealChange?: (revealed: boolean) => void;
}) {
  const { map: bands } = useRarityMap();
  const slots = useMemo(
    () => (golden ? UNIVERSE.filter((u) => rarityIn(bands, u.ticker) === "Prime") : UNIVERSE),
    [golden, bands],
  );
  const segmentWidth = CARD_WIDTH * slots.length;
  const containerRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const spinningRef = useRef(false);
  const offsetRef = useRef(0);
  const [containerWidth, setContainerWidth] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [revealed, setRevealed] = useState(false);
  /** Nothing is revealed until a close has actually spun the reel. */
  const hasSpun = useRef(false);

  /** One asset per draw. Nothing is shown until the vault has actually bought. */
  const winner = prizes[0] ?? null;

  const leadIndex = useMemo(() => {
    if (!winner) return 0;
    const i = slots.findIndex((u) => u.ticker === winner.ticker);
    return i < 0 ? 0 : i;
  }, [winner, slots]);

  const landingOffset = useMemo(() => {
    if (!containerWidth) return 0;
    return Math.round(
      containerWidth / 2 - (segmentWidth + leadIndex * CARD_WIDTH + CARD_WIDTH / 2),
    );
  }, [containerWidth, leadIndex, segmentWidth]);

  // Warm every logo while the window is still open so the reveal is instant.
  useEffect(() => {
    preloadTickerLogos(slots.map((s) => s.ticker), 40);
  }, [slots]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setContainerWidth(Math.floor(entry.contentRect.width));
    });
    ro.observe(el);
    setContainerWidth(el.offsetWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (closing) {
      hasSpun.current = true;
      setRevealed(false);
      setSpinning(true);
      return;
    }
    // Never cut the reel dead at the close: hold the free spin, then land.
    if (!hasSpun.current) {
      setSpinning(false);
      return;
    }
    const t = window.setTimeout(() => setSpinning(false), SPIN_OUT_MS);
    return () => window.clearTimeout(t);
  }, [closing]);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;

    // While the window is open there is no asset yet, so the sealed slots drift
    // slowly. On close the same loop runs at full speed, then eases onto the slot.
    const idle = !spinning && !winner;

    if (spinning || idle) {
      const speed = spinning ? SPEED_PX_PER_MS : IDLE_SPEED_PX_PER_MS;
      spinningRef.current = true;
      cancelAnimationFrame(rafRef.current);
      let last = performance.now();
      
      const loop = (now: number) => {
        if (!spinningRef.current) return;
        const dt = now - last;
        last = now;
        
        offsetRef.current -= dt * speed;
        // Keep the drift inside one segment so it can loop forever.
        if (segmentWidth && offsetRef.current <= -segmentWidth * 2) {
          offsetRef.current += segmentWidth;
        }
        
        strip.style.transition = "none";
        strip.style.transform = `translate3d(${offsetRef.current}px, 0, 0)`;
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
      return () => {
        spinningRef.current = false;
        cancelAnimationFrame(rafRef.current);
      };
    }

    spinningRef.current = false;
    cancelAnimationFrame(rafRef.current);
    strip.style.transition = `transform ${LAND_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1)`;
    strip.style.transform = `translate3d(${landingOffset}px, 0, 0)`;
    offsetRef.current = landingOffset;

    const t = window.setTimeout(() => setRevealed(hasSpun.current && Boolean(winner)), LAND_MS);
    return () => window.clearTimeout(t);
  }, [spinning, landingOffset, winner, segmentWidth]);

  // The holder draw waits on this: it must never run while the asset reel is
  // still moving, so the two reads as two steps of one sequence.
  useEffect(() => {
    onRevealChange?.(revealed);
  }, [revealed, onRevealChange]);



  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden border-b bg-paper ${
        golden ? "border-safelight" : "border-rule"
      }`}
      aria-label="Draw reel"
    >
      {/* Edge fade only: the middle must stay clear so the reel is readable. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(90deg,var(--paper)_0%,transparent_14%,transparent_86%,var(--paper)_100%)]"
      />

      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-px -translate-x-1/2 bg-safelight"
      />

      {/* The reel is always on: sealed slots carry the rarity band and the pull
          odds, and the asset itself only lands once the window closes. */}
      <div
        ref={stripRef}
        className="flex will-change-transform"
        style={{ width: `${segmentWidth * 3}px`, transform: `translate3d(${landingOffset}px, 0, 0)` }}
      >

            {Array.from({ length: 3 }).map((_, repeat) =>
              slots.map((asset) => {
                const isWinner = revealed && winner?.ticker === asset.ticker;
                const rarity = rarityIn(bands, asset.ticker);
                const style = RARITY_STYLE[rarity];
                const chance = golden ? 100 / slots.length : chanceOf(rarity);
                return (
                  <div
                    key={`${repeat}-${asset.ticker}`}
                    className={`relative flex flex-col items-center justify-center border-r border-rule py-6 transition-colors duration-500 ${
                      isWinner ? "bg-paper-shade/60" : "bg-paper-shade/30"
                    }`}
                    style={{ width: `${CARD_WIDTH}px`, flex: `0 0 ${CARD_WIDTH}px` }}
                  >
                    <span aria-hidden className={`absolute inset-x-0 top-0 h-px ${style.band}`} />
                    {isWinner ? (
                      <>
                        <TickerLogo ticker={asset.ticker} size={40} />
                        <span className="mt-3 text-sm font-medium leading-tight">
                          {asset.ticker}
                        </span>
                        <span className="meta text-grey-card">{asset.name}</span>
                        {prizeUsd > 0 ? (
                          <span className="mt-1 text-sm tabular-nums text-safelight">
                            {`$${prizeUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <span
                          className={`transition duration-500 ${
                            revealed ? "opacity-30 grayscale" : "opacity-90"
                          }`}
                        >
                          <TickerLogo ticker={asset.ticker} size={40} />
                        </span>
                        <span className={`meta mt-3 leading-tight ${style.seal}`}>
                          {`${asset.ticker} · ${rarity}`}
                        </span>
                        <span className="meta mt-0.5 text-center leading-snug text-grey-card/70 tabular-nums">
                          {`${chance.toFixed(1)}% pull`}
                          <br />
                          {`pays ${Math.round(RARITY_SPEND[rarity] * 100)}% of pot`}
                        </span>
                      </>
                    )}
                  </div>
                );
          }),
        )}
      </div>


      <div className="flex items-center justify-between border-t border-rule px-6 py-2 lg:px-8">
        <span className="meta text-grey-card">
          {golden ? "Golden hour \u00b7 Prime only" : spinning ? "Drawing" : revealed ? "This round's prize" : "Sealed"}
        </span>
        <span className="meta text-safelight">
          {revealed && winner
            ? `${winner.ticker} ${winner.name}${
                prizeUsd > 0
                  ? ` \u00b7 $${prizeUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                  : ""
              }`
            : winner
              ? "Lands when the window closes"
              : `${DASH} sealed until the close`}
        </span>
      </div>
    </div>
  );
}
