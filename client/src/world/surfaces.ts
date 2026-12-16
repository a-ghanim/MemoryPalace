import type { Surface } from "@shared/world";

export interface Look {
  /** Size and depth of the fine relief, drawn in the shader. */
  grain: number;
  bump: number;
  /** How far the wall itself is pushed in and out. */
  rough: number;
  /** Long ridges that run with the route, as in muscle or wood. */
  ridges: number;
  /** Width and height of bricks, planks or sheets, and how deep the joints are. */
  panel: [number, number, number];
  gloss: number;
  metal: number;
  /** Light that seems to come through the wall. */
  glow: number;
}

const look = (grain: number, bump: number, rough: number, ridges: number, panel: Look["panel"], gloss: number, metal: number, glow: number): Look => ({
  grain, bump, rough, ridges, panel, gloss, metal, glow,
});

export const SURFACE_LOOKS: Record<Surface, Look> = {
  flesh: look(0.75, 0.42, 0.6, 0.1, [0, 0, 0], 0.72, 0, 0.3),
  muscle: look(0.6, 0.4, 0.85, 0.6, [0, 0, 0], 0.66, 0, 0.22),
  membrane: look(0.5, 0.2, 0.4, 0.12, [0, 0, 0], 0.78, 0, 0.5),
  bone: look(1.6, 0.6, 0.25, 0.1, [0, 0, 0], 0.3, 0, 0.12),
  cell: look(0.45, 0.45, 0.55, 0, [0, 0, 0], 0.75, 0, 0.5),
  leaf: look(0.8, 0.4, 0.25, 0.5, [0, 0, 0], 0.5, 0, 0.38),
  rock: look(0.75, 1, 1, 0, [0, 0, 0], 0.22, 0, 0.02),
  earth: look(1.2, 0.8, 0.6, 0, [0, 0, 0], 0.08, 0, 0.02),
  sand: look(2, 0.35, 0.3, 0.2, [0, 0, 0], 0.12, 0, 0.06),
  ice: look(0.6, 0.5, 0.6, 0, [0, 0, 0], 0.88, 0.05, 0.42),
  water: look(0.5, 0.55, 0.4, 0.2, [0, 0, 0], 0.92, 0.05, 0.45),
  lava: look(0.6, 1, 0.8, 0, [0, 0, 0], 0.3, 0, 0.9),
  metal: look(0.5, 0.02, 0, 0, [3.2, 2.1, 0.9], 0.6, 0.45, 0.04),
  brick: look(2.4, 0.4, 0.03, 0, [1.1, 0.46, 1], 0.12, 0, 0.03),
  concrete: look(1.3, 0.2, 0.05, 0, [4.2, 2.6, 0.5], 0.18, 0, 0.03),
  wood: look(1.1, 0.2, 0.02, 0.6, [5, 0.62, 0.9], 0.35, 0, 0.05),
  plaster: look(1.4, 0.14, 0.02, 0, [0, 0, 0], 0.18, 0, 0.06),
  glass: look(0.4, 0.1, 0, 0, [3, 3, 0.8], 0.95, 0.1, 0.4),
  circuit: look(0.8, 0.03, 0, 0, [1.4, 1.4, 1], 0.6, 0.3, 0.2),
  fabric: look(0.7, 0.3, 0.18, 0.5, [0, 0, 0], 0.05, 0, 0.1),
  space: look(0.3, 0.1, 0.2, 0, [0, 0, 0], 0.1, 0, 0.1),
};
