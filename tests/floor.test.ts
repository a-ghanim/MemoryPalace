import { describe, expect, it } from "vitest";
import { Floor } from "../client/src/loci/floor";
import { FLAT_FLOOR } from "../client/src/loci/flatFloor";
import { SAMPLE } from "../client/src/loci/places";
import { starter, STARTERS } from "../client/src/loci/starters";

const floor = new Floor(FLAT_FLOOR);
const at = (v: number[]) => ({ x: v[0], z: v[2] });

describe("the sunny flat's floor", () => {
  it("stands you at the door and at every stop of the example on the walkable floor", () => {
    expect(floor.free(at(SAMPLE.door.from))).toBe(true);
    const off = starter(STARTERS[0], 0).memories.filter((m) => !floor.free(at(m.from!))).map((m) => m.spot);
    expect(off).toEqual([]);
  });

  it("walks from the door into the room round the sofa, and never through anything", () => {
    const route = floor.route(at(SAMPLE.door.from), { x: 0.2, z: -4.2 })!;
    expect(route.length).toBeGreaterThanOrEqual(2);
    const end = route[route.length - 1];
    expect(Math.hypot(end.x - 0.2, end.z + 4.2)).toBeLessThan(0.3);
    for (let i = 1; i < route.length; i++)
      for (let t = 0; t <= 1; t += 0.02) {
        const [a, b] = [route[i - 1], route[i]];
        expect(floor.free({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })).toBe(true);
      }
  });

  it("stops you at the wall, sliding along it", () => {
    const start = { x: 0.2, z: -4 };
    let p = start;
    for (let i = 0; i < 400; i++) p = floor.step(p, 0.02, -0.01);
    expect(floor.free(p)).toBe(true);
    expect(Math.hypot(p.x - start.x, p.z - start.z)).toBeGreaterThan(0.3);
    // Stuck at the wall: one more step that way goes nowhere.
    expect(floor.step(p, 0.02, 0)).toEqual(p);
  });

  it("from a stop a little off the floor, goes anywhere no further off", () => {
    const off = { x: 0.6, z: -1.3 };
    const slack = floor.offBy(off);
    expect(slack).toBeGreaterThan(0);
    const home = floor.nearest(off)!;
    const [ux, uz] = [(home.x - off.x) / slack, (home.z - off.z) / slack];
    expect(floor.step(off, ux * 0.05, uz * 0.05, slack)).not.toEqual(off); // toward the floor
    expect(floor.step(off, -uz * 0.03, ux * 0.03, slack)).not.toEqual(off); // along it
    expect(floor.step(off, -ux * 0.2, -uz * 0.2, slack)).toEqual(off); // away from it
  });
});
