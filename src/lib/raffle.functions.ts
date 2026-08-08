import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const addressSchema = z
  .string()
  .trim()
  .regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, "Enter a valid Solana address");

export const getRaffleBoard = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) =>
    z.object({ address: z.string().trim().max(64).optional() }).parse(input ?? {}),
  )
  .handler(async ({ data }) => {
    const { readBoard } = await import("./raffle.server");
    return readBoard(data.address || undefined);
  });

export const enterRaffle = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ address: addressSchema }).parse(input))
  .handler(async ({ data }) => {
    const { enterCurrentDraw } = await import("./raffle.server");
    return enterCurrentDraw(data.address);
  });

/**
 * Records a winner's keep-or-flip decision. The wallet must sign the exact
 * message the board displayed, so the decision can only be made by its owner.
 */
export const chooseOutcome = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) =>
    z
      .object({
        drawId: z.number().int().positive(),
        address: addressSchema,
        choice: z.enum(["keep", "flip"]),
        signature: z.string().trim().min(64).max(120),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    const { chooseDrawOutcome } = await import("./outcome.server");
    return chooseDrawOutcome(data);
  });

/**
 * Just the record numbers. The homepage strip uses this instead of the full
 * board so the landing page costs one cheap aggregate, no matter the traffic.
 */
export const getProtocolStats = createServerFn({ method: "GET" }).handler(async () => {
  const { readProtocolStats } = await import("./raffle.server");
  return readProtocolStats();
});

/**
 * Forces a settlement pass. Safe to call from any client: the engine takes a
 * cross-worker lock and only settles windows whose close time has passed.
 */
export const settleNow = createServerFn({ method: "POST" }).handler(async () => {
  const { settleDueDraws } = await import("./raffle.server");
  const settled = await settleDueDraws();
  return { settled };
});

/**
 * Phase one of the close: returns the asset drawn for any window whose clock
 * has run out. Pure computation from the committed seed, so the reel can land
 * immediately instead of waiting on the swap.
 */
export const revealNow = createServerFn({ method: "POST" }).handler(async () => {
  const { revealDueDraws } = await import("./raffle.server");
  return { revealed: await revealDueDraws() };
});
