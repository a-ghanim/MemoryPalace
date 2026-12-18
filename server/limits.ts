import type { Request } from "express";
import { sql } from "drizzle-orm";
import { usage } from "@shared/schema";
import { db } from "./db";

/**
 * The public demo runs on free daily allowances for AI, database writes and storage. Each
 * visitor gets a share, and the demo as a whole stops before an allowance does. The example
 * palaces need none of it, so they keep working when the AI share is spent.
 * "Visitor" is an IP address, so people on one campus network share these numbers.
 */
const DAILY = {
  world: { visitor: 8, everyone: 30 },
  parse: { visitor: 10, everyone: 40 },
  guest: { visitor: 30, everyone: 300 },
  login: { visitor: 30, everyone: 1000 },
  write: { visitor: 400, everyone: 5000 },
} as const;

export type Allowance = keyof typeof DAILY;

export class LimitReached extends Error {
  status = 429;
}

const MESSAGES: Record<Allowance, [visitor: string, everyone: string]> = {
  world: [
    "You've made today's share of new worlds. The ones already made stay open.",
    "The demo has made all its new worlds for today. The ones already made stay open.",
  ],
  parse: [
    "You've used today's AI memory tricks, so this palace uses your text as it is.",
    "The demo has used up today's AI memory tricks, so this palace uses your text as it is.",
  ],
  guest: [
    "You've opened many new accounts today. Try again tomorrow.",
    "The demo can't open more accounts today. Try again tomorrow.",
  ],
  login: [
    "Too many sign-in attempts today. Try again tomorrow.",
    "Sign-in is closed for today. Try again tomorrow.",
  ],
  write: [
    "You've saved as much as you can today. Try again tomorrow.",
    "The demo has saved all it can today. Try again tomorrow.",
  ],
};

/**
 * A burst limit on top of the daily ones: no visitor sends more than this many changes a minute,
 * so nobody can spend a day's allowance, theirs or their network's, in one second. Kept in memory:
 * the whole API runs in one Durable Object, and a minute's counts don't need to outlive it.
 */
const PER_MINUTE = 90; // a signed-in visitor with 30 palaces pushes all 30 on load
const recent = new Map<string, number[]>();

export function slowDown(req: Request) {
  const visitor = String(req.headers["cf-connecting-ip"] ?? req.ip);
  const now = Date.now();
  const times = (recent.get(visitor) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= PER_MINUTE) throw new LimitReached("That's a lot of changes at once. Wait a minute and try again.");
  times.push(now);
  recent.set(visitor, times);
  if (recent.size > 5_000) for (const [key, list] of recent) if (list.every((t) => now - t >= 60_000)) recent.delete(key);
}

function countFor(day: string, scope: string): number {
  const row = db.select().from(usage).where(sql`${usage.day} = ${day} and ${usage.scope} = ${scope}`).get();
  return row?.count ?? 0;
}

/** Takes one from the visitor's and the demo's allowance, or throws LimitReached. */
export function spend(req: Request, kind: Allowance) {
  const day = new Date().toISOString().slice(0, 10);
  const visitor = `${kind}:${req.headers["cf-connecting-ip"] ?? req.ip}`;
  const everyone = `${kind}:*`;

  if (countFor(day, visitor) >= DAILY[kind].visitor) throw new LimitReached(MESSAGES[kind][0]);
  if (countFor(day, everyone) >= DAILY[kind].everyone) throw new LimitReached(MESSAGES[kind][1]);

  db.delete(usage).where(sql`${usage.day} < ${day}`).run();
  for (const scope of [visitor, everyone]) {
    db.insert(usage)
      .values({ day, scope, count: 1 })
      .onConflictDoUpdate({ target: [usage.day, usage.scope], set: { count: sql`${usage.count} + 1` } })
      .run();
  }
}
