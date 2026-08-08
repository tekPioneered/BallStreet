/**
 * The draw board. Real state from the raffle engine: the open window, the pool
 * the vault has bought, the settled log and the all time record. Nothing here
 * is simulated. Where the engine has no rows yet, the board shows a dash and
 * says what will fill it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { PrizeSpinner } from "@/components/PrizeSpinner";

import { HolderRail } from "@/components/HolderRail";
import { enterRaffle, getRaffleBoard, revealNow, settleNow } from "@/lib/raffle.functions";
import { RARITY_WEIGHT, UNIVERSE, rarityIn, spendShareIn } from "@/lib/universe";
import { useRarityMap } from "@/lib/useRarity";

const DASH = "\u2014";
const STORE_KEY = "raw.address";
/** Test wallets that should not appear in the public winners list. */
const EXCLUDED_WINNERS = ["DPHgMJPRP6iUtdTwvjUJm6b5MaWqWQHPH9P5gLsTYUkm"];


/** Counts down to the real close of the open window, not a fixed clock grid. */
function useCountdown(endIso?: string) {
  const [ms, setMs] = useState<number | null>(null);

  useEffect(() => {
    if (!endIso) return;
    const end = new Date(endIso).getTime();
    let raf = 0;
    let last = -1;
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      const sec = Math.floor(left / 1000);
      // Update state if the second has changed, or if we hit zero for the first time.
      if (sec !== last || (left === 0 && last !== 0)) {
        last = sec;
        setMs(left);
      }
      if (left > 0) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [endIso]);

  return ms;
}


function Panel({
  label,
  status,
  children,
  className = "",
}: {
  label: string;
  status?: string | undefined;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`relative overflow-hidden bg-paper p-6 lg:p-8 ${className}`}>
      <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-3">
        <p className="meta text-grey-card">{label}</p>
        {status ? (
          <span className="meta flex items-center gap-2 text-safelight">
            <span aria-hidden className="h-1.5 w-1.5 bg-safelight" />
            {status}
          </span>
        ) : null}
      </div>
      <div className="pt-6">{children}</div>
    </section>
  );
}

function Th({
  children,
  align = "left",
  className = "",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={`meta pb-2 font-normal text-grey-card ${
        align === "right" ? "text-right" : "text-left"
      } ${className}`}
    >
      {children}
    </th>
  );
}


function usd(n: number) {
  return n > 0 ? `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : DASH;
}

function pad(n: number) {
  return String(Math.max(0, n)).padStart(2, "0");
}

export function RaffleBoard() {
  const qc = useQueryClient();

  const [address, setAddress] = useState<string>("");
  const [input, setInput] = useState("");
  
  const [error, setError] = useState<string | null>(null);

  /** The draw whose close we are waiting on, and the one being replayed. */
  const [watchedId, setWatchedId] = useState<number | null>(null);
  const [resultId, setResultId] = useState<number | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORE_KEY);
    if (saved) setAddress(saved);
  }, []);

  const fetchBoard = useServerFn(getRaffleBoard);
  const join = useServerFn(enterRaffle);
  const settle = useServerFn(settleNow);
  const reveal = useServerFn(revealNow);

  const board = useQuery({
    queryKey: ["raffle-board", address],
    queryFn: () => fetchBoard({ data: { address: address || undefined } }),
    refetchInterval: watchedId !== null ? 2_000 : 15_000,
  });


  const enter = useMutation({
    mutationFn: (addr: string) => join({ data: { address: addr } }),
    onSuccess: (_data, addr) => {
      window.localStorage.setItem(STORE_KEY, addr);
      setAddress(addr);
      setError(null);
      qc.invalidateQueries({ queryKey: ["raffle-board"] });
    },
    onError: (e: unknown) => setError(e instanceof Error ? e.message : "Entry failed"),
  });

  const data = board.data;
  const ms = useCountdown(data?.draw.windowEnd);
  const total = ms ?? 0;
  const windowMs = data
    ? Math.max(
        1,
        new Date(data.draw.windowEnd).getTime() - new Date(data.draw.windowStart).getTime(),
      )
    : 1_800_000;
  const mins = Math.floor(total / 60000);
  const secs = Math.floor(total / 1000) % 60;
  const progress = ms === null ? 0 : Math.min(1, Math.max(0, 1 - total / windowMs));
  /** Acceleration threshold: the reel only moves into its closing run at 10s. */
  const closing = ms !== null && total <= 10_000;
  const timeUp = ms !== null && total <= 0;
  /** Set by the asset reel; gates the holder reel so the two run in order. */
  const [assetRevealed, setAssetRevealed] = useState(false);

  // A new window always starts sealed. Never carry the previous
  // window's reveal state into the next draw.
  useEffect(() => {
    setAssetRevealed(false);
  }, [data?.draw.id]);

  // The clock hit zero: hold on to the draw being closed and ask the engine to
  // settle it now rather than waiting for the next background pass.
  useEffect(() => {
    if (!timeUp || !data) return;
    setWatchedId((prev) => prev ?? data.draw.id);
  }, [timeUp, data]);

  // Step one, on the tick: ask only for the drawn ticker. This is a pure read
  // of the committed seed, so it comes back in milliseconds and the reel lands
  // right as the clock hits zero.
  const [drawnNow, setDrawnNow] = useState<{ id: number; ticker: string } | null>(null);

  useEffect(() => {
    setDrawnNow(null);
  }, [data?.draw.id]);

  useEffect(() => {
    if (watchedId === null) return;
    let cancelled = false;
    let timer = 0;
    const ask = () => {
      reveal({})
        .then((res) => {
          if (cancelled) return;
          const hit = res.revealed.find((r) => r.id === watchedId);
          if (hit) {
            setDrawnNow(hit);
            // Both results are locked in the same pass, so refresh the board to
            // pull the winning wallet through with the ticker.
            qc.invalidateQueries({ queryKey: ["raffle-board"] });
            window.clearInterval(timer);
          }
        })
        .catch(() => {});
    };
    ask();
    timer = window.setInterval(ask, 1_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [watchedId, reveal, qc]);

  // Step two, in the background: the buy, the holder snapshot and the payout.
  useEffect(() => {
    if (watchedId === null) return;
    let cancelled = false;
    const kick = () => {
      settle({})
        .catch(() => {})
        .finally(() => {
          if (!cancelled) qc.invalidateQueries({ queryKey: ["raffle-board"] });
        });
    };
    kick();
    const timer = window.setInterval(kick, 4_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [watchedId, settle, qc]);


  // The watched draw has landed in the log: replay it on the reel, then let the
  // holder reel run off the same result.
  const settledWatched =
    watchedId !== null ? (data?.log?.find((d) => d.id === watchedId) ?? null) : null;

  useEffect(() => {
    if (!settledWatched) return;
    setResultId(settledWatched.id);
    setWatchedId(null);
    const t = window.setTimeout(() => setResultId(null), 150_000);
    return () => window.clearTimeout(t);
  }, [settledWatched?.id]);

  const resultDraw = resultId !== null ? (data?.log?.find((d) => d.id === resultId) ?? null) : null;
  const resultReplay =
    resultId !== null && data?.lastDraw?.id === resultId ? data.lastDraw : null;






  const { map: bands } = useRarityMap();

  const poolTotal = useMemo(
    () => (data?.prizes ?? []).reduce((s, p) => s + p.valueUsd, 0),
    [data],
  );

  // One total only: unspent SOL carried forward at its live USD value, plus any
  // tokenised position already bought for this draw. Never hide carry-over when
  // a prize item exists, and never count draw.prizeValueUsd a second time.
  const livePool = (data?.reserve.usd ?? 0) + poolTotal;




  // Once a mint is configured, holders are entered automatically by balance
  // snapshot, so the field is a lookup rather than a sign-up.
  const autoEntry = data?.entryMode === "holders";

  const submit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const value = (address || input).trim();
      if (!value) {
        setError(autoEntry ? "Enter your Solana address to see your odds" : "Enter your Solana address");
        return;
      }
      if (autoEntry) {
        setError("");
        setAddress(value);
        return;
      }
      enter.mutate(value);
    },
    [address, input, enter, autoEntry, setAddress],
  );

  // Test roll. Only reachable with ?demo=1 in the URL so it never appears on
  // the public board, and it is labelled as a test everywhere it shows.
  const [demoOn, setDemoOn] = useState(false);
  const [demoPrize, setDemoPrize] = useState<{ ticker: string; name: string; usd: number } | null>(
    null,
  );
  const [demoSpin, setDemoSpin] = useState(false);

  useEffect(() => {
    setDemoOn(new URLSearchParams(window.location.search).has("demo"));
  }, []);

  const runDemo = useCallback(() => {
    if (demoSpin) return;
    const totalWeight = UNIVERSE.reduce((s, u) => s + RARITY_WEIGHT[rarityIn(bands, u.ticker)], 0);
    let roll = Math.random() * totalWeight;
    let pick = UNIVERSE[0]!;
    for (const asset of UNIVERSE) {
      roll -= RARITY_WEIGHT[rarityIn(bands, asset.ticker)];
      if (roll <= 0) {
        pick = asset;
        break;
      }
    }
    const pot = data?.reserve.usd ?? 0;
    setDemoPrize({
      ticker: pick.ticker,
      name: pick.name,
      usd: pot * spendShareIn(bands, pick.ticker),
    });
    setDemoSpin(true);
    window.setTimeout(() => setDemoSpin(false), 1200);
  }, [demoSpin, data, bands]);

  // The asset the reel must land on. Priority: the instant reveal at the close,
  // then the board's own record of it, then the settled log for a replay.
  const liveTicker =
    (drawnNow && drawnNow.id === data?.draw.id ? drawnNow.ticker : null) ??
    data?.draw.drawnTicker ??
    null;
  const resultTicker = resultDraw?.ticker ?? resultReplay?.ticker ?? liveTicker ?? null;
  const resultAsset = resultTicker
    ? (UNIVERSE.find((u) => u.ticker === resultTicker) ?? null)
    : null;
  const drawing = watchedId !== null;
  /** The settled winning address for the draw currently on screen, if any. */
  const holderWinner =
    resultDraw?.winner ??
    data?.draw.drawnWinner ??
    (data?.log?.[0]?.id === data?.draw?.id ? (data?.log?.[0]?.winner ?? null) : null);


  const reelPrizes = demoPrize
    ? [demoPrize]
    : resultAsset
      ? [{ ticker: resultAsset.ticker, name: resultAsset.name }]
      : (data?.prizes ?? []);
  // Once the asset is known the reel must land. It only keeps running while the
  // window is closing and nothing has been drawn yet.
  const reelClosing = demoPrize
    ? demoSpin
    : resultAsset
      ? false
      : drawing || closing;
  const reelUsd = demoPrize
    ? demoPrize.usd
    : resultDraw
      ? (resultReplay?.valueUsd ?? resultDraw.prizeValueUsd ?? 0)
      : livePool;



  return (
    <div className="grid gap-px bg-rule">

      {/* ── the window: prize pool, clock, entry ─────────────────────── */}
      <section className="relative overflow-hidden bg-paper p-6 lg:p-8">
        <div className="pb-8 text-center">
          <p className="meta text-grey-card">Prize pool</p>
          <p className="display mt-1 text-[clamp(3.5rem,10vw,6rem)] leading-[0.82] tabular-nums text-safelight">
            {usd(livePool)}
          </p>
          {data?.prizes.length ? (
            <p className="meta mt-4 text-grey-card">
              Current position plus every unspent amount carried forward
            </p>
          ) : null}


        </div>


        <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-3">
          <p className="meta text-grey-card">
            Draw {data ? `#${String(data.draw.id).padStart(3, "0")}` : DASH}
          </p>
          <span className="meta flex items-center gap-3 text-safelight">
            {demoOn ? (
              <button
                type="button"
                onClick={runDemo}
                disabled={demoSpin}
                className="meta border border-safelight px-2 py-0.5 text-safelight disabled:opacity-40"
              >
                {demoSpin ? "Rolling" : "Test roll"}
              </button>
            ) : null}
            <span
              aria-hidden
              className={`h-1.5 w-1.5 bg-safelight ${reelClosing ? "animate-pulse" : ""}`}
            />
            {demoSpin
              ? "Test roll"
              : drawing
                ? "Drawing"
                : resultDraw
                  ? `Result · draw #${String(resultDraw.id).padStart(3, "0")}`
                  : closing
                    ? "Closing"
                    : "Open"}
          </span>
        </div>

        <PrizeSpinner
          prizes={reelPrizes}
          closing={reelClosing}
          prizeUsd={reelUsd}
          onRevealChange={setAssetRevealed}
        />

        {/* Step two: the winning wallet, stated plainly once the asset has
            landed. No second reel — the seed already fixed this address. */}
        {assetRevealed && holderWinner ? (
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-rule py-4">
            <p className="meta text-grey-card">Winning wallet</p>
            <a
              href={`https://solscan.io/account/${holderWinner}`}
              target="_blank"
              rel="noreferrer"
              className="meta text-safelight underline-offset-4 hover:underline"
            >
              {holderWinner.slice(0, 4)}…{holderWinner.slice(-4)}
            </a>
          </div>
        ) : null}







        <div className="grid gap-px bg-rule lg:grid-cols-[1.2fr_1fr]">
          <div className="bg-paper py-8 lg:pr-10">
            <p className="meta text-grey-card">Prize bands</p>
            <p className="measure mt-3 max-w-[52ch] text-ink">
              {data?.prizes.length
                ? "The drawn band sets the share paid from the prize pool. The rest stays in the pot for the next round."
                : "Each stock has a fixed band based on how established and sought-after the underlying asset is. The band that lands decides the payout share. Everything not paid rolls into the next round."}
            </p>
          </div>

          <div className="flex flex-col justify-between bg-paper py-8 lg:pl-10">
            <div>
              <p className="meta text-grey-card">Closes in</p>
              <p
                className={`display mt-1 text-[clamp(3rem,8vw,4.5rem)] leading-none tabular-nums transition-colors duration-500 ${
                  closing ? "text-safelight" : ""
                }`}
              >
                {ms === null ? "--:--" : `${pad(mins)}:${pad(secs)}`}
              </p>
            </div>

          </div>
        </div>

        {/* all-time record — sits directly under the entries block */}
        <div className="border-t border-rule">
          <div className="flex items-baseline justify-between gap-4 border-b border-rule py-4">
            <p className="meta text-grey-card">All time</p>
            <span className="meta flex items-center gap-2 text-safelight">
              <span aria-hidden className="h-1.5 w-1.5 bg-safelight" />
              {data?.allTime.draws ? "On chain" : "No draws yet"}
            </span>
          </div>
          <dl className="grid gap-y-8 py-10 sm:grid-cols-3 sm:gap-y-0">
            <div className="min-w-0 sm:pr-8">
              <dd className="display text-all-time leading-[0.85] tabular-nums">
                {data ? data.allTime.draws : DASH}
              </dd>
              <dt className="meta mt-2 text-grey-card">Draws settled</dt>
            </div>
            <div className="min-w-0 sm:border-l sm:border-rule sm:px-8">
              <dd className="display text-all-time leading-[0.85] tabular-nums">
                {data?.allTime.paidUsd ? usd(data.allTime.paidUsd) : DASH}
              </dd>
              <dt className="meta mt-2 text-grey-card">Paid to holders</dt>
            </div>
            <div className="min-w-0 sm:border-l sm:border-rule sm:pl-8">
              <dd className="display text-all-time leading-[0.85] tabular-nums text-safelight">
                {data?.allTime.biggestUsd ? usd(data.allTime.biggestUsd) : DASH}
              </dd>
              <dt className="meta mt-2 text-grey-card">Biggest prize</dt>
            </div>
          </dl>



        </div>




        {/* window progress hairline */}
        <div className="relative h-px w-full bg-rule" aria-hidden>
          <span
            className="absolute inset-y-0 left-0 bg-safelight"
            style={{ width: `${progress * 100}%`, willChange: "width" }}
          />
        </div>

        {/* entry desk */}
        <form onSubmit={submit} className="pt-6">
          <p className="meta text-grey-card">
            {autoEntry
              ? data?.entered
                ? "You are in this window"
                : "Check your weight in this window"
              : data?.entered
                ? "You are in this window"
                : "Enter this window"}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-px bg-rule">
            <input
              value={address || input}
              onChange={(e) => {
                setAddress("");
                setInput(e.target.value);
              }}
              spellCheck={false}
              placeholder="Solana address"
              aria-label="Solana address"
              className="meta min-w-0 flex-1 bg-paper px-4 py-3 text-ink outline-none placeholder:text-grey-card"
            />
            <button
              type="submit"
              disabled={!autoEntry && (enter.isPending || data?.entered)}
              className="meta group flex items-center gap-3 bg-paper px-5 py-3 transition-colors hover:text-safelight disabled:text-grey-card"
            >
              {autoEntry
                ? "Check odds"
                : data?.entered
                  ? "Entered"
                  : enter.isPending
                    ? "Entering"
                    : "Enter draw"}
              <span
                aria-hidden
                className="h-px w-6 bg-ink transition-[width,background-color] duration-500 group-hover:w-10 group-hover:bg-safelight"
              />
            </button>
          </div>
          {error ? <p className="meta mt-3 text-safelight">{error}</p> : null}
          <p className="meta mt-6 text-grey-card">
            {autoEntry
              ? "Holding $RAW is the entry. Balances are read from chain when the window closes and one entry weight is your balance."
              : "Pre-launch test mode: one entry per address, weight of one, until the mint is live."}{" "}
            Commit hash {data ? `${data.draw.seedHash.slice(0, 16)}\u2026` : DASH}
          </p>
        </form>

      </section>

      {/* ── top wallets: fixed right rail on wide screens ───────────── */}
      <HolderRail holders={data?.topHolders ?? []} mine={address || undefined} />

      <Panel
        label="Recent winners"
        status={data?.log?.some(
          (d) => d.winner,
        ) ? "On chain" : undefined}
      >
        {data?.log?.filter(
          (d) => d.winner,
        ).length ? (
          <ul className="divide-y divide-rule">
            {data.log
              .filter((d) => d.winner)
              .slice(0, 5)
              .map((d) => {
                const excluded = EXCLUDED_WINNERS.includes(d.winner!);
                return (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 py-4"
                  >
                    <div className="flex min-w-0 items-baseline gap-4">
                      <span className="meta text-grey-card tabular-nums">
                        #{String(d.id).padStart(3, "0")}
                      </span>
                      {excluded ? (
                        <span className="meta text-grey-card">Anonymous</span>
                      ) : (
                        <a
                          href={`https://solscan.io/account/${d.winner}`}
                          target="_blank"
                          rel="noreferrer"
                          className="meta truncate transition-colors hover:text-safelight"
                        >
                          {d.winner!.slice(0, 4)}
                          {"\u2026"}
                          {d.winner!.slice(-4)}
                        </a>
                      )}
                    </div>
                    <div className="flex items-baseline gap-8">
                      <span className="meta text-grey-card">{d.ticker ?? DASH}</span>
                      <span className="text-lg tabular-nums text-safelight">
                        {d.prizeValueUsd ? usd(d.prizeValueUsd) : DASH}
                      </span>
                      {d.tx ? (
                        <a
                          href={`https://solscan.io/tx/${d.tx}`}
                          target="_blank"
                          rel="noreferrer"
                          className="meta transition-colors hover:text-safelight"
                        >
                          Transfer proof
                        </a>
                      ) : (
                        <span className="meta text-grey-card">Sending</span>
                      )}
                    </div>
                  </li>
                );
              })}
          </ul>
        ) : (
          <p className="meta py-6 text-grey-card">
            No settled draws yet. Every payout will list the winning wallet and the
            transfer signature on chain.
          </p>
        )}
      </Panel>


    </div>
  );
}
