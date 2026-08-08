import { useEffect, useRef, useState, type ReactNode } from "react";

/* ------------------------------------------------------------------ */
/* Shared scroll ticker: one rAF loop, one scroll listener for the    */
/* whole page. Each subscriber reads layout once per frame.            */
/* ------------------------------------------------------------------ */

type Sub = () => void;
const subs = new Set<Sub>();
let frame = 0;
let bound = false;

function tick() {
  frame = 0;
  for (const s of subs) s();
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(tick);
}
function subscribe(fn: Sub) {
  subs.add(fn);
  if (!bound && typeof window !== "undefined") {
    bound = true;
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
  }
  schedule();
  return () => {
    subs.delete(fn);
  };
}

export function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* ------------------------------------------------------------------ */
/* Reveal                                                              */
/* ------------------------------------------------------------------ */

export type RevealVariant =
  | "fade"
  | "up"
  | "left"
  | "right"
  | "scale"
  | "skew"
  | "wipe"
  | "rule";

function hiddenStyle(variant: RevealVariant, d: number): React.CSSProperties {
  switch (variant) {
    case "left":
      return { opacity: 0, transform: `translate3d(-${d}px,0,0)` };
    case "right":
      return { opacity: 0, transform: `translate3d(${d}px,0,0)` };
    case "up":
      return { opacity: 0, transform: `translate3d(0,${Math.min(d, 32)}px,0)` };
    case "scale":
      return { opacity: 0, transform: "scale3d(0.965,0.965,1)" };
    case "skew":
      return {
        opacity: 0,
        transform: `translate3d(${d * 0.5}px,10px,0) skewY(1.2deg)`,
      };
    case "wipe":
      return {
        opacity: 1,
        clipPath: "inset(0 100% 0 0)",
        transform: `translate3d(${Math.min(d, 24)}px,0,0)`,
      };
    case "rule":
      return { opacity: 1, transform: "scale3d(0,1,1)" };
    default:
      return { opacity: 0, transform: "translate3d(0,0,0)" };
  }
}

function shownStyle(variant: RevealVariant): React.CSSProperties {
  if (variant === "wipe")
    return { opacity: 1, clipPath: "inset(0 0% 0 0)", transform: "translate3d(0,0,0)" };
  if (variant === "rule") return { opacity: 1, transform: "scale3d(1,1,1)" };
  return { opacity: 1, transform: "translate3d(0,0,0) scale3d(1,1,1) skewY(0deg)" };
}

export function Reveal({
  children,
  delay = 0,
  variant,
  from,
  distance = 48,
  duration = 900,
  once = true,
  as: Tag = "div",
  className = "",
  style,
  ...rest
}: {
  children: ReactNode;
  delay?: number;
  variant?: RevealVariant;
  /** legacy alias for variant */
  from?: RevealVariant;
  distance?: number;
  duration?: number;
  once?: boolean;
  as?: React.ElementType;
  className?: string;
  style?: React.CSSProperties;
  [key: string]: unknown;
}) {
  const v: RevealVariant = variant ?? from ?? "up";
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      setShown(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setAnimating(true);
            setShown(true);
            if (once) io.disconnect();
          } else if (!once) {
            setShown(false);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.04 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once]);

  const isRule = v === "rule";

  return (
    <Tag
      ref={ref}
      onTransitionEnd={() => setAnimating(false)}
      className={`${className} motion-safe:transition-[opacity,transform,clip-path] motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]`}
      style={{
        transitionDuration: `${duration}ms`,
        transitionDelay: `${delay}ms`,
        transformOrigin: isRule ? "left center" : undefined,
        backfaceVisibility: "hidden",
        willChange: animating || !shown ? "transform, opacity" : "auto",
        ...(shown ? shownStyle(v) : hiddenStyle(v, distance)),
        ...style,
      }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------------ */
/* Parallax: transform-only drift, driven by the shared ticker        */
/* ------------------------------------------------------------------ */

export function Parallax({
  children,
  speed = 0.08,
  axis = "y",
  className = "",
}: {
  children: ReactNode;
  speed?: number;
  axis?: "x" | "y";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    let last = Number.NaN;
    return subscribe(() => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > window.innerHeight + 200) return;
      const progress =
        (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight;
      const offset = Math.round(-progress * speed * 100 * 10) / 10;
      if (offset === last) return;
      last = offset;
      el.style.transform =
        axis === "x" ? `translate3d(${offset}px,0,0)` : `translate3d(0,${offset}px,0)`;
    });
  }, [speed, axis]);

  return (
    <div ref={ref} className={className} style={{ willChange: "transform" }}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ScrollProgress: compositor-only scaleX hairline                    */
/* ------------------------------------------------------------------ */

export function ScrollProgress() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return subscribe(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      el.style.transform = `scale3d(${p},1,1)`;
    });
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-px">
      <div
        ref={ref}
        className="h-px origin-left bg-safelight"
        style={{ transform: "scale3d(0,1,1)", willChange: "transform" }}
      />
    </div>
  );
}
