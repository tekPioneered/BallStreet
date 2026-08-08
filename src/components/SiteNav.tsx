import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import rawMark from "@/assets/raw-mark.png.asset.json";

const LINKS = [
  { to: "/", label: "Overview" },
  { to: "/games", label: "Games" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/protocol", label: "Protocol" },
] as const;

export function SiteNav() {
  const [solid, setSolid] = useState(false);

  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 120);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      {/* Left rail, desktop */}
      <nav
        aria-label="Sections"
        className="fixed inset-y-0 left-0 z-40 hidden w-[13rem] flex-col justify-between border-r border-rule bg-paper/70 px-6 py-8 backdrop-blur-sm lg:flex"
      >
        <Link to="/" aria-label="RAW home" className="mt-12 flex justify-center">
          <img src={rawMark.url} alt="RAW" className="h-8 w-auto" />
        </Link>

        <ul className="flex flex-col gap-0">
          {LINKS.map((l, i) => (
            <li key={l.to}>
              <Link
                to={l.to}
                activeOptions={{ exact: l.to === "/" }}
                className={`meta group flex items-center gap-3 border-t border-rule py-3 text-grey-card transition-colors hover:text-ink data-[status=active]:text-safelight ${
                  i === LINKS.length - 1 ? "border-b" : ""
                }`}
              >
                <span
                  aria-hidden
                  className="h-px w-2 bg-rule transition-[width,background-color] duration-500 group-hover:w-4 group-hover:bg-ink group-data-[status=active]:w-6 group-data-[status=active]:bg-safelight"
                />
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <a
          href="https://x.com/rawpacksapp"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="RAW on X"
          className="group flex items-center gap-2.5 text-grey-card transition-colors hover:text-safelight"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden
            className="transition-transform duration-500 group-hover:scale-110"
          >
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
          <span className="meta text-xs">@rawpacksapp</span>
        </a>
      </nav>

      {/* Top bar, mobile and tablet */}
      <nav
        aria-label="Sections"
        className={`fixed inset-x-0 top-0 z-40 border-b transition-colors duration-500 lg:hidden ${
          solid
            ? "border-rule bg-paper/85 backdrop-blur-sm"
            : "border-transparent bg-transparent"
        }`}
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3">
          <Link to="/" aria-label="RAW home" className="block shrink-0">
            <img src={rawMark.url} alt="RAW" className="h-6 w-auto" />
          </Link>
          <ul className="flex items-center gap-1 overflow-x-auto">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  activeOptions={{ exact: l.to === "/" }}
                  className="meta block whitespace-nowrap border border-transparent px-2.5 py-1.5 text-grey-card transition-colors hover:border-rule hover:text-ink data-[status=active]:border-safelight data-[status=active]:text-safelight"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </>
  );
}
