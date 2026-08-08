import { createFileRoute } from "@tanstack/react-router";

/**
 * Refreshes the current window's entry list from the live holder snapshot.
 *
 * Takes no input: the mint and the exclusion list are configuration, so no
 * caller can point the snapshot somewhere else. Settlement runs this itself;
 * this endpoint exists so the loop can be tested and watched on demand.
 */
export const Route = createFileRoute("/api/public/hooks/snapshot-holders")({
  server: {
    handlers: {
      POST: async () => {
        const { getMint, snapshotHoldersIntoDraw } = await import("@/lib/holders.server");
        if (!getMint()) {
          return Response.json(
            { ok: false, error: "RAW_MINT is not configured" },
            { status: 400 },
          );
        }

        const { ensureCurrentDraw } = await import("@/lib/raffle.server");
        const draw = await ensureCurrentDraw();
        const result = await snapshotHoldersIntoDraw(draw.id);

        return Response.json({ ok: true, ...result });
      },
    },
  },
});
