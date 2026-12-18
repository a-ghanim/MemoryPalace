import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Express, NextFunction, Request, Response } from "express";
import session from "express-session";
import { and, count, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { palaces, places, sessions, users, walks, type User } from "@shared/schema";
import { db } from "./db";
import { refund, spend } from "./limits";
import { DatabaseSessionStore } from "./sessionStore";

const DAY = 24 * 60 * 60 * 1000;
const SESSION_LIFETIME = 30 * DAY;
/** How many palaces one account keeps on the server. */
export const MAX_PALACES = 30;

declare module "express-session" {
  interface SessionData {
    userId: string;
  }
}

const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scryptAsync(password, salt, 64)).toString("hex")}`;
}

async function passwordMatches(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = await scryptAsync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const username = z.string().trim().min(3, "Names need at least 3 characters.").max(50, "Names can be up to 50 characters.");
const newPassword = z.string().min(8, "Passwords need at least 8 characters.").max(100, "Passwords can be up to 100 characters.");
const credentials = z.object({ username, password: newPassword });

export function currentUser(req: Request): User | undefined {
  if (!req.session.userId) return undefined;
  return db.select().from(users).where(eq(users.id, req.session.userId)).get();
}

/** Starts a fresh session, so an old cookie can't be reused for the new user. */
function signIn(req: Request, userId: string) {
  return new Promise<void>((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      resolve();
    });
  });
}

const publicUser = (user: User) => ({ id: user.id, username: user.username });

export function setupAuth(app: Express) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");

  app.set("trust proxy", 1);
  app.use(
    session({
      secret,
      store: new DatabaseSessionStore(SESSION_LIFETIME),
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: "lax", secure: "auto", maxAge: SESSION_LIFETIME },
    }),
  );

  app.get("/api/auth/me", (req, res) => {
    const user = currentUser(req);
    res.json(user ? publicUser(user) : null);
  });

  // Saving works without an account: the browser gets a guest of its own.
  app.post("/api/auth/guest", async (req, res) => {
    let user = currentUser(req);
    if (!user) {
      spend(req, "guest");
      user = db.insert(users).values({}).returning().get();
      await signIn(req, user.id);
    }
    res.status(201).json(publicUser(user));
  });

  app.post("/api/auth/register", async (req, res) => {
    const input = credentials.safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: input.error.issues[0].message });
    spend(req, "guest");

    const { username } = input.data;
    const password = await hashPassword(input.data.password);
    if (db.select().from(users).where(eq(users.username, username)).get()) {
      return void res.status(400).json({ error: "That name is taken. Pick another, or sign in if it's yours." });
    }

    // A guest keeps their row, so the palaces and rooms they made come with them.
    const guest = currentUser(req);
    const user =
      guest && !guest.username
        ? db.update(users).set({ username, password }).where(eq(users.id, guest.id)).returning().get()
        : db.insert(users).values({ username, password }).returning().get();
    await signIn(req, user.id);
    res.status(201).json(publicUser(user));
  });

  app.post("/api/auth/login", async (req, res) => {
    const input = credentials.safeParse(req.body);
    spend(req, "login");
    const user = input.success
      ? db.select().from(users).where(eq(users.username, input.data.username)).get()
      : undefined;
    // Hash something even when the name is unknown, so the answer takes as long either way.
    const right = input.success && (await passwordMatches(input.data.password, user?.password ?? "00:00"));
    if (!user?.password || !right) {
      return void res.status(401).json({ error: "That name and password don't match." });
    }
    refund(req, "login"); // Only wrong guesses count against the limit.
    // What this browser made as a guest moves to the account.
    const guest = currentUser(req);
    if (guest && !guest.username && guest.id !== user.id) adoptGuest(guest.id, user.id);
    await signIn(req, user.id);
    res.json(publicUser(user));
  });

  app.post("/api/auth/logout", (req, res, next) => {
    req.session.destroy((error) => (error ? next(error) : res.json({ success: true })));
  });

  app.post("/api/auth/password", async (req, res) => {
    const user = currentUser(req);
    if (!user?.password) return void res.status(401).json({ error: "Sign in first." });
    const input = z.object({ current: z.string().max(100), next: newPassword }).safeParse(req.body);
    if (!input.success) return void res.status(400).json({ error: input.error.issues[0].message });
    spend(req, "login");
    if (!(await passwordMatches(input.data.current, user.password))) {
      return void res.status(403).json({ error: "That isn't your current password." });
    }
    refund(req, "login");
    db.update(users).set({ password: await hashPassword(input.data.next) }).where(eq(users.id, user.id)).run();
    // Every other device is signed out; this one gets a fresh session.
    endSessions(user.id);
    await signIn(req, user.id);
    res.json({ ok: true });
  });

  app.post("/api/auth/delete", async (req, res) => {
    const user = currentUser(req);
    if (!user?.username) return void res.status(401).json({ error: "Sign in first." });
    if (user.username === process.env.OWNER_USERNAME) {
      return void res.status(403).json({ error: "This is the site's own account. Its rooms are shared with everyone, so it can't be deleted here." });
    }
    if (typeof req.body?.username !== "string" || req.body.username.trim() !== user.username) {
      return void res.status(400).json({ error: "Type your name exactly to confirm." });
    }
    eraseUser(user.id);
    req.session.destroy((error) => (error ? res.status(500).json({ error: "Something went wrong." }) : res.json({ ok: true })));
  });
}

function endSessions(userId: string) {
  db.delete(sessions).where(sql`json_extract(${sessions.sess}, '$.userId') = ${userId}`).run();
}

/** Deletes a user and everything of theirs here. Photos sent to World Labs stay in its project. */
function eraseUser(userId: string) {
  db.delete(walks).where(eq(walks.userId, userId)).run();
  db.delete(places).where(eq(places.userId, userId)).run();
  db.delete(palaces).where(eq(palaces.userId, userId)).run();
  endSessions(userId);
  db.delete(users).where(eq(users.id, userId)).run();
}

/** Moves a guest's palaces and rooms to the account they signed in to, then retires the guest. */
function adoptGuest(guestId: string, userId: string) {
  const room = Math.max(0, MAX_PALACES - (db.select({ n: count() }).from(walks).where(eq(walks.userId, userId)).get()?.n ?? 0));
  const moving = db.select({ id: walks.id }).from(walks).where(eq(walks.userId, guestId)).orderBy(desc(walks.updatedAt)).limit(room).all();
  if (moving.length) db.update(walks).set({ userId }).where(inArray(walks.id, moving.map((row) => row.id))).run();
  db.update(places).set({ userId }).where(eq(places.userId, guestId)).run();
  eraseUser(guestId); // Palaces past the account's limit go with it; the browser still has them.
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  const user = currentUser(req);
  if (!user) return void res.status(401).json({ error: "Sign in first" });
  res.locals.userId = user.id;
  next();
}

/** Guests have no username. Deleting one takes their palaces along. */
export function deleteStaleGuests() {
  const stale = db
    .select({ id: users.id })
    .from(users)
    .where(and(isNull(users.username), lt(users.createdAt, new Date(Date.now() - SESSION_LIFETIME))))
    .all();
  for (const { id } of stale) eraseUser(id);
}
