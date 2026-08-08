/**
 * Placeholder for any panel that will show on-chain data once the market is live.
 * We deliberately render no numbers here. Nothing is simulated.
 */
export function PendingData({
  label,
  note,
  source,
}: {
  label: string;
  note: string;
  source: string;
}) {
  return (
    <div className="border border-rule bg-paper-shade/40 p-6">
      <div className="flex items-baseline justify-between gap-4 border-b border-rule pb-3">
        <p className="meta text-grey-card">{label}</p>
        <span className="meta flex items-center gap-2 text-safelight">
          <span aria-hidden className="h-1.5 w-1.5 bg-safelight" />
          No data yet
        </span>
      </div>
      <p className="measure meta mt-4 text-grey-card">{note}</p>
      <p className="meta mt-3 text-grey-card">Source · {source}</p>
    </div>
  );
}
