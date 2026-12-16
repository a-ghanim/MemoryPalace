import * as THREE from "three";
import type { Thing } from "@shared/world";
import { Craft, type Vec3 } from "./shapes";

/** Where a thing belongs: standing, hanging, growing out of the wall, drifting, or running alongside. */
export type Spot = "floor" | "ceiling" | "wall" | "air" | "along";

interface Recipe {
  spot: Spot;
  /** Rough size in the world, before random variation. */
  size: number;
  count: number;
  glow?: number;
  /** Radius of the line, for things that run alongside. */
  line?: { radius: number; wander: number; glow?: boolean };
  build?: (c: string, dark: string, light: string) => Craft;
}

const H = Math.PI / 2;
const c3 = (color: string, by: number) => `#${new THREE.Color(color).offsetHSL(0, 0, by).getHexString()}`;
const ring = (n: number, put: (angle: number, i: number) => void) => {
  for (let i = 0; i < n; i++) put((i / n) * Math.PI * 2, i);
};

// Each object stands on y = 0 and is about one unit tall. "wall" things grow along +y out of the wall.
export const RECIPES: Record<Thing, Recipe> = {
  vessels: { spot: "along", size: 1, count: 7, line: { radius: 0.11, wander: 1 } },
  cords: { spot: "wall", size: 2.2, count: 18, build: (c, d, l) => new Craft().hose([[0, 0, 0], [0.12, 0.6, 0.05], [0.05, 1.2, 0], [0.2, 1.7, 0.1]], 0.05, l).hose([[0, 0, 0.1], [-0.1, 0.5, 0], [0.05, 1.2, 0]], 0.04, c).hose([[0.1, 0, 0], [0.3, 0.7, -0.1], [0.2, 1.7, 0.1]], 0.035, d) },
  folds: { spot: "wall", size: 1.9, count: 24, build: (c, d, l) => new Craft().ball(0.5, 2, c, [0, 0.1, 0], 0.7).ball(0.4, 2, l, [0.5, 0.06, 0.1], 0.6).ball(0.36, 2, d, [-0.48, 0.05, -0.1], 0.6) },
  bubbles: { spot: "air", size: 0.4, count: 46, glow: 0.25, build: (c, _d, l) => new Craft().ball(0.5, 3, c).ball(0.13, 1, l, [0.2, 0.28, 0.3]) },
  cells: { spot: "air", size: 0.95, count: 22, glow: 0.18, build: (c, d, l) => new Craft().ball(0.5, 3, c, [0, 0, 0], 0.8).ball(0.2, 2, d, [0.14, 0.3, 0.2]).ball(0.07, 1, l, [-0.2, 0.34, 0.16]) },
  spheres: { spot: "air", size: 0.5, count: 36, glow: 0.2, build: (c) => new Craft().ball(0.5, 3, c) },
  spikes: { spot: "wall", size: 1.2, count: 46, build: (c, d, l) => new Craft().tube(0.02, 0.2, 1, 6, c).tube(0.01, 0.12, 0.6, 6, l, [0.22, 0, 0.1], [0, 0, -0.3]).tube(0.01, 0.1, 0.5, 6, d, [-0.2, 0, -0.1], [0, 0, 0.3]) },
  fibres: { spot: "wall", size: 1.5, count: 60, build: (c, d, l) => new Craft().hose([[0, 0, 0], [0.1, 0.4, 0], [-0.05, 0.8, 0.1], [0.1, 1.1, 0]], 0.03, c, 5).hose([[0.15, 0, 0], [0.2, 0.5, 0.1], [0.35, 0.9, 0]], 0.025, l, 5).hose([[-0.12, 0, 0.1], [-0.2, 0.5, 0], [-0.1, 1, -0.1]], 0.025, d, 5) },
  helix: { spot: "air", size: 2.4, count: 6, glow: 0.2, build: (c, d, l) => {
    const craft = new Craft();
    const strand = (turn: number): Vec3[] => Array.from({ length: 13 }, (_, i) => [Math.cos(i * 0.6 + turn) * 0.28, i * 0.16 - 1, Math.sin(i * 0.6 + turn) * 0.28]);
    const [one, two] = [strand(0), strand(Math.PI)];
    craft.hose(one, 0.05, c).hose(two, 0.05, d);
    one.forEach((point, i) => craft.hose([point, [0, point[1], 0], two[i]], 0.025, l, 5));
    return craft;
  } },
  pipes: { spot: "along", size: 1, count: 5, line: { radius: 0.2, wander: 0 } },
  coils: { spot: "wall", size: 1.9, count: 12, build: (c, d, l) => {
    const craft = new Craft();
    for (let i = 0; i < 6; i++) craft.box(0.9, 0.07, 0.07, i % 2 ? c : l, [0, 0.15, i * 0.16 - 0.4]).hoop(0.08, 0.035, d, [i % 2 ? 0.45 : -0.45, 0.18, i * 0.16 - 0.32], [H, 0, 0]);
    return craft.box(1.05, 0.06, 1, d, [0, 0, 0]);
  } },
  fins: { spot: "wall", size: 1.5, count: 22, build: (c, d, l) => { const craft = new Craft(); for (let i = 0; i < 7; i++) craft.box(0.035, 0.6, 1, i % 2 ? c : l, [i * 0.14 - 0.42, 0, 0]); return craft.box(1, 0.06, 1.05, d); } },
  wires: { spot: "along", size: 1, count: 9, line: { radius: 0.045, wander: 0.5 } },
  gears: { spot: "wall", size: 1.7, count: 9, build: (c, d, l) => {
    const craft = new Craft().tube(0.42, 0.42, 0.16, 20, c, [0, 0.1, 0]).tube(0.14, 0.14, 0.26, 12, d, [0, 0.1, 0]).tube(0.26, 0.26, 0.2, 18, l, [0, 0.1, 0]);
    ring(12, (a) => craft.box(0.13, 0.16, 0.15, c, [Math.cos(a) * 0.46, 0.1, Math.sin(a) * 0.46], [0, -a, 0]));
    return craft;
  } },
  tanks: { spot: "floor", size: 2.7, count: 5, build: (c, d, l) => new Craft().tube(0.36, 0.36, 0.8, 22, c, [0, 0.1, 0]).ball(0.36, 2, l, [0, 0.9, 0], 0.4).tube(0.39, 0.39, 0.06, 22, d, [0, 0.3, 0]).tube(0.39, 0.39, 0.06, 22, d, [0, 0.68, 0]).hose([[0.3, 0.3, 0.2], [0.6, 0.35, 0.25], [0.6, 0, 0.25]], 0.05, d) },
  screens: { spot: "floor", size: 1.8, count: 6, glow: 0.35, build: (c, d, l) => new Craft().box(0.08, 0.5, 0.08, d, [0, 0, 0]).box(0.4, 0.05, 0.3, d).box(1, 0.62, 0.06, d, [0, 0.42, 0]).box(0.92, 0.54, 0.03, l, [0, 0.46, 0.035]).box(0.5, 0.06, 0.02, c, [-0.15, 0.82, 0.055]).box(0.7, 0.05, 0.02, c, [-0.05, 0.68, 0.055]).box(0.36, 0.05, 0.02, c, [-0.22, 0.56, 0.055]) },
  lamps: { spot: "ceiling", size: 1, count: 8, glow: 1, build: (c, d) => new Craft().tube(0.02, 0.02, 0.5, 6, d, [0, -0.5, 0]).tube(0.1, 0.3, 0.2, 14, d, [0, -0.7, 0]).ball(0.17, 2, c, [0, -0.74, 0]) },
  crates: { spot: "floor", size: 1.2, count: 9, build: (c, d, l) => new Craft().box(0.9, 0.9, 0.9, c).box(0.96, 0.12, 0.96, d).box(0.96, 0.12, 0.96, d, [0, 0.8, 0]).box(0.12, 0.9, 0.96, l, [-0.42, 0, 0]).box(0.12, 0.9, 0.96, l, [0.42, 0, 0]) },
  barrels: { spot: "floor", size: 1.2, count: 9, build: (c, d) => new Craft().tube(0.42, 0.36, 0.5, 16, c).tube(0.36, 0.42, 0.5, 16, c, [0, 0.5, 0]).tube(0.41, 0.4, 0.07, 16, d, [0, 0.18, 0]).tube(0.4, 0.41, 0.07, 16, d, [0, 0.76, 0]) },
  columns: { spot: "floor", size: 3.6, count: 8, build: (c, d, l) => new Craft().box(0.34, 0.06, 0.34, d).tube(0.11, 0.13, 0.9, 16, c, [0, 0.06, 0]).box(0.32, 0.07, 0.32, l, [0, 0.95, 0]) },
  shelves: { spot: "floor", size: 2.6, count: 7, build: (c, d, l) => { const craft = new Craft().box(0.9, 1, 0.04, d, [0, 0, -0.14]).box(0.05, 1, 0.3, c, [-0.45, 0, 0]).box(0.05, 1, 0.3, c, [0.45, 0, 0]); for (let s = 0; s < 5; s++) { craft.box(0.9, 0.04, 0.3, c, [0, s * 0.24, 0]); if (s < 4) for (let i = 0; i < 9; i++) craft.box(0.07, 0.13 + ((i * 7 + s * 3) % 5) * 0.012, 0.2, [l, d, "#b5483a", "#3f6f8c", "#d9a441"][(i + s * 2) % 5], [i * 0.09 - 0.37, s * 0.24 + 0.04, 0]); } return craft; } },
  books: { spot: "floor", size: 0.9, count: 12, build: (c, d, l) => new Craft().box(0.9, 0.16, 0.65, c).box(0.8, 0.15, 0.6, d, [0.04, 0.16, 0], [0, 0.3, 0]).box(0.85, 0.18, 0.62, l, [-0.03, 0.31, 0], [0, -0.2, 0]) },
  papers: { spot: "air", size: 0.7, count: 30, glow: 0.2, build: (c, d, l) => new Craft().box(0.7, 0.015, 0.95, l).box(0.5, 0.02, 0.05, d, [0, 0.004, -0.25]).box(0.5, 0.02, 0.05, d, [0, 0.004, -0.1]).box(0.35, 0.02, 0.05, c, [-0.07, 0.004, 0.05]) },
  benches: { spot: "floor", size: 1.3, count: 8, build: (c, d) => new Craft().box(1.6, 0.1, 0.5, c, [0, 0.42, 0]).box(0.1, 0.42, 0.45, d, [-0.65, 0, 0]).box(0.1, 0.42, 0.45, d, [0.65, 0, 0]).box(1.6, 0.4, 0.08, c, [0, 0.6, -0.24]) },
  statues: { spot: "floor", size: 2.9, count: 3, build: (c, d, l) => new Craft().box(0.5, 0.24, 0.5, d).tube(0.13, 0.22, 0.42, 12, c, [0, 0.24, 0]).tube(0.16, 0.12, 0.2, 12, c, [0, 0.62, 0]).ball(0.09, 2, l, [0, 0.93, 0]).hose([[-0.15, 0.78, 0], [-0.24, 0.6, 0.06], [-0.1, 0.5, 0.16]], 0.035, c).hose([[0.15, 0.78, 0], [0.26, 0.92, 0.05], [0.28, 1.06, 0.08]], 0.035, c) },
  machines: { spot: "floor", size: 2.3, count: 5, build: (c, d, l) => new Craft().box(1.1, 0.7, 0.7, c).box(0.6, 0.3, 0.5, d, [-0.2, 0.7, 0]).tube(0.1, 0.1, 0.5, 12, d, [0.35, 0.7, 0]).tube(0.22, 0.22, 0.08, 18, l, [0.25, 0.4, 0.35], [H, 0, 0]).box(0.35, 0.22, 0.05, l, [-0.28, 0.35, 0.35]).box(1.2, 0.08, 0.8, d).hose([[-0.5, 0.5, 0.2], [-0.8, 0.5, 0.2], [-0.8, 0, 0.2]], 0.06, d) },
  carts: { spot: "floor", size: 1.5, count: 4, build: (c, d, l) => { const craft = new Craft().box(0.9, 0.5, 0.6, c, [0, 0.28, 0]).box(1, 0.08, 0.7, d, [0, 0.74, 0]).box(1.05, 0.08, 0.3, d, [0, 0.2, 0]); for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) craft.tube(0.16, 0.16, 0.07, 14, d, [x, 0.16, z], [H, 0, 0]); ring(9, (a, i) => craft.ball(0.16, 0, i % 3 ? "#7a6a58" : l, [Math.cos(a) * 0.27, 0.82, Math.sin(a) * 0.17])); return craft; } },
  rails: { spot: "along", size: 1, count: 2, line: { radius: 0.06, wander: 0 } },
  ladders: { spot: "floor", size: 3.2, count: 3, build: (c, d) => { const craft = new Craft().box(0.04, 1, 0.04, c, [-0.12, 0, 0], [-0.12, 0, 0]).box(0.04, 1, 0.04, c, [0.12, 0, 0], [-0.12, 0, 0]); for (let i = 1; i < 9; i++) craft.box(0.26, 0.025, 0.03, d, [0, i * 0.11, -i * 0.0133]); return craft; } },
  crystals: { spot: "wall", size: 1.15, count: 34, glow: 0.5, build: (c, d, l) => new Craft().tube(0.02, 0.17, 1, 6, c).tube(0.02, 0.12, 0.7, 6, l, [0.16, 0, 0.05], [0, 0, -0.45]).tube(0.02, 0.1, 0.6, 6, d, [-0.14, 0, 0.08], [0.2, 0, 0.5]).tube(0.02, 0.08, 0.45, 6, l, [0, 0, -0.14], [-0.5, 0, 0]) },
  boulders: { spot: "floor", size: 0.85, count: 30, build: (c, d, l) => new Craft().ball(0.5, 1, c, [0, 0.28, 0], 0.75).ball(0.28, 0, d, [0.45, 0.14, 0.2], 0.8).ball(0.18, 0, l, [-0.4, 0.1, 0.3]) },
  stalactites: { spot: "ceiling", size: 2, count: 26, build: (c, d, l) => new Craft().tube(0.2, 0.02, 1, 8, c, [0, -1, 0]).tube(0.13, 0.01, 0.6, 7, d, [0.24, -0.6, 0.05]).tube(0.1, 0.01, 0.45, 7, l, [-0.18, -0.45, 0.1]) },
  roots: { spot: "along", size: 1, count: 8, line: { radius: 0.14, wander: 1.8 } },
  trees: { spot: "floor", size: 5.5, count: 34, build: (c, d, l) => new Craft().tube(0.035, 0.06, 0.45, 8, "#7a5136").ball(0.25, 2, c, [0, 0.66, 0]).ball(0.19, 2, d, [0.16, 0.52, 0.06]).ball(0.17, 2, l, [-0.13, 0.78, 0.05]) },
  grass: { spot: "floor", size: 0.9, count: 160, build: (c, d, l) => { const craft = new Craft(); ring(6, (a, i) => craft.tube(0.005, 0.05, 0.6 + (i % 3) * 0.15, 4, [c, d, l][i % 3], [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3])); return craft; } },
  flowers: { spot: "floor", size: 1, count: 60, build: (c, _d, l) => { const craft = new Craft().tube(0.02, 0.03, 0.7, 6, "#4d8f46"); ring(6, (a) => craft.ball(0.12, 1, c, [Math.cos(a) * 0.15, 0.74, Math.sin(a) * 0.15], 0.5)); return craft.ball(0.1, 1, l, [0, 0.78, 0]); } },
  mushrooms: { spot: "wall", size: 0.9, count: 26, build: (c, _d, l) => new Craft().tube(0.08, 0.11, 0.5, 10, l).tube(0.04, 0.36, 0.26, 16, c, [0, 0.45, 0]).tube(0.03, 0.05, 0.3, 8, l, [0.3, 0, 0.1]).tube(0.02, 0.18, 0.14, 12, c, [0.3, 0.27, 0.1]) },
  leaves: { spot: "wall", size: 1.4, count: 46, build: (c, d, l) => new Craft().ball(0.4, 2, c, [0.28, 0.5, 0], 0.16).ball(0.34, 2, d, [-0.28, 0.32, 0.1], 0.16).ball(0.28, 2, l, [0.04, 0.75, -0.16], 0.16).tube(0.02, 0.04, 0.75, 6, d) },
  flames: { spot: "floor", size: 1.5, count: 14, glow: 1.2, build: (c, d, l) => new Craft().tube(0.0, 0.26, 1, 8, c).tube(0, 0.16, 0.7, 7, d, [0.2, 0, 0.06], [0, 0, -0.14]).tube(0, 0.15, 0.6, 7, l, [-0.16, 0, 0.1], [0, 0, 0.16]) },
  stars: { spot: "air", size: 0.24, count: 130, glow: 1.4, build: (c) => new Craft().ball(0.5, 0, c) },
  planets: { spot: "air", size: 2.6, count: 4, glow: 0.14, build: (c, d, l) => new Craft().ball(0.5, 3, c).ring(0.92, 0.26, l, [0, 0, 0], [1.25, 0.2, 0], 0.015).ball(0.1, 2, d, [0.85, 0.3, 0.2]) },
  clouds: { spot: "air", size: 2.6, count: 10, glow: 0.35, build: (c, _d, l) => new Craft().ball(0.42, 2, l, [0, 0, 0], 0.7).ball(0.32, 2, c, [0.42, -0.05, 0.05], 0.7).ball(0.28, 2, c, [-0.4, -0.06, 0], 0.7).ball(0.24, 2, l, [0.1, 0.18, 0.14], 0.7) },
  buildings: { spot: "floor", size: 7, count: 22, build: (c, d, l) => { const craft = new Craft().box(0.42, 1, 0.42, c).box(0.3, 0.1, 0.3, d, [0, 1, 0]); for (let y = 0; y < 8; y++) for (const x of [-0.12, 0, 0.12]) craft.box(0.07, 0.06, 0.43, l, [x, 0.08 + y * 0.115, 0]); return craft; } },
  people: { spot: "floor", size: 1.6, count: 12, build: (c, d) => new Craft().tube(0.07, 0.07, 0.42, 8, d, [-0.08, 0, 0]).tube(0.07, 0.07, 0.42, 8, d, [0.08, 0, 0]).tube(0.13, 0.17, 0.4, 12, c, [0, 0.4, 0]).ball(0.12, 2, "#c99272", [0, 0.94, 0]).hose([[-0.14, 0.74, 0], [-0.24, 0.55, 0.05], [-0.2, 0.4, 0.12]], 0.04, c).hose([[0.14, 0.74, 0], [0.24, 0.55, 0.05], [0.2, 0.4, 0.12]], 0.04, c) },
  flags: { spot: "floor", size: 3, count: 8, build: (c, d, l) => new Craft().tube(0.015, 0.02, 1, 8, d).box(0.4, 0.09, 0.015, c, [0.21, 0.86, 0]).box(0.4, 0.09, 0.015, l, [0.21, 0.77, 0]).box(0.4, 0.09, 0.015, c, [0.21, 0.68, 0]) },
  coins: { spot: "floor", size: 0.8, count: 22, glow: 0.18, build: (c, d, l) => { const craft = new Craft(); for (let i = 0; i < 7; i++) craft.tube(0.3, 0.3, 0.08, 18, i % 2 ? c : l, [((i * 5) % 3) * 0.03, i * 0.085, 0]); return craft.tube(0.3, 0.3, 0.08, 18, d, [0.5, 0, 0.2]); } },
  boats: { spot: "floor", size: 2.6, count: 4, build: (c, d, l) => new Craft().tube(0.5, 0.3, 0.26, 4, c, [0, 0, 0], [0, H / 2, 0]).tube(0.02, 0.03, 1, 6, d, [0, 0.26, 0]).card([[0, 0], [0.5, 0], [0, 0.75]], l, [0.04, 0.38, 0]) },
  cars: { spot: "floor", size: 1.8, count: 7, build: (c, d, l) => { const craft = new Craft().box(1.2, 0.26, 0.56, c, [0, 0.14, 0]).box(0.66, 0.24, 0.5, l, [-0.06, 0.4, 0]); for (const x of [-0.36, 0.36]) for (const z of [-0.27, 0.27]) craft.tube(0.14, 0.14, 0.08, 14, d, [x, 0.14, z], [H, 0, 0]); return craft; } },
};

const geometries = new Map<string, THREE.BufferGeometry>();
export function thingGeometry(kind: Thing, color: string) {
  const key = kind + color;
  let geometry = geometries.get(key);
  if (!geometry) {
    geometry = RECIPES[kind].build!(color, c3(color, -0.14), c3(color, 0.16)).build();
    geometries.set(key, geometry);
  }
  return geometry;
}
