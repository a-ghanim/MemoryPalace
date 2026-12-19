import { describe, expect, it } from "vitest";
import { check } from "../client/src/loci/model";
import { restand, standFor, starter, STARTERS } from "../client/src/loci/starters";

// The sunny flat's spots are the ones the first example pins to: the cranial nerves use all twelve.
const FLAT_SPOTS = new Set(STARTERS[0].rows.map(([spot]) => spot));

describe("the sunny flat", () => {
  it("has twelve spots", () => {
    expect(FLAT_SPOTS.size).toBe(12);
  });
});

describe.each(STARTERS.map((s) => [s.name, s] as const))("example: %s", (_name, s) => {
  it("has a name and a line about it", () => {
    expect(s.name.trim()).not.toBe("");
    expect(s.about.trim()).not.toBe("");
  });

  it("has twelve rows or fewer", () => {
    expect(s.rows.length).toBeGreaterThan(0);
    expect(s.rows.length).toBeLessThanOrEqual(12);
  });

  it("uses only spots the flat has", () => {
    for (const [spot] of s.rows) expect(FLAT_SPOTS.has(spot), spot).toBe(true);
  });

  it("uses no spot twice", () => {
    const spots = s.rows.map(([spot]) => spot);
    expect(new Set(spots).size).toBe(spots.length);
  });

  it("has an answer, a fact and a picture in every row", () => {
    for (const [spot, answer, fact, image] of s.rows) {
      expect(answer.trim(), `${spot} answer`).not.toBe("");
      expect(fact.trim(), `${spot} fact`).not.toBe("");
      expect(image.trim(), `${spot} image`).not.toBe("");
    }
  });

  it("accepts its own answer", () => {
    for (const [spot, answer] of s.rows) expect(check(answer, answer), spot).toBe(true);
  });

  it("builds a palace with every memory pinned", () => {
    const palace = starter(s, 1_000);
    expect(palace.memories).toHaveLength(s.rows.length);
    for (const m of palace.memories) {
      expect(m.at, m.spot).toHaveLength(3);
      expect(m.from, m.spot).toHaveLength(3);
    }
  });
});

describe("standFor", () => {
  it("steps toward the spot from the door but stops short of it", () => {
    const door: [number, number, number] = [0, 1.35, -1];
    const [x, y, z] = standFor([0, 1.3, -5], door, 1.6);
    expect([x, y]).toEqual([0, 1.35]);
    expect(z).toBeCloseTo(-2.6);
    expect(standFor([0, 1, -1.5], door, 1.6)).toEqual([0, 1.35, -1]);
  });

  it("goes as close as the room allows", () => {
    const door: [number, number, number] = [0, 1.35, -1];
    expect(standFor([0, 1.3, -5], door, 3.2, 1.5)[2]).toBeCloseTo(-3.5);
    expect(standFor([0, 1.3, -9], door, 3.2, 1.5)[2]).toBeCloseTo(-4.2);
  });
});

describe("restand", () => {
  it("moves an example's saved stops to where the room puts them now, and leaves your own", () => {
    const fresh = starter(STARTERS[0], 0);
    const old = {
      ...fresh,
      memories: fresh.memories.map((m, i) =>
        i === 0 ? { ...m, from: [0, 1.35, -2.6] as [number, number, number] } : i === 1 ? { ...m, at: [9, 9, 9] as [number, number, number], from: [1, 1, 1] as [number, number, number] } : m,
      ),
    };
    const moved = restand(old);
    expect(moved.memories[0].from).toEqual(fresh.memories[0].from);
    expect(moved.memories[1].from).toEqual([1, 1, 1]);
    expect(restand(fresh)).toBe(fresh);
  });
});
