import type { Express, Request, Response } from "express";
import { and, count, desc, eq } from "drizzle-orm";
import { palaces, palaceSchema } from "@shared/schema";
import { requireUser } from "./auth";
import { db } from "./db";

const MAX_PALACES = 30;

export function registerRoutes(app: Express) {
  app.use("/api/palaces", requireUser);

  const mine = (req: Request, res: Response) =>
    and(eq(palaces.id, String(req.params.id)), eq(palaces.userId, res.locals.userId));

  app.get("/api/palaces", (_req, res) => {
    res.json(
      db
        .select({ id: palaces.id, name: palaces.name, template: palaces.template, updatedAt: palaces.updatedAt })
        .from(palaces)
        .where(eq(palaces.userId, res.locals.userId))
        .orderBy(desc(palaces.updatedAt))
        .all(),
    );
  });

  app.get("/api/palaces/:id", (req, res) => {
    const palace = db.select().from(palaces).where(mine(req, res)).get();
    if (!palace) return void res.status(404).json({ error: "Palace not found" });
    res.json(palace);
  });

  app.post("/api/palaces", (req, res) => {
    const input = palaceSchema.safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: "This palace can't be saved" });
    const saved = db.select({ n: count() }).from(palaces).where(eq(palaces.userId, res.locals.userId)).get();
    if ((saved?.n ?? 0) >= MAX_PALACES) {
      return void res.status(400).json({ error: `You can keep ${MAX_PALACES} palaces. Delete one to save another.` });
    }
    res.status(201).json(db.insert(palaces).values({ ...input.data, userId: res.locals.userId }).returning().get());
  });

  app.put("/api/palaces/:id", (req, res) => {
    const input = palaceSchema.safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: "This palace can't be saved" });
    const palace = db
      .update(palaces)
      .set({ ...input.data, updatedAt: new Date() })
      .where(mine(req, res))
      .returning()
      .get();
    if (!palace) return void res.status(404).json({ error: "Palace not found" });
    res.json(palace);
  });

  app.delete("/api/palaces/:id", (req, res) => {
    const gone = db.delete(palaces).where(mine(req, res)).returning({ id: palaces.id }).get();
    if (!gone) return void res.status(404).json({ error: "Palace not found" });
    res.json({ success: true });
  });
}
