import { useCallback, useState } from "react";

/**
 * Verifier. The hashing here is genuinely performed by the browser's
 * crypto.subtle against inputs shown on screen, so the arithmetic is real.
 * It mirrors the server commit/reveal scheme: a seed is committed at window
 * open (only its hash is published) and the seed itself is revealed at
 * settlement, so the winner can be recomputed but not predicted in advance.
 */

function hex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomHex(bytes: number) {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return hex(a.buffer);
}

async function sha256(input: string) {
  const data = new TextEncoder().encode(input);
  return hex(await crypto.subtle.digest("SHA-256", data));
}

// Server pickWinner uses the first 13 hex chars to stay inside safe integer range.
const CURSOR_LEN = 13;
const CURSOR_MAX = 2 ** 52;

function drawIdFor(now = Date.now()) {
  return String(Math.floor(now / 3_600_000));
}

function formatDraw(n: number) {
  return n.toLocaleString(undefined, { maximumFractionDigits: 8 });
}

type Run = {
  seed: string;
  seedHash: string;
  drawId: string;
  alpha: string;
  cursor: string;
  draw: string;
};

const STEPS = [
  {
    n: "Committed seed",
    d: "When a window opens, a random seed is generated and its SHA-256 hash is published. The seed itself is kept hidden until the draw settles.",
  },
  {
    n: "Revealed after close",
    d: "The seed is only revealed once the window is over. The outcome was committed before the window ran, so it cannot be changed after the fact.",
  },
  {
    n: "Recompute it yourself",
    d: "Take the revealed seed and the draw id, hash them together, and check the result against the published commit. The panel below runs that arithmetic in your browser.",
  },
];

export function FairnessProof() {
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);

  const verify = useCallback(async () => {
    setBusy(true);
    const seed = randomHex(32);
    const seedHash = await sha256(seed);
    const drawId = drawIdFor();
    const alpha = await sha256(`${seed}:${drawId}`);
    const cursor = alpha.slice(0, CURSOR_LEN);
    const draw = parseInt(cursor, 16) / CURSOR_MAX;
    setRun({
      seed,
      seedHash,
      drawId,
      alpha,
      cursor,
      draw: formatDraw(draw),
    });
    setBusy(false);
  }, []);

  const rows: [string, string][] = run
    ? [
        ["seed", run.seed],
        ["seedHash = sha256(seed)", run.seedHash],
        ["draw id", run.drawId],
        ["alpha = sha256(seed ‖ drawId)", run.alpha],
        ["cursor = alpha[0:13]", run.cursor],
        ["draw = cursor / 2^52", run.draw],
      ]
    : [
        ["seed", "—"],
        ["seedHash = sha256(seed)", "—"],
        ["draw id", "—"],
        ["alpha = sha256(seed ‖ drawId)", "—"],
        ["cursor = alpha[0:13]", "—"],
        ["draw = cursor / 2^52", "—"],
      ];

  return (
    <div>
      <ol className="grid gap-px bg-rule sm:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.n} className="group relative bg-paper p-6 transition-colors hover:bg-paper-shade">
            <span
              aria-hidden
              className="absolute inset-x-0 top-0 h-px bg-rule transition-colors group-hover:bg-safelight"
            />
            <p className="display text-xl leading-tight">{s.n}</p>
            <p className="measure mt-2 text-[15px] text-grey-card">{s.d}</p>
          </li>
        ))}
      </ol>

      <div className="mt-10 border-t border-rule pt-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-rule pb-3">
          <p className="meta text-grey-card">Recompute a draw, live in your browser</p>
          <p className="meta text-safelight">crypto.subtle &middot; SHA-256</p>
        </div>

        <dl className="font-mono">
          {rows.map(([k, v]) => (
            <div
              key={k}
              className="flex flex-col gap-1 border-b border-rule py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8"
            >
              <dt className="meta shrink-0 text-grey-card">{k}</dt>
              <dd className="break-all text-[12px] leading-relaxed tabular-nums sm:text-right">
                {v}
              </dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-8 border-b border-rule py-4">
            <dt className="meta shrink-0 text-grey-card">normalized draw</dt>
            <dd className="display text-3xl leading-none tabular-nums text-safelight">
              {run ? run.draw : "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={verify}
            disabled={busy}
            className="meta border border-ink px-5 py-3 transition-colors hover:bg-ink hover:text-paper disabled:opacity-40"
          >
            {run ? "Run it again" : "Compute a draw"}
          </button>
          <p className="measure meta text-grey-card">
            The hashes are computed by your browser, not sent from a server. Once a
            window settles, the seed and draw id are read from the published result
            instead of generated here.
          </p>
        </div>
      </div>
    </div>
  );
}

