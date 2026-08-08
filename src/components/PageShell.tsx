import type { ReactNode } from "react";
import { Parallax, ScrollProgress } from "@/components/Reveal";
import { SiteNav } from "@/components/SiteNav";

export function PageShell({
  children,
  railed = false,
}: {
  children: ReactNode;
  /** Reserves room for a fixed right rail on wide screens. */
  railed?: boolean;
}) {
  return (
    <div
      className={`min-h-screen overflow-x-hidden bg-paper text-ink lg:pl-[13rem] ${
        railed ? "xl:pr-[15rem]" : ""
      }`}
    >
      <ScrollProgress />
      <SiteNav />
      <main id="top">
        {children}

        <footer className="border-t border-rule">
          <div className="mx-auto flex max-w-[1180px] items-end justify-between gap-8 px-4 py-10 sm:px-8">
            <Parallax speed={0.1} axis="x">
              <p className="display text-5xl leading-none">RAW</p>
            </Parallax>
            <p className="meta text-grey-card">No post · File ends here</p>
          </div>
        </footer>
      </main>
    </div>
  );
}

export function PageHead({
  eyebrow,
  title,
  lead,
}: {
  eyebrow: string;
  title: string;
  lead?: string;
}) {
  return (
    <header className="mx-auto max-w-[1180px] border-b border-rule px-4 pt-24 pb-10 sm:px-8 lg:pt-20">
      <p className="meta text-grey-card">{eyebrow}</p>
      <h1 className="display mt-3 text-[15vw] leading-[0.85] lg:text-[7rem]">{title}</h1>
      {lead ? (
        <p className="measure mt-6 text-[clamp(1.05rem,1.6vw,1.25rem)] leading-snug text-ink">
          {lead}
        </p>
      ) : null}
    </header>
  );
}
