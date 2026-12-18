import * as THREE from "three";
import type { Solid } from "@shared/world";
import { within } from "./route";
import { Craft } from "./shapes";

/** A colour light enough to see and dark enough not to glare. */
export const readable = (hex: string) => `#${within(hex, 0.16, 0.86).getHexString()}`;

/** Lets pieces that hang in the air come down onto the ones below them. */
export function grounded(solids: Solid[]): Solid[] {
  const bottom = (solid: Solid) => solid.at[1] - solid.size[1] / 2;
  let top = -Infinity;
  let drop = 0;
  return [...solids].sort((a, b) => bottom(a) - bottom(b)).map((solid) => {
    const gap = bottom(solid) - drop - top;
    if (top > -Infinity && gap > 0) drop += gap + 0.01;
    top = Math.max(top, bottom(solid) - drop + solid.size[1]);
    return { ...solid, at: [solid.at[0], solid.at[1] - drop, solid.at[2]] };
  });
}

export interface Built {
  plain?: THREE.BufferGeometry;
  lit?: THREE.BufferGeometry;
  /** Width, height and depth once built, with the height always 1. */
  size: THREE.Vector3;
}

/**
 * Something the AI described as simple solids, joined into one mesh (and one glowing mesh for
 * its lights), centred, standing on y = 0 and one unit tall, so it can be scaled to any place.
 */
export function builtOf(solids: Solid[]): Built {
  const [plain, lit] = [new Craft(), new Craft()];
  for (const solid of grounded(solids)) (solid.glow ? lit : plain).solid(solid.shape, solid.at, solid.size, readable(solid.color));
  const pieces = [plain, lit].map((craft) => (craft.empty ? undefined : craft.build()));
  const bounds = new THREE.Box3();
  for (const piece of pieces) if (piece) { piece.computeBoundingBox(); bounds.union(piece.boundingBox!); }
  const size = bounds.getSize(new THREE.Vector3());
  const middle = bounds.getCenter(new THREE.Vector3());
  const scale = 1 / Math.max(size.y, 0.01);
  for (const piece of pieces) piece?.translate(-middle.x, -bounds.min.y, -middle.z).scale(scale, scale, scale);
  return { plain: pieces[0], lit: pieces[1], size: size.multiplyScalar(scale) };
}

export function glowInOwnColour(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = diffuseColor.rgb * 0.9;");
}
