export function StepWedge({ ev }: { ev: number }) {
  return (
    <div className="flex h-10 w-full border border-ink">
      {Array.from({ length: 21 }, (_, i) => {
        const d = i / 20;
        const l = Math.max(0, Math.min(1, d + ev * 0.06));
        const v = Math.round(20 + l * 215);
        return (
          <div
            key={i}
            title={`Patch ${i} · density ${(3 - d * 3).toFixed(2)}`}
            className="group relative flex-1 border-r border-ink last:border-r-0"
            style={{ backgroundColor: `rgb(${v} ${v - 4} ${v - 10})` }}
          >
            <span className="absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100" style={{ boxShadow: "inset 0 0 0 1px #C1442A" }} />
          </div>
        );
      })}
    </div>
  );
}
