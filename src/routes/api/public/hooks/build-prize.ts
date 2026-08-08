import { createFileRoute } from "@tanstack/react-router";

/**
 * Stages the current hour's prize basket from a real budget figure.
 *
 * POST { budgetUsd: number } with the USD the hour's fees actually bought.
 * No budget, no prize: nothing is estimated here.
 */
export const Route = createFileRoute("/api/public/hooks/build-prize")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => null)) as
          | { budgetUsd?: number }
          | null;
        const budgetUsd = Number(body?.budgetUsd);
        if (!Number.isFinite(budgetUsd) || budgetUsd <= 0) {
          return Response.json(
            { ok: false, error: "budgetUsd must be a positive number" },
            { status: 400 },
          );
        }

        const { ensureCurrentDraw } = await import("@/lib/raffle.server");
        const { stagePrizeForDraw } = await import("@/lib/prize.server");
        const draw = await ensureCurrentDraw();
        const result = await stagePrizeForDraw(draw.id, budgetUsd);

        return Response.json({ ok: true, drawId: draw.id, ...result });
      },
    },
  },
});
