import { beforeEach, describe, expect, it, vi } from "vitest";

// limits.ts reaches the database through ./db, which needs the Durable Object. The burst limit
// never touches it, so the database is stubbed out.
vi.mock("../server/db", () => ({ db: {} }));

const { slowDown, LimitReached } = await import("../server/limits");

const from = (ip: string) => ({ headers: { "cf-connecting-ip": ip }, ip }) as any;

describe("slowDown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T12:00:00Z"));
  });

  it("allows 90 changes a minute and refuses the 91st with a 429", () => {
    const req = from("1.1.1.1");
    for (let i = 0; i < 90; i++) slowDown(req);
    expect(() => slowDown(req)).toThrow(LimitReached);
    try {
      slowDown(req);
    } catch (e: any) {
      expect(e.status).toBe(429);
      expect(e.who).toBe("you");
    }
  });

  it("counts each visitor on their own", () => {
    const a = from("2.2.2.2");
    for (let i = 0; i < 90; i++) slowDown(a);
    expect(() => slowDown(from("3.3.3.3"))).not.toThrow();
  });

  it("lets a visitor back in after a minute", () => {
    const req = from("4.4.4.4");
    for (let i = 0; i < 90; i++) slowDown(req);
    vi.advanceTimersByTime(61_000);
    expect(() => slowDown(req)).not.toThrow();
  });
});
