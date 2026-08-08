/**
 * How the wallet winner is chosen. Static, factual description of the exact
 * server procedure: weighted snapshot, committed seed, cumulative walk.
 * No simulated numbers.
 */
const STEPS = [
  {
    k: "01",
    t: "Snapshot",
    d: "At the close every holder balance is read on chain. Your entry weight is your token balance, nothing else.",
  },
  {
    k: "02",
    t: "Seed",
    d: "The seed is generated and its hash is published before the window opens, so it cannot be changed after entries are known.",
  },
  {
    k: "03",
    t: "Walk",
    d: "Weights are laid end to end. The revealed seed maps to one point on that line, and the wallet holding that point takes the position.",
  },
];

export function HolderPick({ seedHash }: { seedHash?: string | null }) {
  return (
    <div className="border border-rule bg-paper">
      <div className="flex items-baseline justify-between border-b border-rule px-4 py-2">
        <p className="meta text-grey-card">How the wallet is picked</p>
        <p className="meta text-safelight">Weighted by balance</p>
      </div>
      <ol className="grid gap-px bg-rule sm:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.k} className="bg-paper px-4 py-5">
            <p className="meta text-safelight tabular-nums">{s.k}</p>
            <p className="mt-2 text-sm leading-tight">{s.t}</p>
            <p className="meta mt-2 leading-snug text-grey-card">{s.d}</p>
          </li>
        ))}
      </ol>
      <div className="border-t border-rule px-4 py-3">
        <p className="meta text-grey-card">
          {seedHash
            ? `Commit hash ${seedHash.slice(0, 16)}\u2026 \u00b7 revealed at settlement`
            : "Commit hash published when the window opens"}
        </p>
      </div>
    </div>
  );
}
