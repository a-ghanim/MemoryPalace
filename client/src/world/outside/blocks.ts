import * as THREE from "three";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import { DEPTH, WALL, type Box } from "@shared/layout";
import { seeded } from "../Walls";

/** The shape of a hole in the cut face: square for rooms, worn for rock, round for living things. */
export type Cut = "square" | "worn" | "round";

function outline(box: Box, cut: Cut, seed: number): THREE.Vector2[] {
  const [w, h] = [(box.right - box.left) / 2, (box.top - box.bottom) / 2];
  const [cx, cy] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  if (cut === "square") {
    const r = 0.12;
    const shape = new THREE.Shape();
    shape.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    return shape.getPoints(4).map((p) => p.add(new THREE.Vector2(cx, cy)));
  }
  const noise = new SimplexNoise({ random: seeded(seed + 3) });
  const power = cut === "round" ? Math.max(3.2, Math.max(w, h)) : 9;
  const points: THREE.Vector2[] = [];
  const count = cut === "round" ? 120 : 90;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const reach = Math.pow(Math.abs(c / w) ** power + Math.abs(s / h) ** power, -1 / power);
    const [x, y] = [c * reach, s * reach];
    // Only ever worn outwards into the wall, never in over the parts. Floors stay nearly flat.
    const floor = s < 0 && Math.abs(y + h) < 0.1;
    const wear = cut === "worn" ? (noise.noise(x * 0.9, y * 0.9) * 0.5 + 0.5) * (floor ? 0.03 : WALL * 0.36) : noise.noise(c * 1.3, s * 1.3) * 0.05;
    points.push(new THREE.Vector2(cx + x * (1 + wear / Math.hypot(x, y)), cy + y * (1 + wear / Math.hypot(x, y))));
  }
  return points;
}

/** A solid block with its front cut away to show the space inside. Groups: cut face, then inside. */
export function cutBlock(box: Box, cut: Cut, seed: number, wall = WALL / 2, depth = DEPTH) {
  const inner = { left: box.left + wall, right: box.right - wall, bottom: box.bottom + wall, top: box.top - wall };
  const shape = new THREE.Shape([
    new THREE.Vector2(box.left, box.bottom), new THREE.Vector2(box.right, box.bottom),
    new THREE.Vector2(box.right, box.top), new THREE.Vector2(box.left, box.top),
  ]);
  const edge = outline(inner, cut, seed);
  shape.holes.push(new THREE.Path(edge));
  const frame = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  const back = new THREE.ShapeGeometry(new THREE.Shape(edge)).translate(0, 0, -depth / 2 + 0.02);
  return { frame, back, inner };
}

/** A cut-open hollow part: a bowl for living things, an open box for made ones. */
export function shell(width: number, height: number, round: boolean, cut: string, color: string) {
  const depth = Math.min(width, height) * 0.85;
  const thick = Math.min(width, height) * 0.09;
  const colored = (geometry: THREE.BufferGeometry, hex: string) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const count = flat.getAttribute("position").count;
    const c = new THREE.Color(hex);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return flat;
  };
  const pieces: THREE.BufferGeometry[] = [];
  if (round) {
    const [a, b] = [width / 2, height / 2];
    const bowl = (rx: number, ry: number, rz: number, inward: boolean) => {
      const geometry = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(rx, ry, rz);
      if (inward) {
        const index = geometry.index!;
        for (let i = 0; i < index.count; i += 3) {
          const first = index.getX(i);
          index.setX(i, index.getX(i + 1));
          index.setX(i + 1, first);
        }
        geometry.computeVertexNormals();
      }
      return geometry;
    };
    pieces.push(colored(bowl(a, b, depth, false), color), colored(bowl(a - thick, b - thick, depth - thick, true), shade(color, 0.1)));
    const rim = new THREE.Shape(new THREE.EllipseCurve(0, 0, a, b).getPoints(64));
    rim.holes.push(new THREE.Path(new THREE.EllipseCurve(0, 0, a - thick, b - thick).getPoints(64)));
    pieces.push(colored(new THREE.ShapeGeometry(rim), cut));
    return { pieces: pieces.map((piece) => piece.translate(0, height / 2, depth * 0.4)), depth, thick };
  }
  const box = { left: -width / 2, right: width / 2, bottom: 0, top: height };
  const { frame, back } = cutBlock(box, "square", 1, thick, depth);
  const flat = frame.toNonIndexed();
  const paint = colored(flat, color);
  const colors = paint.getAttribute("color") as THREE.BufferAttribute;
  const rim = new THREE.Color(cut);
  const faces = frame.groups[0];
  for (let i = faces.start; i < faces.start + faces.count; i++) rim.toArray(colors.array as Float32Array, i * 3);
  pieces.push(paint, colored(back, shade(color, 0.1)));
  return { pieces, depth, thick };
}
function shade(hex: string, by: number) {
  return `#${new THREE.Color(hex).offsetHSL(0, 0, by).getHexString()}`;
}
