import type { Express, Request, Response } from "express";
import { and, count, desc, eq } from "drizzle-orm";
import { palaces, palaceSchema, worlds } from "@shared/schema";
import { requireUser } from "./auth";
import { db } from "./db";
import { LimitReached, spend } from "./limits";
import { writeMemoryTricks } from "./memoryTricks";
import { writeWorld } from "./worlds";

const MAX_CONTENT = 8_000;
const MAX_PALACES = 30;
/** Longer than this is somebody's own notes, which are never kept. */
const MAX_TOPIC = 80;

export function registerRoutes(app: Express) {
  // The client can split text into memories on its own, so every failure here still ends
  // in a palace. `error` is shown to the visitor as the reason there are no memory tricks.
  app.post("/api/parse-content", async (req, res) => {
    const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
    if (!content) return void res.status(400).json({ error: "Add some text first." });
    if (content.length > MAX_CONTENT) {
      return void res.status(413).json({
        error: `AI memory tricks work on up to ${MAX_CONTENT.toLocaleString("en-US")} characters, so this palace uses your text as it is.`,
      });
    }
    spend(req, "parse");
    try {
      res.json(await writeMemoryTricks(content));
    } catch (error) {
      if (error instanceof LimitReached) throw error;
      console.error("Memory tricks failed:", error);
      res.status(502).json({ error: "The AI didn't answer, so this palace uses your text as it is." });
    }
  });

  // Worlds saved in an older form are written again rather than shown broken.
  const WORLD_FORMAT = 6;

  app.post("/api/worlds", async (req, res) => {
    const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
    if (!topic) return void res.status(400).json({ error: "Type a topic first." });
    if (topic.length > MAX_CONTENT) {
      return void res.status(413).json({ error: `Use up to ${MAX_CONTENT.toLocaleString("en-US")} characters.` });
    }
    const name = topic.length <= MAX_TOPIC ? topic.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() : "";
    const key = name && `${WORLD_FORMAT}:${name}`;
    const known = key && db.select().from(worlds).where(eq(worlds.topic, key)).get();
    if (known) return void res.json(known.world);

    spend(req, "world");
    try {
      const { world, receipt } = await writeWorld(topic);
      res.setHeader("x-receipt", JSON.stringify(receipt));
      if (key) db.insert(worlds).values({ topic: key, world }).onConflictDoNothing().run();
      res.json(world);
    } catch (error) {
      console.error("World failed:", error);
      res.status(502).json({ error: "The AI didn't finish this world. Try again, or word the topic differently." });
    }
  });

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
