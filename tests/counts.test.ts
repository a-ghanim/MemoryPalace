import { createRequire } from "node:module";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";

// The daily alarm on a real SQLite: Node's own, shaped like the storage a Durable Object hands to Drizzle.
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite");
const sqlite = new DatabaseSync(":memory:");
sqlite.exec("CREATE TABLE usage (day text NOT NULL, scope text NOT NULL, count integer DEFAULT 0 NOT NULL, PRIMARY KEY (day, scope))");
const storage = {
  sql: {
    exec(query: string, ...params: unknown[]) {
      const rows = sqlite.prepare(query).all(...params);
      return { toArray: () => rows };
    },
  },
};

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(public ctx: unknown, public env: unknown) {}
  },
}));
vi.mock("cloudflare:node", () => ({ handleAsNodeRequest: () => {} }));
vi.mock("node:http", () => ({ createServer: () => ({ listen: () => {} }) }));
vi.mock("../server/app", () => ({ createApp: () => ({}) }));
vi.mock("../server/auth", () => ({ deleteStaleGuests: () => {} }));
vi.mock("../server/db", () => ({ openDatabase: async () => {}, db: drizzle(storage as any) }));

const { Server } = await import("../server/worker");

describe("the daily alarm", () => {
  afterEach(() => vi.useRealTimers());

  it("deletes the counts of earlier days and keeps today's, with nobody visiting", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-26T00:00:05Z"));
    const add = sqlite.prepare("INSERT INTO usage (day, scope, count) VALUES (?, ?, 1)");
    add.run("2026-12-24", "write:1.1.1.1");
    add.run("2026-12-25", "write:*");
    add.run("2026-12-26", "write:1.1.1.1");

    const setAlarm = vi.fn();
    const ctx = { storage: { getAlarm: async () => 1, setAlarm }, blockConcurrencyWhile: (run: () => Promise<void>) => run() };
    await new Server(ctx as any, {} as any).alarm();

    expect(sqlite.prepare("SELECT day FROM usage").all()).toEqual([{ day: "2026-12-26" }]);
    expect(setAlarm).toHaveBeenCalledWith(Date.now() + 24 * 60 * 60 * 1000);
  });
});
