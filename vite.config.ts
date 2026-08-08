// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { fileURLToPath } from "node:url";

// The Solana SDK and its dependencies publish export maps that only declare
// "browser" and "node" conditions. The Cloudflare Worker build resolves under
// "workerd", matches neither, and fails to resolve the package at all. The
// browser build is the correct target for a Worker (web standards, no Node
// built-ins), so each of these is pinned to it explicitly.
const BROWSER_ONLY_EXPORTS = [
  "rpc-websockets",
  "@solana/codecs",
  "@solana/codecs-core",
  "@solana/codecs-data-structures",
  "@solana/codecs-numbers",
  "@solana/codecs-strings",
  "@solana/errors",
  "@solana/options",
];

const solanaAliases = BROWSER_ONLY_EXPORTS.map((name) => ({
  find: new RegExp(`^${name.replace(/[/@-]/g, "\\$&")}$`),
  replacement: fileURLToPath(
    new URL(`./node_modules/${name}/dist/index.browser.mjs`, import.meta.url),
  ),
}));

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    resolve: {
      alias: solanaAliases,
    },
  },
});


