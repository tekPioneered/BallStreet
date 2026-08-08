import { createFileRoute, Link } from "@tanstack/react-router";
import { Reveal } from "@/components/Reveal";
import { RaffleBoard } from "@/components/RaffleBoard";
import { PageShell, PageHead } from "@/components/PageShell";

export const Route = createFileRoute("/games/raffle")({
  head: () => ({
    meta: [
      { title: "Raffle · RAW" },
      {
        name: "description",
        content:
          "Every 30 minutes, the tokenised equities bought that window go to one $RAW holder. One entry per token, no staking, no claiming, no signup.",
      },
      { property: "og:title", content: "Raffle · RAW" },
      {
        property: "og:description",
        content:
          "The live draw window for $RAW holders. One entry per token, settled on chain every 30 minutes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RafflePage,
});

export function RafflePage() {
  return (
    <PageShell railed>
      <PageHead
        eyebrow="Hold the token, win the equities"
        title="Raffle"
        lead="Every 30 minutes the fees buy tokenised equities, and every 30 minutes one holder gets them. Hold $RAW when the window closes and you are in that draw."
      />

      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="window"
        className="riser mx-auto max-w-[1180px] border-b border-rule px-4 pt-6 pb-16 sm:px-8 lg:pt-8 lg:pb-24"
        aria-label="Current draw window"
      >
        <span aria-hidden className="riser-tint" />
        <Reveal variant="up" delay={100} duration={900}>
          <RaffleBoard />
        </Reveal>
      </Reveal>

      <Reveal
        as="section"
        variant="fade"
        duration={600}
        className="mx-auto flex max-w-[1180px] flex-wrap items-end justify-between gap-6 px-4 py-16 sm:px-8 lg:py-24"
      >
        <div>
          <p className="meta text-grey-card">Entry, odds and the fairness proof</p>
          <p className="display mt-3 text-4xl leading-[0.95]">Read the mechanism</p>
        </div>
        <Link
          to="/how-it-works"
          className="meta group flex items-center gap-3 border border-ink px-5 py-3 transition-colors hover:border-safelight hover:text-safelight"
        >
          How it works
          <span
            aria-hidden
            className="h-px w-6 bg-ink transition-[width,background-color] duration-500 group-hover:w-10 group-hover:bg-safelight"
          />
        </Link>
      </Reveal>
    </PageShell>
  );
}
