import { createFileRoute, Link } from "@tanstack/react-router";
import { Reveal } from "@/components/Reveal";
import { PageShell, PageHead } from "@/components/PageShell";

export const Route = createFileRoute("/games/")({
  head: () => ({
    meta: [
      { title: "Games · RAW" },
      {
        name: "description",
        content:
          "On-chain games played for real stock equities on Solana. Raffle is live now; more games are on the way.",
      },
      { property: "og:title", content: "Games · RAW" },
      {
        property: "og:description",
        content:
          "On-chain games played for real stock equities on Solana. Raffle is live now; more games are on the way.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: GamesPage,
});

const GAMES = [
  {
    id: "raffle",
    name: "Raffle",
    state: "live",
    description:
      "Draw every 30 minutes. The fees buy tokenised equities and one holder wins them. One entry per token held.",
    to: "/games/raffle",
  },
  {
    id: "more",
    name: "More games",
    state: "soon",
    description:
      "Reserved for future on-chain games. No release date, no guarantee.",
    to: null,
  },
];

function GamesPage() {
  return (
    <PageShell>
      <PageHead
        eyebrow="On-chain games for real equities"
        title="Games"
        lead="Raffle is live now. A second card is reserved for future games, with no release date or guarantee."
      />

      <Reveal
        as="section"
        variant="fade"
        duration={600}
        className="mx-auto max-w-[1180px] border-b border-rule px-4 py-12 sm:px-8 lg:py-20"
      >
        <div className="grid gap-px bg-rule sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((game, i) => {
            const isLive = game.state === "live";
            const Wrapper = game.to ? Link : "div";
            const wrapperProps = game.to
              ? {
                  to: game.to,
                  className:
                    "group relative block bg-paper p-6 transition-colors hover:bg-paper-shade focus:outline-none focus:ring-inset focus:ring-1 focus:ring-safelight",
                }
              : {
                  className:
                    "group relative block bg-paper p-6 transition-colors hover:bg-paper-shade",
                };

            return (
              <Reveal
                key={game.id}
                variant="up"
                delay={i * 60}
                duration={700}
                as={Wrapper as any}
                {...(wrapperProps as any)}
              >
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-px bg-rule transition-colors group-hover:bg-safelight"
                />
                <div className="flex items-start justify-between gap-4">
                  <p className="display text-2xl leading-none">{game.name}</p>
                  <span
                    className={`meta border px-2 py-1 text-xs ${
                      isLive
                        ? "border-safelight text-safelight"
                        : "border-rule text-grey-card"
                    }`}
                  >
                    {isLive ? "Live" : "Coming soon"}
                  </span>
                </div>
                <p className="measure mt-4 text-[15px] text-grey-card">
                  {game.description}
                </p>
                {isLive ? (
                  <p className="meta mt-6 inline-flex items-center gap-2 text-ink transition-colors group-hover:text-safelight">
                    Play now
                    <span
                      aria-hidden
                      className="h-px w-4 bg-ink transition-all duration-500 group-hover:w-6 group-hover:bg-safelight"
                    />
                  </p>
                ) : (
                  <p className="meta mt-6 text-grey-card">&mdash;</p>
                )}
              </Reveal>
            );
          })}
        </div>
      </Reveal>
    </PageShell>
  );
}
