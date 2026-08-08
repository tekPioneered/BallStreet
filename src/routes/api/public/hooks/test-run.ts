import { createFileRoute } from "@tanstack/react-router";

/**
 * Pre-launch dry run of the whole raffle path. Gated by TREASURY_HOOK_SECRET
 * and disabled entirely once RAW_MINT is configured.
 *
 * POST { step: "status" | "buy" | "enter" | "settle" | "payout", ... }
 */
export const Route = createFileRoute("/api/public/hooks/test-run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const gate = process.env["TREASURY_HOOK_SECRET"];
        if (!gate || request.headers.get("x-treasury-secret") !== gate) {
          return new Response("Unauthorized", { status: 401 });
        }

        const body = (await request.json().catch(() => null)) as {
          step?: string;
          solAmount?: number;
          address?: string;
          drawId?: number;
          seconds?: number;
        } | null;

        try {
          const t = await import("@/lib/testrun.server");
          switch (body?.step) {
            case "status":
              return Response.json({ ok: true, ...(await t.testStatus()) });
            case "buy":
            case "fund":
              return Response.json({ ok: true, ...(await t.testFund(Number(body.solAmount))) });
            case "buy":
              return Response.json({ ok: true, ...(await t.testBuy(Number(body.solAmount))) });
            case "enter":
              return Response.json({ ok: true, ...(await t.testEnter(String(body.address ?? ""))) });
            case "schedule":
              return Response.json({ ok: true, ...(await t.testSchedule(Number(body.seconds))) });
            case "settle":
              return Response.json({ ok: true, ...(await t.testSettle()) });
            case "payout":
              return Response.json({ ok: true, ...(await t.testPayout(Number(body.drawId))) });
            case "sweep":
              return Response.json({ ok: true, ...(await t.sweepStranded()) });
            case "transfer-debug":
              return Response.json({
                ok: true,
                ...(await t.testTransferDebug(Number(body.drawId))),
              });

            default:
              return Response.json({ ok: false, error: "unknown step" }, { status: 400 });
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : "dry run failed";
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});
