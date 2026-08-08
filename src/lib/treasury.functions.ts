import { createServerFn } from "@tanstack/react-start";

/**
 * Public treasury address and Solscan link. Safe to expose: only the public
 * key is returned, never the private key.
 */
export const getTreasuryInfo = createServerFn({ method: "GET" }).handler(async () => {
  const { getTreasuryAddress } = await import("./solana.server");
  const address = getTreasuryAddress();
  return {
    address,
    solscan: `https://solscan.io/account/${address}`,
  };
});
