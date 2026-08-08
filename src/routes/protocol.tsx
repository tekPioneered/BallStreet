import { createFileRoute, Link } from "@tanstack/react-router";
import { Reveal } from "@/components/Reveal";
import { SectionMark } from "@/components/SectionMark";
import { VaultHoldings } from "@/components/VaultHoldings";
import { PageShell, PageHead } from "@/components/PageShell";


export const Route = createFileRoute("/protocol")({
  head: () => ({
    meta: [
      { title: "Protocol · RAW" },
      {
        name: "description",
        content:
          "What the RAW vault holds, how backing per token is measured, and an honest account of the risks.",
      },
      { property: "og:title", content: "Protocol · RAW" },
      {
        property: "og:description",
        content:
          "Vault, backing per token and risk disclosure for $RAW on Solana.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProtocolPage,
});

function ProtocolPage() {
  return (
    <PageShell>
      <PageHead
        eyebrow="Vault and risk"
        title="Protocol"
        lead="Everything that decides what a draw is worth: what the vault holds, and what can go wrong."
      />



      {/* Backing */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="backing"
        className="riser mx-auto grid max-w-[1180px] gap-8 border-b border-rule px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24"
        aria-labelledby="backing-h"
      >
        <span aria-hidden className="riser-tint" />
        <Reveal variant="left" distance={64} className="lg:col-span-3">
          <SectionMark label="The vault behind the draws" />
          <h2 id="backing-h" className="display text-4xl leading-[0.95]">
            Backing
          </h2>
          <p className="measure meta mt-6 text-grey-card">
            What the vault owns, marked against live market prices. Units come from the
            vault wallet, prices from the Pyth equity feeds.
          </p>
        </Reveal>
        <Reveal variant="up" delay={120} duration={900} className="lg:col-span-8 lg:col-start-5">
          <VaultHoldings />
        </Reveal>

      </Reveal>

      {/* Disclosure */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        className="mx-auto grid max-w-[1180px] gap-8 px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24"
        id="disclosure"
        aria-labelledby="disclosure-h"
      >
        <Reveal variant="fade" className="lg:col-span-3">
          <SectionMark label="What can go wrong" />
          <h2 id="disclosure-h" className="display text-4xl leading-[0.95]">
            Risk
          </h2>
        </Reveal>
        <Reveal
          variant="up"
          delay={140}
          className="measure space-y-4 text-[15px] text-grey-card lg:col-span-7 lg:col-start-5"
        >
          <p>
            A draw is a draw. Most holders will hold for a long time and win nothing,
            and the expected value of an entry is far smaller than the price of the
            tokens it takes to earn it. Odds do not improve with a losing streak.
          </p>
          <p>
            Prize size depends entirely on trading volume. If volume dries up, the
            creator fee dries up with it and the windows are worth close to nothing.
            Nothing guarantees a minimum prize.
          </p>
          <p>
            Tokenised equities carry market risk and depend on the issuer behind them;
            they are not the underlying shares, and access to them can be restricted by
            jurisdiction.
          </p>
          <p>
            Nothing here is deployed yet, so every parameter on this page can change
            until the vault wallet, the draw program and its randomness source are
            published on chain. Until DAO handover the vault is a 3-of-5 multisig, which
            is a trust assumption rather than a guarantee written into the token. The{" "}
            <Link to="/how-it-works" className="text-safelight underline underline-offset-4">
              verifier
            </Link>{" "}
            proves the randomness, not the operator. The price of $RAW can go to zero and
            stay there, and none of this is investment advice.
          </p>
        </Reveal>
      </Reveal>
    </PageShell>
  );
}
