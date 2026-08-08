/**
 * Ticker logo via Logo.dev. Publishable key, browser side only.
 * Falls back to the ticker text if the logo is missing.
 *
 * Logos are warmed into the browser cache up front (see preloadTickerLogos), so
 * the reveal never waits on a network round trip.
 */
import { useState } from "react";

const TOKEN = import.meta.env["VITE_LOVABLE_CONNECTOR_LOGO_DEV_API_KEY"] as
  | string
  | undefined;

/** One canonical URL per ticker so the warm cache and the <img> agree. */
export function logoUrl(ticker: string, size = 40) {
  if (!TOKEN) return undefined;
  return `https://img.logo.dev/ticker/${ticker}?token=${TOKEN}&size=${size * 2}&format=png&retina=true`;
}

const warmed = new Set<string>();

/** Fire and forget: pulls every logo into cache while the window is still open. */
export function preloadTickerLogos(tickers: string[], size = 40) {
  if (typeof window === "undefined" || !TOKEN) return;
  for (const ticker of tickers) {
    const key = `${ticker}:${size}`;
    if (warmed.has(key)) continue;
    warmed.add(key);
    const url = logoUrl(ticker, size);
    if (!url) continue;
    const img = new Image();
    img.decoding = "async";
    img.src = url;
  }
}

export function TickerLogo({
  ticker,
  size = 40,
}: {
  ticker: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const src = logoUrl(ticker, size);

  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden border border-rule bg-paper-shade/60"
      style={{ width: size, height: size }}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={`${ticker} logo`}
          width={size}
          height={size}
          loading="eager"
          decoding="async"
          fetchPriority="high"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        <span className="meta text-[0.6rem] text-grey-card">{ticker}</span>
      )}
    </span>
  );
}
