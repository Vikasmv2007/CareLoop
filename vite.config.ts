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
import type { Plugin, ProxyOptions } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const isLovableSandbox =
  process.env["LOVABLE_SANDBOX"] === "1" || Boolean(process.env["DEV_SERVER__PROJECT_PATH"]);

async function canReachSpringBoot(targetUrl: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 400);
  try {
    const base = targetUrl.replace(/\/+$/, "");
    const res = await fetch(`${base}/actuator/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      return false;
    }
    const body = (await res.json()) as { status?: unknown };
    return typeof body?.status === "string" && body.status !== "OFFLINE";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function offlineBackendProxyGuardPlugin(target: string): Plugin {
  return {
    name: "careloop:offline-backend-proxy-guard",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        if (!url.startsWith("/actuator") && !url.startsWith("/api")) {
          next();
          return;
        }
        void canReachSpringBoot(target).then((reachable) => {
          if (reachable) {
            next();
            return;
          }
          if (!res.headersSent && !res.writableEnded) {
            res.statusCode = 503;
            res.setHeader("Content-Type", "application/json");
            res.end(
              JSON.stringify({
                status: "OFFLINE",
                detail: "Spring Boot backend is not running; CareLoop is in offline demo mode.",
              }),
            );
          }
        });
      });
    },
  };
}

function webResearchDevPlugin(): Plugin {
  return {
    name: "careloop:web-research-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url ?? "").split("?")[0];
        if (reqUrl !== "/careloop-research" || req.method !== "POST") {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          void (async () => {
            try {
              const mod = (await server.ssrLoadModule(
                "/src/lib/careloop/web-research-handler.ts",
              )) as { handleWebResearchRequest: (request: Request) => Promise<Response> };
              const body = Buffer.concat(chunks).toString("utf-8");
              const webReq = new Request("http://localhost:3000/careloop-research", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body,
              });
              const webRes = await mod.handleWebResearchRequest(webReq);
              res.statusCode = webRes.status;
              webRes.headers.forEach((value, key) => res.setHeader(key, value));
              res.end(await webRes.text());
            } catch (err) {
              if (!res.headersSent && !res.writableEnded) {
                res.statusCode = 500;
                res.setHeader("Content-Type", "application/json");
                res.end(
                  JSON.stringify({
                    ok: false,
                    code: "server",
                    error: err instanceof Error ? err.message : "Research handler failed.",
                  }),
                );
              }
            }
          })();
        });
      });
    },
  };
}

function ttsDevPlugin(): Plugin {
  return {
    name: "careloop:tts-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url ?? "").split("?")[0];
        if (reqUrl !== "/careloop-tts" || req.method !== "POST") {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          void (async () => {
            try {
              const mod = (await server.ssrLoadModule("/src/lib/careloop/tts-handler.ts")) as {
                handleTtsRequest: (request: Request) => Promise<Response>;
              };
              const body = Buffer.concat(chunks).toString("utf-8");
              const webReq = new Request("http://localhost:3000/careloop-tts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body,
              });
              const webRes = await mod.handleTtsRequest(webReq);
              res.statusCode = webRes.status;
              webRes.headers.forEach((value, key) => res.setHeader(key, value));
              res.end(await webRes.text());
            } catch (err) {
              if (!res.headersSent && !res.writableEnded) {
                res.statusCode = 500;
                res.setHeader("Content-Type", "application/json");
                res.end(
                  JSON.stringify({
                    ok: false,
                    error: err instanceof Error ? err.message : "TTS handler failed.",
                  }),
                );
              }
            }
          })();
        });
      });
    },
  };
}

function visionOcrDevPlugin(): Plugin {
  return {
    name: "careloop:vision-ocr-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url ?? "").split("?")[0];
        if (reqUrl !== "/careloop-vision-ocr" || req.method !== "POST") {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          void (async () => {
            try {
              const mod = (await server.ssrLoadModule(
                "/src/lib/careloop/vision-ocr-handler.ts",
              )) as { handleVisionOcrRequest: (request: Request) => Promise<Response> };
              const body = Buffer.concat(chunks).toString("utf-8");
              const webReq = new Request("http://localhost:3000/careloop-vision-ocr", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body,
              });
              const webRes = await mod.handleVisionOcrRequest(webReq);
              res.statusCode = webRes.status;
              webRes.headers.forEach((value, key) => res.setHeader(key, value));
              res.end(await webRes.text());
            } catch (err) {
              if (!res.headersSent && !res.writableEnded) {
                res.statusCode = 500;
                res.setHeader("Content-Type", "application/json");
                res.end(
                  JSON.stringify({
                    ok: false,
                    error: err instanceof Error ? err.message : "Vision OCR handler failed.",
                  }),
                );
              }
            }
          })();
        });
      });
    },
  };
}

function nearbyHospitalsDevPlugin(): Plugin {
  return {
    name: "careloop:nearby-hospitals-dev",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url ?? "";
        const reqPath = rawUrl.split("?")[0];
        if (reqPath !== "/careloop-nearby-hospitals" || req.method !== "GET") {
          next();
          return;
        }
        void (async () => {
          try {
            const mod = (await server.ssrLoadModule(
              "/src/lib/careloop/nearby-hospitals-handler.ts",
            )) as { handleNearbyHospitalsRequest: (request: Request) => Promise<Response> };
            const webReq = new Request(`http://localhost:3000${rawUrl}`, { method: "GET" });
            const webRes = await mod.handleNearbyHospitalsRequest(webReq);
            res.statusCode = webRes.status;
            webRes.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(await webRes.text());
          } catch (err) {
            if (!res.headersSent && !res.writableEnded) {
              res.statusCode = 500;
              res.setHeader("Content-Type", "application/json");
              res.end(
                JSON.stringify({
                  ok: false,
                  error: err instanceof Error ? err.message : "Nearby hospitals handler failed.",
                }),
              );
            }
          }
        })();
      });
    },
  };
}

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

function createBackendProxy(target: string): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    proxyTimeout: 2500,
    configure: (proxy) => {
      proxy.on("error", (_err, _req, res) => {
        if ("writeHead" in res && typeof res.writeHead === "function" && !res.headersSent) {
          res.writeHead(503, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "OFFLINE" }));
        } else if ("end" in res && !res.writableEnded) {
          res.end();
        }
      });
    },
  };
}

const apiTarget = process.env["VITE_API_TARGET"] || "http://localhost:8080";

export default defineConfig(
  isLovableSandbox
    ? {
        tanstackStart: {
          // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
          // nitro/vite builds from this
          server: { entry: "server" },
        },
        plugins: [
          webResearchDevPlugin(),
          ttsDevPlugin(),
          visionOcrDevPlugin(),
          nearbyHospitalsDevPlugin(),
          offlineBackendProxyGuardPlugin(apiTarget),
        ],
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
        plugins: [
          webResearchDevPlugin(),
          ttsDevPlugin(),
          visionOcrDevPlugin(),
          nearbyHospitalsDevPlugin(),
          offlineBackendProxyGuardPlugin(apiTarget),
          spaFallback404Plugin(),
        ],
        vite: {
          server: {
            host: "0.0.0.0",
            port: 3000,
            allowedHosts: true,
            proxy: {
              "/api": createBackendProxy(apiTarget),
              "/actuator": createBackendProxy(apiTarget),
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
