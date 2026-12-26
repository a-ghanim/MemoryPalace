import type { Request } from "express";
import { sql } from "drizzle-orm";
import { usage } from "@shared/schema";
import { addressKey } from "./address";
import { db } from "./db";

/**
 * Daily allowances. Each visitor gets a share, and the site as a whole has a cap for each kind.
 * The example palaces need none of it, so they keep working when the AI share is spent.
 * "Visitor" is an IP address (on IPv6, its /64 block), so people on one campus network share these numbers.
 *
 * Rooms cost the owner real money at World Labs ($0.50 a draft, plus a step with no published
 * price), so visitors get one a day and the site three. Each photo is checked by Claude first
 * (about a cent), and those checks have their own allowance.
 */
const DAILY = {
  parse: { visitor: 10, everyone: 40 },
  guest: { visitor: 30, everyone: 300 },
  login: { visitor: 30, everyone: 1000 },
  write: { visitor: 400, everyone: 5000 },
  room: { visitor: 1, everyone: 3 },
  check: { visitor: 5, everyone: 30 },
} as const;

export type Allowance = keyof typeof DAILY;

export class LimitReached extends Error {
  status = 429;
  /** Whose allowance ran out: this visitor's own, or the whole site's for today. */
  constructor(message: string, readonly who: "you" | "everyone" = "you") {
    super(message);
  }
}

const MESSAGES: Record<Allowance, [visitor: string, everyone: string]> = {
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
  room: [
    "You've made today's room. You can make another tomorrow.",
    "Today's rooms are all made. Try again tomorrow.",
  ],
  check: [
    "You've had several photos checked today. Try again tomorrow.",
    "Photo checks are closed for today. Try again tomorrow.",
  ],
};

/**
 * A burst limit on top of the daily ones: no visitor sends more than this many changes a minute,
 * so nobody can spend a day's allowance, theirs or their network's, in one second. Kept in memory:
 * the whole API runs in one Durable Object, and a minute's counts don't need to outlive it.
 */
const PER_MINUTE = 90; // a signed-in visitor with 30 palaces pushes all 30 on load
const recent = new Map<string, number[]>();

const visitorOf = (req: Request) => addressKey(String(req.headers["cf-connecting-ip"] ?? req.ip));

export function slowDown(req: Request) {
  const visitor = visitorOf(req);
  const now = Date.now();
  const times = (recent.get(visitor) ?? []).filter((t) => now - t < 60_000);
  if (times.length >= PER_MINUTE) throw new LimitReached("That's a lot of changes at once. Wait a minute and try again.");
  times.push(now);
  recent.set(visitor, times);
  if (recent.size > 5_000) forgetOldBursts(now);
}

/** Drops the visitors who have changed nothing in the last minute. */
function forgetOldBursts(now: number) {
  for (const [key, list] of recent) if (list.every((t) => now - t >= 60_000)) recent.delete(key);
}

const today = () => new Date().toISOString().slice(0, 10);

const deleteCountsBefore = (day: string) => db.delete(usage).where(sql`${usage.day} < ${day}`).run();

/**
 * Deletes what was counted on earlier days. The daily alarm (server/worker.ts) calls this, so the counts go
 * within two days even if nobody comes back. The Privacy sheet says so: change them together.
 */
export function forgetOldCounts() {
  deleteCountsBefore(today());
  forgetOldBursts(Date.now());
}

function countFor(day: string, scope: string): number {
  const row = db.select().from(usage).where(sql`${usage.day} = ${day} and ${usage.scope} = ${scope}`).get();
  return row?.count ?? 0;
}

function scopes(req: Request, kind: Allowance) {
  const day = today();
  return { day, visitor: `${kind}:${visitorOf(req)}`, everyone: `${kind}:*` };
}

/** Throws LimitReached if the visitor or the site has none of this allowance left; takes nothing. */
export function peek(req: Request, kind: Allowance) {
  const { day, visitor, everyone } = scopes(req, kind);
  if (countFor(day, visitor) >= DAILY[kind].visitor) throw new LimitReached(MESSAGES[kind][0]);
  if (countFor(day, everyone) >= DAILY[kind].everyone) throw new LimitReached(MESSAGES[kind][1], "everyone");
}

/** Gives back one taken today, when what it paid for never happened. */
export function refund(req: Request, kind: Allowance) {
  const { day, visitor, everyone } = scopes(req, kind);
  for (const scope of [visitor, everyone]) {
    db.update(usage)
      .set({ count: sql`max(${usage.count} - 1, 0)` })
      .where(sql`${usage.day} = ${day} and ${usage.scope} = ${scope}`)
      .run();
  }
}

/** Takes one from the visitor's and the demo's allowance, or throws LimitReached. */
export function spend(req: Request, kind: Allowance) {
  const { day, visitor, everyone } = scopes(req, kind);
  peek(req, kind);

  deleteCountsBefore(day);
  for (const scope of [visitor, everyone]) {
    db.insert(usage)
      .values({ day, scope, count: 1 })
      .onConflictDoUpdate({ target: [usage.day, usage.scope], set: { count: sql`${usage.count} + 1` } })
      .run();
  }
}
