import { createFileRoute } from "@tanstack/react-router";

/**
 * Runs one treasury cycle: claim creator fees and allocate half to the prize
 * reserve. The equity is selected and bought only after its raffle closes.
 *
 * The route takes no parameters. Every destination is fixed by the protocol,
 * so calling it repeatedly can only advance the same committed path; it can
 * never redirect funds. It is gated by the Supabase publishable key in the
 * `apikey` header, which is the canonical auth pattern for pg_cron.
 */
export const Route = createFileRoute("/api/public/hooks/treasury-cycle")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const provided = request.headers.get("apikey") ?? request.headers.get("x-api-key");
        const anon =
          process.env["SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["SUPABASE_ANON_KEY"] ??
          process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
          process.env["VITE_SUPABASE_ANON_KEY"];
        const gate = process.env["TREASURY_HOOK_SECRET"];

        const authorized =
          (anon && provided === anon) || (gate && provided === gate);

        if (!authorized) {
          return new Response("Unauthorized", { status: 401 });
        }

        try {
          const { runTreasuryCycle } = await import("@/lib/treasury.server");
          const result = await runTreasuryCycle();
          return Response.json({ ok: true, ...result });
        } catch (err) {
          const message = err instanceof Error ? err.message : "treasury cycle failed";
          return Response.json({ ok: false, error: message }, { status: 500 });
        }
      },
    },
  },
});
