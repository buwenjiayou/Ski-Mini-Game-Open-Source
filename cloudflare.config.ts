import { bindings, defineConfig, exports } from "cf/config";

const name = process.env.SKI_GAME_WORKER_NAME || "ski-mini-game";

export default defineConfig({
  worker: {
    name,
    entrypoint: "./cloud/worker.js",
    compatibilityDate: "2026-11-26",
    domains: process.env.SKI_GAME_DOMAIN ? [process.env.SKI_GAME_DOMAIN] : [],
    env: {
      ASSETS: bindings.assets(),
      ROOMS: bindings.durableObject({ worker: name, exportName: "SkiRoom" }),
    },
    exports: { SkiRoom: exports.durableObject({ storage: "sqlite" }) },
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, headSamplingRate: 0.01 },
      traces: { enabled: true, headSamplingRate: 0.01 },
    },
  },
});
