import { createServerFn } from "@tanstack/react-start";

export const getVault = createServerFn({ method: "GET" }).handler(async () => {
  const { readVault } = await import("./vault.server");
  return readVault();
});
