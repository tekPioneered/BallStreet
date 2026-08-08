import { useEffect, useRef, useState } from "react";

const W = 1200;
const H = 300;
const N = 160;

function gauss(x: number, mu: number, sigma: number) {
  return Math.exp(-((x - mu) ** 2) / (2 * sigma * sigma));
}

function channel(mu: number, sigma: number, bias: number, tilt: number, ev: number) {
  const pts: number[] = [];
  const shift = tilt * 0.16 + ev * 0.055;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    let v =
      gauss(t, mu + shift, sigma) * 0.86 +
      gauss(t, 0.1 + shift * 0.5, 0.085) * (0.3 + bias) +
      gauss(t, 0.92 + shift * 0.8, 0.05) * (0.14 + bias * 0.6);
    v += Math.sin(i * (1.7 + bias * 3)) * 0.014;
    pts.push(Math.max(0, Math.min(1.1, v)));
  }
  return pts;
}

function pathFrom(pts: number[], scale: number, close: boolean) {
  const step = W / (N - 1);
  let d = close ? `M 0 ${H}` : "";
  pts.forEach((v, i) => {
    const y = H - Math.min(v, 1) * (H - 8) * scale;
    d += `${i === 0 && !close ? " M" : " L"} ${(i * step).toFixed(1)} ${y.toFixed(1)}`;
  });
  if (close) d += ` L ${W} ${H} Z`;
  return d;
}

export type Reading = {
  ev: number;
  shadows: number;
  mids: number;
  highs: number;
  clipLow: boolean;
  clipHigh: boolean;
};

export function Histogram({
  ev,
  onReading,
}: {
  ev: number;
  onReading?: (r: Reading) => void;
}) {
  const [tilt, setTilt] = useState(0);
  const [scales, setScales] = useState<[number, number, number, number]>([1, 1, 1, 1]);
  const emit = useRef(onReading);
  emit.current = onReading;

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    setScales([0, 0, 0, 0]);
    const start = performance.now();
    const dur = 1100;
    const delays = [0, 80, 160, 240];
    let raf = 0;
    const tick = (now: number) => {
      const e = now - start;
      setScales(
        delays.map((d) => {
          const p = Math.max(0, Math.min(1, (e - d) / dur));
          return 1 - Math.pow(1 - p, 3);
        }) as [number, number, number, number],
      );
      if (e < dur + 260) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const r = channel(0.4, 0.15, 0.1, tilt, ev);
  const g = channel(0.49, 0.13, 0.04, tilt, ev);
  const b = channel(0.58, 0.17, 0.0, tilt, ev);
  const lum = r.map((v, i) => (v * 0.3 + (g[i] ?? 0) * 0.59 + (b[i] ?? 0) * 0.11) * 1.05);

  const seg = (a: number, z: number) => {
    const s = lum.slice(Math.floor(N * a), Math.floor(N * z));
    return s.reduce((x, y) => x + y, 0) / (s.length || 1);
  };
  const total = seg(0, 1) * 3 || 1;
  const clipLow = (lum[0] ?? 0) > 0.32;
  const clipHigh = (lum[N - 1] ?? 0) > 0.28;

  useEffect(() => {
    emit.current?.({
      ev,
      shadows: (seg(0, 0.33) / total) * 100,
      mids: (seg(0.33, 0.66) / total) * 100,
      highs: (seg(0.66, 1) / total) * 100,
      clipLow,
      clipHigh,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tilt, ev]);

  return (
    <div
      className="group relative -mt-2"
      onMouseMove={(e) => {
        const b2 = e.currentTarget.getBoundingClientRect();
        setTilt(((e.clientX - b2.left) / b2.width) * 2 - 1);
      }}
      onMouseLeave={() => setTilt(0)}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-[19vw] max-h-[240px] min-h-[150px] w-full"
        role="img"
        aria-label="Live RGB histogram reading of the RAW capture"
        style={{
          WebkitMaskImage:
            "linear-gradient(to right, transparent 0%, #000 9%, #000 91%, transparent 100%)",
          maskImage:
            "linear-gradient(to right, transparent 0%, #000 9%, #000 91%, transparent 100%)",
        }}
      >
        <g stroke="#14110E" strokeOpacity="0.08" strokeWidth="1" vectorEffect="non-scaling-stroke">
          {Array.from({ length: 11 }, (_, i) => (
            <line key={i} x1={(W / 12) * (i + 1)} y1="0" x2={(W / 12) * (i + 1)} y2={H} />
          ))}
          {[1, 2, 3].map((i) => (
            <line key={i} x1="0" y1={(H / 4) * i} x2={W} y2={(H / 4) * i} />
          ))}
        </g>
        <path d={pathFrom(r, scales[0], true)} fill="#C1442A" fillOpacity="0.20" />
        <path d={pathFrom(g, scales[1], true)} fill="#7E9A86" fillOpacity="0.18" />
        <path d={pathFrom(b, scales[2], true)} fill="#6C82AB" fillOpacity="0.18" />
        <path
          d={pathFrom(lum, scales[3], false)}
          fill="none"
          stroke="#14110E"
          strokeOpacity="0.75"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-rule" />
      <div
        className="pointer-events-none absolute inset-y-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{ left: `${((tilt + 1) / 2) * 100}%` }}
      >
        <div className="h-full w-px bg-safelight opacity-60" />
      </div>
    </div>
  );
}
