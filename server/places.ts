import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { z } from "zod";
import { places, users, type PlaceRow } from "@shared/schema";
import { aiConfigured, checkPhoto } from "./ai";
import { currentUser } from "./auth";
import { db } from "./db";
import { LimitReached, peek, refund, spend } from "./limits";

/**
 * Your own place, from your photos, made by World Labs Atlas with the site owner's key (WLT_API_KEY).
 *
 * The owner (OWNER_USERNAME) can make three a day from up to 64 photos, and everybody can walk
 * them. A visitor can make one draft room a day from one photo, three a day across the site, and
 * only they can walk it. Claude looks at a visitor's photo first and turns down anything sexual,
 * violent or hateful, portraits, and things that are not places, so World Labs never gets them.
 * Atlas poses the photos, then builds a Gaussian splat; this keeps where that has got to,
 * and moves it on each time the page asks. Nothing waits on a long request.
 *
 * One photo is enough. Atlas places it, imagines eleven views as if you walked in and turned
 * round, and builds the room from all twelve. What the photo shows comes out sharp; what is
 * behind you is invented, and softer.
 */
// ATLAS_URL is only for tests against a stand-in; the live site talks to World Labs.
const atlasUrl = () => process.env.ATLAS_URL ?? "https://api.atlas.worldlabs.ai/api/v2";
const PER_DAY = 3;
// Characters of base64, so about 150 KB and 300 KB of picture.
const POSTER_MAX = 200_000;
const POSTER_FALLBACK_MAX = 400_000;

/** The picture kept with a place: the small one sent for it, or else the first photo if that is small already. */
function posterFrom(input: { images: string[]; poster?: string }) {
  const first = input.poster ?? (input.images[0].length <= POSTER_FALLBACK_MAX ? input.images[0] : null);
  return first ? first.slice("data:image/jpeg;base64,".length) : null;
}
const DAY = 24 * 60 * 60 * 1000;

const key = () => process.env.WLT_API_KEY ?? "";
const owner = () => process.env.OWNER_USERNAME ?? "";

type Role = "owner" | "visitor" | null;

/** Who may make a room here. Visitors only while Claude is there to check their photo. */
function roleOf(req: Request): Role {
  if (!key()) return null;
  if (owner() && currentUser(req)?.username === owner()) return "owner";
  return aiConfigured() ? "visitor" : null;
}

/** The owner's account, whose places everybody can walk. */
const ownerId = () => (owner() ? db.select({ id: users.id }).from(users).where(eq(users.username, owner())).get()?.id ?? null : null);

/** Ready places of the owner's are for everybody; any other place only for whoever made it. */
function canSee(req: Request, place: PlaceRow) {
  return place.userId === currentUser(req)?.id || (place.state === "ready" && place.userId === ownerId());
}

class AtlasError extends Error {}

async function atlas(path: string, body?: object, idempotency?: string) {
  const reply = await fetch(`${atlasUrl()}${path}`, {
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

/**
 * Where to stand on arrival: where the first photo was taken, a step forward and at eye height,
 * facing the way it faced. Atlas's world is Y-up and levelled to gravity, with the floor near 0.
 */
function doorOf(posed: string | null) {
  if (!posed) return null;
  const { position: [x, y, z], quaternion: [qx, qy, qz, qw] } = (JSON.parse(posed) as Posed).camera.extrinsics;
  // The camera looks along -Z; turn that by its rotation and keep it level.
  let fx = -(2 * (qx * qz + qw * qy));
  let fz = -(1 - 2 * (qx * qx + qy * qy));
  const length = Math.hypot(fx, fz) || 1;
  fx /= length;
  fz /= length;
  const eye = Math.min(Math.max(y - 0.3, 1.2), 1.8);
  const from = [x + fx * 1.2, eye, z + fz * 1.2];
  return { from, to: [from[0] + fx, eye, from[2] + fz] };
}

const shown = (place: PlaceRow) => ({
  id: place.id,
  name: place.name,
  state: place.state,
  quality: place.quality,
  error: place.error,
  door: doorOf(place.posed),
  // Only where there is one; rooms made before posters keep the plain cover.
  ...(place.poster ? { poster: `/api/places/${place.id}/poster` } : {}),
});

type Posed = { imageAsset: { assetId: string }; camera: any; depth: { depthAsset: { assetId: string } } };

const posedOf = (frame: any): Posed => ({
  imageAsset: { assetId: frame.imageAsset.assetId },
  camera: frame.camera,
  depth: { depthAsset: { assetId: frame.depth.depthAsset.assetId } },
});

/** Turns a camera's rotation by a yaw about the up axis (quaternions as x, y, z, w). */
function yawed(q: number[], degrees: number) {
  const t = (degrees * Math.PI) / 360;
  const [ax, ay, az, aw] = [0, Math.sin(t), 0, Math.cos(t)];
  const [bx, by, bz, bw] = q;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

/**
 * Eleven cameras for one photo: stepping in, looking left and right, sideways, and at the far end
 * turning round. Distances are scaled to how deep the photo is. Tried by hand on 18 Dec 2026.
 */
function viewsAround(frame: any) {
  const { position, quaternion } = frame.camera.extrinsics;
  const centre = frame.centroidWorld ?? [position[0], position[1], position[2] - 10];
  const depth = Math.max(2, Math.hypot(centre[0] - position[0], centre[2] - position[2]));
  const s = depth / 10;
  const spots: [number, number, number][] = [
    [0, -1.5, 25], [0, -1.5, -25], [-1, -3, -15], [1, -3, 15], [0.6, -4, 45], [0.6, -4, -45],
    [-1.5, -1, 0], [1.5, -1, 0], [0.6, -5, 90], [0.6, -5, -90], [0.6, -5, 180],
  ];
  return spots.map(([x, z, turn]) => ({
    extrinsics: { position: [position[0] + x * s, position[1] - 0.3 * s, position[2] + z * s], quaternion: yawed(quaternion, turn), coordinateSystem: "rub" },
    intrinsics: frame.camera.intrinsics,
  }));
}

async function buildRoom(place: PlaceRow, posedFrames: Posed[]) {
  const body: Record<string, unknown> = { posedFrames: posedFrames.slice(0, place.quality === "draft" ? 32 : 512) };
  // A draft is asked for with refine: false (checked against the API on 17 Dec 2026).
  if (place.quality === "draft") body.refine = false;
  return atlas("/tasks:posedImages2Splats", body, `${place.id}:splats`);
}

/** Moves a place on if Atlas has finished its step. */
async function advance(place: PlaceRow): Promise<PlaceRow> {
  if (place.state !== "posing" && place.state !== "imagining" && place.state !== "building") return place;
  const op = await atlas(`/operations/${place.operation}`);
  if (!op.done) return place;
  const set = (change: Partial<PlaceRow>) => db.update(places).set(change).where(eq(places.id, place.id)).returning().get()!;
  if (op.error) return set({ state: "failed", error: failure(op.error) });

  if (place.state === "posing") {
    const frames: any[] = op.response?.frames ?? [];
    if (frames.length === 0) return set({ state: "failed", error: "World Labs couldn't place this photo." });
    if (frames.length === 1) {
      // One photo: imagine the views around it first, then build from all of them.
      const next = await atlas("/tasks:atlasGenerate", { contextFrames: [posedOf(frames[0])], targetCameras: viewsAround(frames[0]), returnDepth: true }, `${place.id}:views`);
      return set({ state: "imagining", operation: next.id, posed: JSON.stringify(posedOf(frames[0])) });
    }
    const next = await buildRoom(place, frames.map(posedOf));
    return set({ state: "building", operation: next.id, posed: JSON.stringify(posedOf(frames[0])) });
  }

  if (place.state === "imagining") {
    const views: any[] = (op.response?.frames ?? []).filter((frame: any) => frame?.depth?.depthAsset?.assetId);
    if (!place.posed || views.length < 4) return set({ state: "failed", error: "World Labs couldn't imagine enough of the room around this photo." });
    const next = await buildRoom(place, [JSON.parse(place.posed) as Posed, ...views.map(posedOf)]);
    return set({ state: "building", operation: next.id });
  }

  const result = op.response ?? {};
  const splats = result.draftSplat ? [result.draftSplat] : Object.values(result.refinedSplats ?? {});
  const splat = (splats as { assetId?: string }[]).find((s) => s?.assetId)?.assetId;
  return splat ? set({ state: "ready", splat, operation: null }) : set({ state: "failed", error: "World Labs finished but sent no room back." });
}

export const makeInput = z.object({
  name: z.string().trim().min(1).max(60),
  quality: z.enum(["draft", "full"]),
  portrait: z.boolean(),
  // Counted before any is looked at: zod 3 goes on past max() and keeps a fault for every item, enough from
  // one request to run the server out of memory (GHSA-mrhx-c7xc-m3w5, fixed only in zod 4).
  images: z.array(z.unknown()).max(64).pipe(z.array(z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(3_000_000)).min(1)),
  // A small copy of the first photo, about 640 px on the long side, to show while the room opens.
  poster: z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(POSTER_MAX).optional(),
});

export function registerPlaces(app: Express) {
  // The owner's ready places, and your own in any state.
  app.get("/api/places", (req, res) => {
    const role = roleOf(req);
    const me = currentUser(req)?.id;
    const theOwner = ownerId();
    const ids = [theOwner, me].filter((id): id is string => Boolean(id));
    const rows = ids.length
      ? db.select().from(places).where(inArray(places.userId, ids)).orderBy(desc(places.createdAt)).all().filter((place) => canSee(req, place))
      : [];
    let limit: string | null = null;
    let limitWho: "you" | "everyone" | null = null;
    if (role === "visitor") {
      try {
        peek(req, "room");
        peek(req, "check");
      } catch (error) {
        limit = (error as Error).message;
        limitWho = error instanceof LimitReached ? error.who : "everyone";
      }
    }
    res.json({
      canMake: role !== null && !limit,
      role,
      limit,
      limitWho,
      places: rows.map((place) => ({ ...shown(place), mine: place.userId === me, shared: place.userId === theOwner })),
    });
  });

  // Who may send photos is settled before the photos are read; a visitor's body is kept small.
  const gate = (req: Request, res: Response, next: NextFunction) => {
    const role = roleOf(req);
    if (!role) return void res.status(403).json({ error: "Making rooms isn't open on this site right now." });
    if (!currentUser(req)) return void res.status(401).json({ error: "Reload the page, then try again." });
    if (role === "visitor") {
      try {
        peek(req, "room");
        peek(req, "check");
      } catch (error) {
        return void res.status(429).json({ error: (error as Error).message });
      }
    }
    res.locals.role = role;
    next();
  };
  const ownersPhotos = express.json({ limit: "40mb" });
  const onePhoto = express.json({ limit: "4mb" });
  const body = (req: Request, res: Response, next: NextFunction) => (res.locals.role === "owner" ? ownersPhotos : onePhoto)(req, res, next);

  app.post("/api/places", gate, body, async (req, res) => {
    const role = res.locals.role as "owner" | "visitor";
    const input = makeInput.safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: "Send 1 to 64 JPEG photos." });
    const user = currentUser(req)!;

    if (role === "visitor") {
      if (input.data.images.length !== 1 || input.data.quality !== "draft") return void res.status(400).json({ error: "Send one photo for a draft room." });
      try {
        spend(req, "check");
        const verdict = await checkPhoto(input.data.images[0]);
        if (!verdict.ok) return void res.status(422).json({ error: verdict.why });
        spend(req, "room");
      } catch (error) {
        if (error instanceof LimitReached) return void res.status(429).json({ error: error.message });
        return void res.status(503).json({ error: "Couldn't check this photo just now. Try again later." });
      }
    } else {
      const today = db.select({ id: places.id }).from(places).where(and(eq(places.userId, user.id), gte(places.createdAt, new Date(Date.now() - DAY)))).all();
      if (today.length >= PER_DAY) return void res.status(429).json({ error: `You've made ${PER_DAY} places today. Try tomorrow.` });
    }

    const id = crypto.randomUUID();
    try {
      const op = await atlas(
        "/tasks:images2PosedRGBD",
        {
          frames: input.data.images.map((base64) => ({ imageAsset: { base64 } })),
          // Left levelled to gravity with the floor near 0, as in the run tried by hand on 18 Dec 2026.
          targetResolution: input.data.portrait ? [720, 1280] : [1280, 720],
        },
        `${id}:pose`,
      );
      const place = db.insert(places).values({ id, userId: user.id, name: input.data.name, quality: input.data.quality, state: "posing", operation: op.id, poster: posterFrom(input.data) }).returning().get();
      res.status(201).json({ ...shown(place), mine: true, shared: role === "owner" });
    } catch (error) {
      if (role === "visitor") refund(req, "room"); // World Labs never started it
      res.status(502).json({ error: error instanceof AtlasError ? error.message : "World Labs didn't answer. Try again later." });
    }
  });

  app.get("/api/places/:id", async (req, res) => {
    const place = db.select().from(places).where(eq(places.id, String(req.params.id))).get();
    if (!place || !canSee(req, place)) return void res.status(404).json({ error: "Place not found" });
    // Only whoever made it moves it on, so a visitor's room advances on their own page's asks.
    const mine = place.userId === currentUser(req)?.id;
    try {
      res.json(shown(mine ? await advance(place) : place));
    } catch (error) {
      res.json({ ...shown(place), note: error instanceof AtlasError ? error.message : "Couldn't reach World Labs just now." });
    }
  });

  // The small picture the room was made from, for whoever may see the room.
  app.get("/api/places/:id/poster", (req: Request, res: Response) => {
    const place = db.select().from(places).where(eq(places.id, String(req.params.id))).get();
    if (!place?.poster || !canSee(req, place)) return void res.status(404).json({ error: "Place not found" });
    // Public only once it is the owner's ready room, as with the room itself.
    const shared = place.state === "ready" && place.userId === ownerId();
    res.setHeader("content-type", "image/jpeg");
    res.setHeader("cache-control", `${shared ? "public" : "private"}, max-age=86400, immutable`);
    res.send(Buffer.from(place.poster, "base64"));
  });

  // The room itself, fetched fresh from Atlas each time; its links last 15 minutes.
  app.get("/api/places/:id/room.spz", async (req: Request, res: Response) => {
    const place = db.select().from(places).where(eq(places.id, String(req.params.id))).get();
    if (!place?.splat || place.state !== "ready" || !canSee(req, place)) return void res.status(404).json({ error: "Place not found" });
    const shared = place.userId === ownerId();
    try {
      const { readUrl } = await atlas(`/assets/${place.splat}:createReadUrl`, {});
      const file = await fetch(readUrl);
      if (!file.ok || !file.body) throw new AtlasError("missing");
      res.setHeader("content-type", "application/octet-stream");
      res.setHeader("cache-control", `${shared ? "public" : "private"}, max-age=86400, immutable`);
      const reader = file.body.getReader();
      for (let part = await reader.read(); !part.done; part = await reader.read()) res.write(part.value);
      res.end();
    } catch {
      if (!res.headersSent) res.status(502).json({ error: "Couldn't fetch this room from World Labs." });
      else res.end();
    }
  });
}
