import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Histogram } from "@/components/Histogram";
import { StepWedge } from "@/components/StepWedge";
import { Reveal, Parallax } from "@/components/Reveal";
import { SectionMark } from "@/components/SectionMark";
import { PageShell } from "@/components/PageShell";
import { StatStrip } from "@/components/StatStrip";
import { getTreasuryInfo } from "@/lib/treasury.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RAW" },
      {
        name: "description",
        content:
          "Hold $RAW and every trade adds real assets behind your token. Tokenised equities, verifiable draws, and more to come.",
      },
      { property: "og:title", content: "RAW" },
      {
        property: "og:description",
        content:
          "Hold $RAW and every trade adds real assets behind your token. Tokenised equities, verifiable draws, and more to come.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <PageShell>
      {/* Hero */}
      <header>
        <div className="mx-auto max-w-[1180px] px-4 pt-24 pb-8 sm:px-8 lg:pt-16">
          <Parallax speed={0.14} axis="x">
            <h1 className="display w-full text-[24vw] leading-[0.78] lg:text-[15.5rem]">
              RAW
            </h1>
          </Parallax>
          <div className="mt-4 max-w-2xl">
            <p className="text-[clamp(1.25rem,2.5vw,1.75rem)] leading-snug text-ink">
              Real world assets, without the boring part. On-chain games played for real stock equities on Solana.
            </p>
          </div>
        </div>

        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <Histogram ev={0} />
        </div>

        <div className="mx-auto max-w-[1180px] px-4 sm:px-8">
          <Link
            to="/games/raffle"
            className="meta inline-flex items-center gap-2 border-b border-rule py-2 text-grey-card transition-colors hover:text-ink"
          >
            Just hold <span className="text-safelight">$RAW</span>, you are auto entered in the raffle, drawn every 30 minutes
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>

        {/* In short */}
        <div className="mx-auto max-w-[1180px] border-b border-rule px-4 py-14 sm:px-8">
          <StatStrip />
        </div>
      </header>

      {/* What this is */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="overview"
        className="mx-auto grid max-w-[1180px] gap-8 border-b border-rule px-4 py-20 sm:px-8 lg:grid-cols-12 lg:py-32"
        aria-labelledby="what"
      >
        <Reveal variant="left" distance={64} className="lg:col-span-3">
          <SectionMark label="The idea in full" />
          <h2 id="what" className="display text-4xl leading-[0.95]">
            What this is
          </h2>
          <div className="mt-8 hidden lg:block">
            <StepWedge ev={0} />
          </div>
        </Reveal>
        <Reveal
          variant="up"
          delay={140}
          className="measure space-y-6 text-[16px] lg:col-span-7 lg:col-start-5"
        >
          <p>
            RAW turns trading fees into real world assets and hands them to holders. The
            pump.fun creator fee on every $RAW trade is claimed to a vault, and half of it
            buys tokenised equities on Solana. The universe spans indices, blue chips and
            frontier names, each one a transferable token backed by the underlying share.
          </p>
          <p>
            Whatever the vault buys during a half hour window is drawn to one holder when
            that window closes, as a single clean position rather than a pile of dust. Entries are the
            balance in your wallet at the snapshot, so there is nothing to stake, nothing
            to lock and no transaction to send.
          </p>
          <p>
            The draw is settled with verifiable randomness bound to a future Solana slot,
            which means the winner cannot be known or nudged before the window closes.
            Every result is a transaction you can read back.
          </p>
          <div className="mt-2 flex w-fit flex-wrap gap-px bg-rule">
            <Link
              to="/games/raffle"
              className="meta bg-paper px-5 py-3 transition-colors hover:bg-paper-shade hover:text-safelight"
            >
              See the draw &rarr;
            </Link>
            <Link
              to="/how-it-works"
              className="meta bg-paper px-5 py-3 text-grey-card transition-colors hover:bg-paper-shade hover:text-ink"
            >
              How it works &rarr;
            </Link>
          </div>
        </Reveal>

      </Reveal>

      {/* Read the mechanism */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        className="mx-auto grid max-w-[1180px] gap-8 border-b border-rule px-4 py-20 sm:px-8 lg:grid-cols-12 lg:py-32"
        aria-labelledby="mechanism"
      >
        <Reveal variant="left" distance={64} className="lg:col-span-6">
          <SectionMark label="Entry, odds and the fairness proof" />
          <h2 id="mechanism" className="display text-4xl leading-[0.95] lg:text-5xl">
            Read the mechanism
          </h2>
        </Reveal>
        <Reveal
          variant="up"
          delay={120}
          className="flex flex-col items-start justify-between gap-8 lg:col-span-5 lg:col-start-8"
        >
          <Link
            to="/how-it-works"
            className="meta inline-flex items-center gap-3 border border-ink px-6 py-3.5 transition-colors hover:bg-ink hover:text-paper"
          >
            How it works
            <span aria-hidden className="inline-block h-px w-6 bg-current" />
          </Link>
          <TreasuryLink />
        </Reveal>
      </Reveal>
    </PageShell>
  );
}

function TreasuryLink() {
  const { data } = useQuery({
    queryKey: ["treasury-info"],
    queryFn: () => getTreasuryInfo(),
    staleTime: 60_000 * 60,
  });

  if (!data?.address) return null;

  return (
    <div className="w-full">
      <p className="meta text-grey-card">Protocol treasury</p>
      <a
        href={data.solscan}
        target="_blank"
        rel="noopener noreferrer"
        className="group mt-2 inline-flex items-center gap-2 break-all font-mono text-sm text-ink transition-colors hover:text-safelight"
      >
        <span>{data.address}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden
          className="shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        >
          <path d="M1.5 10.5 10.5 1.5M10.5 1.5H3.5M10.5 1.5V8.5" />
        </svg>
      </a>
    </div>
  );
}
