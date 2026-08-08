import { createFileRoute } from "@tanstack/react-router";

/** Called hourly by the scheduler to close and settle the finished window. */
export const Route = createFileRoute("/api/public/hooks/settle-draws")({
  server: {
    handlers: {
      POST: async () => {
        const { settleDueDraws } = await import("@/lib/raffle.server");
        const settled = await settleDueDraws();
        return Response.json({ ok: true, settled });
      },
    },
  },
});
