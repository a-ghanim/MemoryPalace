import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Express, NextFunction, Request, Response } from "express";
import session from "express-session";
import { and, eq, isNull, lt } from "drizzle-orm";
import { z } from "zod";
import { palaces, users, walks, type User } from "@shared/schema";
import { db } from "./db";
import { spend } from "./limits";
import { DatabaseSessionStore } from "./sessionStore";

const DAY = 24 * 60 * 60 * 1000;
const SESSION_LIFETIME = 30 * DAY;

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
  return timingSafeEqual(Buffer.from(hash, "hex"), await scryptAsync(password, salt, 64));
}

const credentials = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters").max(50, "Username is too long"),
  password: z.string().min(8, "Password must be at least 8 characters").max(100, "Password is too long"),
});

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
      return void res.status(400).json({ error: "That username is taken" });
    }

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
    if (!input.success || !user?.password || !(await passwordMatches(input.data.password, user.password))) {
      return void res.status(401).json({ error: "Wrong username or password" });
    }
    // Palaces saved in this browser before signing in move to the account.
    const guest = currentUser(req);
    if (guest && !guest.username) {
      db.update(palaces).set({ userId: user.id }).where(eq(palaces.userId, guest.id)).run();
      db.update(walks).set({ userId: user.id }).where(eq(walks.userId, guest.id)).run();
    }
    await signIn(req, user.id);
    res.json(publicUser(user));
  });

  app.post("/api/auth/logout", (req, res, next) => {
    req.session.destroy((error) => (error ? next(error) : res.json({ success: true })));
  });
}

export function requireUser(req: Request, res: Response, next: NextFunction) {
  const user = currentUser(req);
  if (!user) return void res.status(401).json({ error: "Sign in first" });
  res.locals.userId = user.id;
  next();
}

/** Guests have no username. Deleting one takes their palaces along. */
export function deleteStaleGuests() {
  db.delete(users)
    .where(and(isNull(users.username), lt(users.createdAt, new Date(Date.now() - SESSION_LIFETIME))))
    .run();
}
