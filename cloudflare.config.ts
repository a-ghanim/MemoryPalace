import { bindings, defineConfig, exports } from "cf/config";

/**
 * All of Memory Palace is one Worker: the built client as static assets, and the API (server/worker.ts), which
 * hands each request to one Durable Object running the Express app next to its own SQLite database.
 */
export default defineConfig({
  accountId: "4dc5a165a1b4a545c3c4dc78b682adbb",
  worker: {
    name: "memory-palace-api",
    entrypoint: "server/worker.ts",
    compatibilityDate: "2026-12-01",
    compatibilityFlags: ["nodejs_compat"],
    // Reachable only through the Pages project that holds the public address (pages/).
    workersDev: false,
    previewUrls: false,
    observability: { enabled: true },
    // A file in client/public (robots.txt, the icons, the sample room) is answered as that file. Any other
    // address gets the app, except /api, which goes to the Worker without looking for a file.
    assets: { notFoundHandling: "single-page-application", runWorkerFirst: ["/api/*"] },
    exports: { Server: exports.durableObject({ storage: "sqlite" }) },
    env: {
      SERVER: bindings.durableObject({ worker: "memory-palace-api", exportName: "Server" }),
      // Requests per visitor per minute, checked before the app is reached.
      FLOOD: bindings.rateLimit({ namespace: "1102", simple: { limit: 300, period: 60 } }),
      // Secrets: `cf workers secrets update <NAME> --worker memory-palace-api`. What each is for: .dev.vars.example.
      SESSION_SECRET: bindings.secret(),
      AI_API_KEY: bindings.secret(),
      OWNER_USERNAME: bindings.secret(),
      WLT_API_KEY: bindings.secret(),
    },
  },
});
