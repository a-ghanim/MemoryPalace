import type { Express, Request, Response } from "express";
import { and, desc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { places, users, type PlaceRow } from "@shared/schema";
import { currentUser } from "./auth";
import { db } from "./db";

/**
 * Your own place, from your photos, made by World Labs Atlas.
 *
 * Only the owner of this site can make one (OWNER_USERNAME), with their own Atlas key
 * (WLT_API_KEY), so visitors never spend anybody's credits. What the owner makes, everybody can
 * walk. Atlas poses the photos, then builds a Gaussian splat; this keeps where that has got to,
 * and moves it on each time the page asks. Nothing waits on a long request.
 */
const ATLAS = "https://api.atlas.worldlabs.ai/api/v2";
const PER_DAY = 3;
const DAY = 24 * 60 * 60 * 1000;

const key = () => process.env.WLT_API_KEY ?? "";
const owner = () => process.env.OWNER_USERNAME ?? "";

function canMake(req: Request) {
  const user = currentUser(req);
  return Boolean(key() && owner() && user?.username && user.username === owner());
}

class AtlasError extends Error {}

async function atlas(path: string, body?: object, idempotency?: string) {
  const reply = await fetch(`${ATLAS}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "WLT-Api-Key": key(), "content-type": "application/json", ...(idempotency ? { "Idempotency-Key": idempotency } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(55_000),
  });
  const data = await reply.json().catch(() => ({}));
  if (!reply.ok) {
    // The provider's words can mention billing or keys, so they go to the log only.
    console.error("Atlas", path, reply.status, JSON.stringify(data).slice(0, 600));
    const words: Record<number, string> = {
      402: "The World Labs account is out of credits, or at its spending limit.",
      403: "World Labs declined these photos.",
      429: "World Labs is busy. Try again in a few minutes.",
    };
    throw new AtlasError(words[reply.status] ?? "World Labs didn't take this. Try again later.");
  }
  return data as any;
}

/** Why an operation failed, in words for the owner. */
function failure(error: any) {
  const reason = error?.details?.[0]?.reason;
  return reason === "CONTENT_POLICY" ? "World Labs declined these photos." : reason === "THROTTLED" ? "World Labs was too busy. Try again." : "World Labs couldn't build a room from these photos. More overlap between photos helps.";
}

const shown = (place: PlaceRow) => ({ id: place.id, name: place.name, state: place.state, quality: place.quality, error: place.error });

/** Moves a place on if Atlas has finished its step. */
async function advance(place: PlaceRow): Promise<PlaceRow> {
  if (place.state !== "posing" && place.state !== "building") return place;
  const op = await atlas(`/operations/${place.operation}`);
  if (!op.done) return place;
  const set = (change: Partial<PlaceRow>) => db.update(places).set(change).where(eq(places.id, place.id)).returning().get()!;
  if (op.error) return set({ state: "failed", error: failure(op.error) });

  if (place.state === "posing") {
    const posedFrames = (op.response?.frames ?? []).map((frame: any) => ({
      imageAsset: { assetId: frame.imageAsset.assetId },
      camera: frame.camera,
      depth: { depthAsset: { assetId: frame.depth.depthAsset.assetId } },
    }));
    if (posedFrames.length < 2) return set({ state: "failed", error: "World Labs couldn't place enough of these photos. Take more, overlapping." });
    const body: Record<string, unknown> = { posedFrames: posedFrames.slice(0, place.quality === "draft" ? 32 : 512) };
    // The docs' prose says a draft is asked for with refine: false. Their schema doesn't list it.
    if (place.quality === "draft") body.refine = false;
    const next = await atlas("/tasks:posedImages2Splats", body, `${place.id}:splats`);
    return set({ state: "building", operation: next.id });
  }

  const result = op.response ?? {};
  const splats = result.draftSplat ? [result.draftSplat] : Object.values(result.refinedSplats ?? {});
  const splat = (splats as { assetId?: string }[]).find((s) => s?.assetId)?.assetId;
  return splat ? set({ state: "ready", splat, operation: null }) : set({ state: "failed", error: "World Labs finished but sent no room back." });
}

const makeInput = z.object({
  name: z.string().trim().min(1).max(60),
  quality: z.enum(["draft", "full"]),
  portrait: z.boolean(),
  images: z.array(z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(3_000_000)).min(2).max(64),
});

export function registerPlaces(app: Express) {
  // Everyone can walk the owner's places; only the owner sees ones that aren't ready.
  app.get("/api/places", (req, res) => {
    const me = canMake(req);
    const rows = db
      .select({ place: places })
      .from(places)
      .innerJoin(users, eq(users.id, places.userId))
      .where(eq(users.username, owner() || "\u0000"))
      .orderBy(desc(places.createdAt))
      .all()
      .map((row) => row.place)
      .filter((place) => me || place.state === "ready");
    res.json({ canMake: me, places: rows.map(shown) });
  });

  app.post("/api/places", async (req, res) => {
    if (!canMake(req)) return void res.status(403).json({ error: "Only the owner of this site can make places." });
    const input = makeInput.safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: "Send 2 to 64 JPEG photos." });
    const user = currentUser(req)!;
    const today = db.select({ id: places.id }).from(places).where(and(eq(places.userId, user.id), gte(places.createdAt, new Date(Date.now() - DAY)))).all();
    if (today.length >= PER_DAY) return void res.status(429).json({ error: `You've made ${PER_DAY} places today. Try tomorrow.` });

    const id = crypto.randomUUID();
    try {
      const op = await atlas(
        "/tasks:images2PosedRGBD",
        {
          frames: input.data.images.map((base64) => ({ imageAsset: { base64 } })),
          targetResolution: input.data.portrait ? [720, 1280] : [1280, 720],
          canonicalizeToFirstFrame: true,
        },
        `${id}:pose`,
      );
      const place = db.insert(places).values({ id, userId: user.id, name: input.data.name, quality: input.data.quality, state: "posing", operation: op.id }).returning().get();
      res.status(201).json(shown(place));
    } catch (error) {
      res.status(502).json({ error: error instanceof AtlasError ? error.message : "World Labs didn't answer. Try again later." });
    }
  });

  app.get("/api/places/:id", async (req, res) => {
    const place = db.select().from(places).where(eq(places.id, String(req.params.id))).get();
    if (!place || (place.state !== "ready" && !canMake(req))) return void res.status(404).json({ error: "Place not found" });
    try {
      res.json(shown(canMake(req) ? await advance(place) : place));
    } catch (error) {
      res.json({ ...shown(place), note: error instanceof AtlasError ? error.message : "Couldn't reach World Labs just now." });
    }
  });

  // The room itself, fetched fresh from Atlas each time; its links last 15 minutes.
  app.get("/api/places/:id/room.spz", async (req: Request, res: Response) => {
    const place = db.select().from(places).where(eq(places.id, String(req.params.id))).get();
    if (!place?.splat || place.state !== "ready") return void res.status(404).json({ error: "Place not found" });
    try {
      const { readUrl } = await atlas(`/assets/${place.splat}:createReadUrl`, {});
      const file = await fetch(readUrl);
      if (!file.ok || !file.body) throw new AtlasError("missing");
      res.setHeader("content-type", "application/octet-stream");
      res.setHeader("cache-control", "public, max-age=86400, immutable");
      const reader = file.body.getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) res.write(part.value);
      res.end();
    } catch {
      if (!res.headersSent) res.status(502).json({ error: "Couldn't fetch this room from World Labs." });
      else res.end();
    }
  });
}
