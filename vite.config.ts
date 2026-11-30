// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { copyFile, access } from "node:fs/promises";
import { resolve } from "node:path";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isLovableSandbox =
  process.env["LOVABLE_SANDBOX"] === "1" || Boolean(process.env["DEV_SERVER__PROJECT_PATH"]);

function spaFallback404Plugin() {
  let root = process.cwd();
  let clientOutDir = "dist";
  return {
    name: "careloop:spa-404-fallback",
    apply: "build" as const,
    enforce: "post" as const,
    configResolved(config: {
      root: string;
      environments?: { client?: { build?: { outDir?: string } } };
    }) {
      root = config.root;
      clientOutDir = config.environments?.client?.build?.outDir ?? "dist";
    },
    buildApp: {
      order: "post" as const,
      async handler() {
        const outDir = resolve(root, clientOutDir);
        const indexPath = resolve(outDir, "index.html");
        const fallbackPath = resolve(outDir, "404.html");
        try {
          await access(indexPath);
          await copyFile(indexPath, fallbackPath);
        } catch {
          // Skip if index.html was not emitted.
        }
      },
    },
  };
}

export default defineConfig(
  isLovableSandbox
    ? {
        tanstackStart: {
          // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
          // nitro/vite builds from this
          server: { entry: "server" },
        },
      }
    : {
        nitro: false,
        tanstackStart: {
          server: { entry: "server" },
          spa: {
            enabled: true,
            prerender: {
              outputPath: "/index",
            },
          },
        },
        plugins: [spaFallback404Plugin()],
        vite: {
          server: {
            proxy: {
              "/api": {
                target: process.env["VITE_API_TARGET"] || "http://localhost:8080",
                changeOrigin: true,
              },
              "/actuator": {
                target: process.env["VITE_API_TARGET"] || "http://localhost:8080",
                changeOrigin: true,
              },
            },
          },
          environments: {
            client: {
              build: {
                outDir: "dist",
              },
            },
          },
        },
      },
);
