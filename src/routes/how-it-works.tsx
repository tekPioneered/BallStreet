import { createFileRoute, Link } from "@tanstack/react-router";
import { Reveal } from "@/components/Reveal";
import { SectionMark } from "@/components/SectionMark";
import { OddsCalculator } from "@/components/OddsCalculator";
import { HolderPick } from "@/components/HolderPick";
import { FairnessProof } from "@/components/FairnessProof";
import { PageShell, PageHead } from "@/components/PageShell";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [
      { title: "How it works · RAW" },
      {
        name: "description",
        content:
          "How a RAW draw works end to end: the creator fee, entry by balance, the odds formula and randomness you can recompute in your own browser.",
      },
      { property: "og:title", content: "How it works · RAW" },
      {
        property: "og:description",
        content:
          "Entry rules, the odds formula and the fairness proof behind every $RAW draw.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HowItWorksPage,
});

const FLOW: [string, string][] = [
  [
    "Trades pay the creator fee",
    "Every $RAW trade on pump.fun pays a creator fee. It is claimed to the vault, converted, and spent on tokenised equities: index funds, large caps and a thin frontier band.",
  ],
  [
    "The window closes and one holder wins",
    "When the window closes balances are snapshotted, one entry is counted per token, and the equities bought during that window are transferred to a single wallet in the settlement transaction.",
  ],
];

const RULES: [string, string][] = [
  [
    "Hold, and you are in",
    "There is no signup, no deposit and no transaction to send. If $RAW sits in your wallet when the window closes, you are in that draw.",
  ],
  [
    "One entry per token",
    "Entries are your balance at snapshot. Ten times the tokens is ten times the tickets, and there is no tier, multiplier or lock-up on top of that.",
  ],
  [
    "Rarity is set by the live market",
    "Bands are not hand picked. Before every draw the whole universe is ranked by the live price of the tokenised share and cut into four bands of fixed size: the cheapest names land in Common, the most expensive in Prime. A stock that runs can climb a band, and one that fades can drop, so the reel tracks the real market instead of a static list.",
  ],
  [
    "Rarity decides the prize size",
    "Band sizes never change, so the odds are constant: a Common draw pays out 25% of the reserve and carries the rest forward, an Uncommon pays 40%, Rare 65%, Prime 100%. A run of small hits makes the pot grow. Windows run every 30 minutes, on the hour and the half hour.",
  ],

  [
    "Delivered, not claimed",
    "The prize is transferred to the winning wallet in the settlement transaction. There is no claim window and nothing expires.",
  ],
];

const FAIRNESS: [string, string][] = [
  [
    "Committed seed",
    "When a window opens, a random seed is generated and its SHA-256 hash is published. The seed itself is kept hidden until the draw settles.",
  ],
  [
    "Revealed after close",
    "The seed is only revealed once the window is over. The outcome was committed before the window ran, so it cannot be changed after the fact.",
  ],
  [
    "Recompute it yourself",
    "Take the revealed seed and the draw id, hash them together, and check the result against the published commit. The panel below runs that arithmetic in your browser.",
  ],
];


function HowItWorksPage() {
  return (
    <PageShell>
      <PageHead
        eyebrow="The mechanism, end to end"
        title="How it works"
        lead="Fees buy equities, one holder wins them every 30 minutes, and the draw itself is arithmetic you can rerun. Everything on this page is the mechanism, not a promise about it."
      />

      {/* Flow */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="flow"
        className="mx-auto grid max-w-[1180px] gap-8 border-b border-rule px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24"
        aria-labelledby="flow-h"
      >
        <Reveal variant="left" distance={64} className="lg:col-span-3">
          <SectionMark label="Two steps, nothing between them" />
          <h2 id="flow-h" className="display text-4xl leading-[0.95]">
            The loop
          </h2>
        </Reveal>
        <Reveal variant="up" delay={120} className="lg:col-span-8 lg:col-start-5">
          <ol className="grid gap-px bg-rule">
            {FLOW.map(([t, d]) => (
              <li key={t} className="group bg-paper p-6 transition-colors hover:bg-paper-shade">
                <p className="display text-xl leading-tight">{t}</p>
                <p className="measure mt-2 text-[15px] text-grey-card">{d}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </Reveal>

      {/* Rules */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="rules"
        className="mx-auto grid max-w-[1180px] gap-8 border-b border-rule px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24"
        aria-labelledby="rules-h"
      >
        <Reveal variant="left" distance={64} className="lg:col-span-3">
          <SectionMark label="Four rules, no small print" />
          <h2 id="rules-h" className="display text-4xl leading-[0.95]">
            How entry works
          </h2>
        </Reveal>
        <Reveal variant="up" delay={120} className="lg:col-span-8 lg:col-start-5">
          <ol className="grid gap-px bg-rule sm:grid-cols-2">
            {RULES.map(([t, d]) => (
              <li
                key={t}
                className="group relative bg-paper p-6 transition-colors hover:bg-paper-shade"
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-px bg-rule transition-colors group-hover:bg-safelight"
                />
                <p className="display text-xl leading-tight">{t}</p>
                <p className="measure mt-2 text-[15px] text-grey-card">{d}</p>
              </li>
            ))}
          </ol>
        </Reveal>
      </Reveal>

      {/* Odds */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="odds"
        className="riser mx-auto grid max-w-[1180px] gap-8 border-b border-rule px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24"
        aria-labelledby="odds-h"
      >
        <span aria-hidden className="riser-tint" />
        <Reveal variant="left" distance={64} className="lg:col-span-3">
          <SectionMark label="Work out your own odds" />
          <h2 id="odds-h" className="display text-4xl leading-[0.95]">
            Your odds
          </h2>
          <p className="measure meta mt-6 text-grey-card">
            The draw formula, evaluated on numbers you set. Move the sliders to see what
            a balance is worth across a day and a week.
          </p>
        </Reveal>
        <Reveal variant="up" delay={120} duration={900} className="lg:col-span-8 lg:col-start-5">
          <OddsCalculator />
        </Reveal>
      </Reveal>

      {/* Fairness */}
      <Reveal
        as="section"
        variant="fade"
        duration={600}
        id="fairness"
        className="mx-auto grid max-w-[1180px] gap-8 px-4 py-16 sm:px-8 lg:grid-cols-12 lg:py-24"
        aria-labelledby="fair-h"
      >
        <Reveal variant="left" distance={64} className="lg:col-span-3">
          <SectionMark label="The operator cannot pick the winner" />
          <h2 id="fair-h" className="display text-4xl leading-[0.95]">
            Fairness
          </h2>
          <p className="measure meta mt-6 text-grey-card">
            Verifiable randomness, not a promise of good behaviour. See{" "}
            <Link to="/protocol" className="text-safelight underline underline-offset-4">
              Protocol
            </Link>{" "}
            for what is still a trust assumption.
          </p>
        </Reveal>
        <div className="lg:col-span-8 lg:col-start-5">
          <Reveal variant="up" delay={120}>
            <ul className="grid gap-px bg-rule sm:grid-cols-3">
              {FAIRNESS.map(([t, d]) => (
                <li key={t} className="bg-paper p-6">
                  <p className="display text-xl leading-tight">{t}</p>
                  <p className="mt-2 text-[15px] text-grey-card">{d}</p>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal variant="up" delay={160} className="mt-14">
            <HolderPick />
          </Reveal>
          <Reveal variant="up" delay={200} duration={900} className="mt-14">
            <FairnessProof />
          </Reveal>
        </div>
      </Reveal>
    </PageShell>
  );
}
