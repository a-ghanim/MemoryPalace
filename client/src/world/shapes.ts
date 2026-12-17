import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type Vec3 = [number, number, number];
type Points = [x: number, y: number][];

/** Builds an object out of simple coloured pieces and joins them into a single mesh. */
export class Craft {
  private parts: THREE.BufferGeometry[] = [];

  get empty() {
    return this.parts.length === 0;
  }

  private add(geometry: THREE.BufferGeometry, faces: string | string[], at: Vec3, turn: Vec3) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    const count = flat.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    const palette = (Array.isArray(faces) ? faces : [faces]).map((hex) => new THREE.Color(hex));
    const paint = (start: number, length: number, color: THREE.Color) => {
      for (let i = start; i < start + length; i++) color.toArray(colors, i * 3);
    };
    if (geometry.groups.length && palette.length > 1) {
      for (const group of geometry.groups) paint(group.start, group.count, palette[group.materialIndex! % palette.length]);
    } else paint(0, count, palette[0]);

    const clean = new THREE.BufferGeometry();
    clean.setAttribute("position", flat.getAttribute("position").clone());
    clean.setAttribute("normal", flat.getAttribute("normal").clone());
    clean.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    clean.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...at),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    this.parts.push(clean);
    return this;
  }

  /** Any simple solid, given its middle and its full size. Boxes get soft edges. */
  solid(shape: "box" | "ball" | "tube" | "cone" | "ring" | "dome", at: Vec3, size: Vec3, color: string) {
    const [w, h, d] = size;
    const geometry =
      shape === "box" ? new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.16)
      : shape === "ball" ? new THREE.SphereGeometry(0.5, 24, 16).scale(w, h, d)
      : shape === "tube" ? new THREE.CylinderGeometry(0.5, 0.5, 1, 28).scale(w, h, d)
      : shape === "cone" ? new THREE.ConeGeometry(0.5, 1, 28).scale(w, h, d)
      : shape === "ring" ? new THREE.TorusGeometry(0.42, 0.08, 12, 36).scale(w, h, Math.max(d, 0.1) / 0.16)
      : new THREE.SphereGeometry(0.5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, -0.25, 0).scale(w, h * 2, d);
    return this.add(geometry, color, at, [0, 0, 0]);
  }

  /** A box. `at` is the middle of its base. */
  box(w: number, h: number, d: number, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0]) {
    return this.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), color, at, turn);
  }

  /** A many-sided tube or cone, standing on `at`. */
  tube(top: number, bottom: number, h: number, sides: number, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0]) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides).translate(0, h / 2, 0), color, at, turn);
  }

  /** A faceted ball, centred on `at`. */
  ball(radius: number, detail: number, color: string, at: Vec3 = [0, 0, 0], squash = 1) {
    return this.add(new THREE.IcosahedronGeometry(radius, detail).scale(1, squash, 1), color, at, [0, 0, 0]);
  }

  /** A flat shape with some thickness. `at` is its origin. */
  card(points: Points | THREE.Shape, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0], thickness = 0.05, edge = color) {
    const shape = points instanceof THREE.Shape ? points : new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 10 });
    return this.add(geometry.translate(0, 0, -thickness / 2), [color, edge], at, turn);
  }

  /** A flat hoop. */
  ring(radius: number, width: number, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0], thickness = 0.06) {
    const shape = new THREE.Shape().absarc(0, 0, radius, 0, Math.PI * 2);
    shape.holes.push(new THREE.Path().absarc(0, 0, radius - width, 0, Math.PI * 2, true));
    return this.card(shape, color, at, turn, thickness);
  }

  /** A tube that follows a line of points. */
  hose(points: Vec3[], radius: number, color: string, sides = 7) {
    const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
    return this.add(new THREE.TubeGeometry(curve, points.length * 6, radius, sides), color, [0, 0, 0], [0, 0, 0]);
  }

  /** A round ring of even thickness, like a tyre. */
  hoop(radius: number, thickness: number, color: string, at: Vec3 = [0, 0, 0], turn: Vec3 = [0, 0, 0]) {
    return this.add(new THREE.TorusGeometry(radius, thickness, 8, 28), color, at, turn);
  }

  build(): THREE.BufferGeometry {
    const geometry = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    geometry.computeBoundingBox();
    return geometry;
  }
}
