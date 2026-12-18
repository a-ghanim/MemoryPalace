import express, { type Request, type Response, type NextFunction } from "express";
import { setupAuth } from "./auth";
import { slowDown, spend } from "./limits";
import { registerLoci } from "./loci";
import { registerPlaces } from "./places";
import { registerRoutes } from "./routes";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Bodies are small, except photos for a new place, which that route reads itself once it knows
  // the sender is the site's owner.
  const small = express.json({ limit: "100kb" });
  app.use((req, res, next) => (req.method === "POST" && req.path === "/api/places" ? next() : small(req, res, next)));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      console.log(`${req.method} ${req.path} ${res.statusCode} in ${Date.now() - start}ms`);
    });
    next();
  });

  app.use("/api", (req, _res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      slowDown(req);
      spend(req, "write");
    }
    next();
  });
  setupAuth(app);
  registerLoci(app);
  registerPlaces(app);
  registerRoutes(app);

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) console.error("Unhandled error:", err);
    if (res.headersSent) return next(err);
    res.status(status).json({ error: status < 500 ? err.message : "Something went wrong" });
  });

  return app;
}
