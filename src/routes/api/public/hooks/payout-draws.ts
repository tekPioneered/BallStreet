import { createFileRoute } from "@tanstack/react-router";

/**
 * Sends settled prizes to their winners.
 *
 * The recipient of every transfer is the winner recorded on the settled draw,
 * so this route has no parameter that could point funds elsewhere. Each asset
 * pays once; a repeated call is a no-op.
 */
export const Route = createFileRoute("/api/public/hooks/payout-draws")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const gate = process.env["TREASURY_HOOK_SECRET"];
        if (gate && request.headers.get("x-treasury-secret") !== gate) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const { payoutPendingDraws } = await import("@/lib/treasury.server");
          const paid = await payoutPendingDraws();
          return Response.json({ ok: true, paid });
        } catch (err) {
          const message = err instanceof Error ? err.message : "payout failed";
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});
