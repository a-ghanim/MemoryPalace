import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Layout, PlacedLink } from "@shared/layout";
import { mainTrip, TRIP_COLORS, type Link, type World } from "@shared/world";
import { bodyOf } from "../Flow";
import { within } from "../route";
import { seeded } from "../Walls";

/** How each kind of connection is built: thickness, sides, how clear it is, how softly it turns. */
const KINDS: Record<Link["kind"], { radius: number; sides: number; clear: number; bend: number; flat?: number }> = {
  pipe: { radius: 0.17, sides: 16, clear: 0.4, bend: 0.35 },
  duct: { radius: 0.36, sides: 4, clear: 0.34, bend: 0.4 },
  vessel: { radius: 0.24, sides: 18, clear: 0.42, bend: 0.95 },
  wire: { radius: 0.045, sides: 8, clear: 1, bend: 0.3 },
  tunnel: { radius: 0.34, sides: 12, clear: 0.34, bend: 0.5 },
  road: { radius: 0.3, sides: 4, clear: 0.8, bend: 0.5, flat: 0.16 },
  river: { radius: 0.32, sides: 14, clear: 0.62, bend: 0.9, flat: 0.35 },
  beam: { radius: 0.07, sides: 10, clear: 0.6, bend: 0.2 },
  path: { radius: 0.08, sides: 10, clear: 0.75, bend: 0.6 },
  belt: { radius: 0.3, sides: 4, clear: 0.85, bend: 0.3, flat: 0.2 },
};

const colorOf = (hex: string) => within(hex, 0.34, 0.68);

/** A smooth line through the corners of a way. */
function curveOf({ way, depth, link }: PlacedLink) {
  const bend = KINDS[link.kind].bend;
  const points = way.map(([x, y]) => new THREE.Vector3(x, y, depth));
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, corner, b] = [points[i - 1], points[i], points[i + 1]];
    const cut = Math.min(bend, corner.distanceTo(a) / 2, corner.distanceTo(b) / 2);
    const enter = corner.clone().lerp(a, cut / corner.distanceTo(a));
    const leave = corner.clone().lerp(b, cut / corner.distanceTo(b));
    if (from.distanceTo(enter) > 0.001) path.add(new THREE.LineCurve3(from, enter));
    path.add(new THREE.QuadraticBezierCurve3(enter, corner, leave));
    from = leave;
  }
  if (from.distanceTo(points[points.length - 1]) > 0.001) path.add(new THREE.LineCurve3(from, points[points.length - 1]));
  return path;
}

/** Evenly spaced points, with the stretch between the two parts' edges marked. */
function trace(placed: PlacedLink, layout: Layout) {
  const path = curveOf(placed);
  const length = path.getLength();
  const points = path.getSpacedPoints(Math.max(6, Math.round(length / 0.12)));
  const boxOf = (id: string) => layout.parts.find((part) => part.part.id === id)!;
  const inside = (point: THREE.Vector3, id: string) => {
    const box = boxOf(id);
    const inset = box.part.hollow ? 0.12 : Math.min(box.width, box.height) * 0.28;
    const [x, y] = [Math.abs(point.x - box.x) / (box.width / 2 - inset), Math.abs(point.y - box.y - box.height / 2) / (box.height / 2 - inset)];
    return box.part.hollow ? x * x + y * y < 1 : x < 1 && y < 1;
  };
  let start = points.findIndex((point) => !inside(point, placed.link.from));
  let end = points.length - 1 - [...points].reverse().findIndex((point) => !inside(point, placed.link.to));
  if (start < 0 || end - start < 3) [start, end] = [0, points.length - 1];
  return { points, start, end, length };
}

function tubeThrough(points: THREE.Vector3[], radius: number, sides: number, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  const frames = Math.max(4, points.length);
  const geometry = new THREE.BufferGeometry();
  const position: number[] = [];
  const index: number[] = [];
  const toward = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= frames; i++) {
    const point = curve.getPointAt(i / frames);
    const ahead = curve.getTangentAt(i / frames);
    const side = new THREE.Vector3().crossVectors(toward, ahead).normalize();
    for (let s = 0; s < sides; s++) {
      const a = ((s + (sides === 4 ? 0.5 : 0)) / sides) * Math.PI * 2;
      const wide = sides === 4 ? radius * Math.SQRT2 : radius;
      const spot = point.clone().addScaledVector(side, Math.cos(a) * wide * (flat < 1 ? flat : 1)).addScaledVector(toward, Math.sin(a) * wide);
      position.push(spot.x, spot.y, spot.z);
    }
  }
  for (let i = 0; i < frames; i++) {
    for (let s = 0; s < sides; s++) {
      const [a, b] = [i * sides + s, i * sides + ((s + 1) % sides)];
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return sides === 4 ? geometry.toNonIndexed() : geometry;
}

function Pipe({ placed, traced, faded, trip }: { placed: PlacedLink; traced: ReturnType<typeof trace>; faded: boolean; trip: number }) {
  // The pipe wears the colour of the trip being shown, if it is on it; the arrow and what moves inside show the state.
  const own = placed.link.loops.includes(trip) ? trip : placed.link.loop;
  const color = colorOf(TRIP_COLORS[own % TRIP_COLORS.length]);
  const state = colorOf(placed.link.color);
  const kind = KINDS[placed.link.kind];
  const { tube, arrow, collars } = useMemo(() => {
    const run = traced.points.slice(traced.start, traced.end + 1);
    const made = tubeThrough(run, kind.radius, kind.sides, kind.flat);
    if (kind.sides === 4) made.computeVertexNormals();
    const tip = run[Math.max(0, run.length - 3)];
    const ahead = run[run.length - 1].clone().sub(run[Math.max(0, run.length - 5)]).normalize();
    return { tube: made, arrow: { tip, turn: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ahead) }, collars: placed.holes };
  }, [kind, placed, traced]);
  useEffect(() => () => tube.dispose(), [tube]);
  const ring = Math.max(kind.radius, 0.1);
  return (
    <>
      <mesh geometry={tube} castShadow={kind.clear > 0.7} renderOrder={2}>
        <meshStandardMaterial color={color} transparent={kind.clear < 1 || faded} opacity={faded ? 0.08 : Math.max(kind.clear, 0.55)} depthWrite={kind.clear === 1 && !faded} roughness={0.25} emissive={color} emissiveIntensity={0.25} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={arrow.tip} quaternion={arrow.turn}>
        <coneGeometry args={[ring * 1.5 + 0.08, ring * 1.6 + 0.2, 20]} />
        <meshStandardMaterial color={state} emissive={state} emissiveIntensity={0.3} roughness={0.4} transparent={faded} opacity={faded ? 0.12 : 1} />
      </mesh>
      {!faded && collars.map((hole, i) => (
        <mesh key={i} position={[hole.x, hole.y, placed.depth]} rotation={hole.sideways ? [0, 0, Math.PI / 2] : [0, 0, 0]}>
          <cylinderGeometry args={[ring * 1.35 + 0.05, ring * 1.35 + 0.05, 0.74, 20]} />
          <meshStandardMaterial color="#e9dcc3" roughness={0.5} />
        </mesh>
      ))}
    </>
  );
}

const SPACING = 0.62;

/** Everything on the move, so you can see which way each thing goes and what state it is in. */
function Traffic({ world, runs, lit }: { world: World; runs: { placed: PlacedLink; traced: ReturnType<typeof trace> }[]; lit: (link: Link) => boolean }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const body = useMemo(() => bodyOf(world.traveller), [world.traveller]);
  const pieces = useMemo(() => {
    const random = seeded(9);
    return runs.flatMap(({ placed, traced }, r) => {
      const kind = KINDS[placed.link.kind];
      const count = Math.max(2, Math.round(traced.length / (SPACING * (kind.radius > 0.3 ? 0.6 : 1))));
      const room = kind.flat ? 0 : Math.max(0, kind.radius - 0.1);
      return Array.from({ length: count }, (_, i) => ({
        run: r, start: i / count, side: (random() - 0.5) * 2 * room, front: (random() - 0.5) * 2 * room + (kind.flat ? kind.radius + 0.06 : kind.clear === 1 ? 0.08 : 0),
        size: 0.8 + random() * 0.4, spin: random() * 6, color: colorOf(placed.link.color).offsetHSL(0, 0, 0.06),
      }));
    });
  }, [runs]);
  const geometry = useMemo(() => body.geometry.clone().scale(0.36 / 1, 0.36, 0.36), [body]);
  useEffect(() => {
    pieces.forEach((piece, i) => mesh.current!.setColorAt(i, piece.color));
    mesh.current!.instanceColor!.needsUpdate = true;
  }, [pieces]);

  const object = useMemo(() => new THREE.Object3D(), []);
  const ahead = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    const surge = world.pulse ? Math.sin(time * 5.2) * 0.14 : 0;
    pieces.forEach((piece, i) => {
      const { placed, traced } = runs[piece.run];
      const live = lit(placed.link);
      const t = (piece.start + (time * 1.15 + surge) / traced.length) % 1;
      const n = t * (traced.points.length - 1);
      const [a, b] = [traced.points[Math.floor(n)], traced.points[Math.min(traced.points.length - 1, Math.floor(n) + 1)]];
      object.position.lerpVectors(a, b, n % 1);
      ahead.subVectors(b, a).normalize();
      object.position.x += -ahead.y * piece.side;
      object.position.y += ahead.x * piece.side;
      object.position.z += piece.front;
      const ends = Math.min(1, Math.min(t, 1 - t) * traced.length * 2);
      const upright = world.traveller === "people";
      object.scale.setScalar(body.size > 1 ? 0.8 * ends * (live ? 1 : 0) : (world.traveller === "sparks" ? 0.42 : 0.78) * piece.size * ends * (live ? 1 : 0));
      if (upright) object.rotation.set(0, 0, 0);
      else if (world.traveller === "streaks" || world.traveller === "drops" || world.traveller === "leaves") object.lookAt(ahead.add(object.position));
      else object.rotation.set(0.5 + piece.spin * 0.1, time * 0.5 + piece.spin, piece.spin);
      object.updateMatrix();
      mesh.current!.setMatrixAt(i, object.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geometry, undefined, pieces.length]} frustumCulled={false} renderOrder={1}>
      <meshStandardMaterial roughness={0.35} onBeforeCompile={glowABit} />
    </instancedMesh>
  );
}
function glowABit(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * 0.45;");
}

/**
 * Every connection. One trip is lit at a time, the main one unless another is chosen, or all the
 * connections of the part being looked at; the rest stay faint, so a trip can always be followed.
 */
export default function Pipes({ world, layout, focus, trip }: { world: World; layout: Layout; focus?: string; trip?: number }) {
  const runs = useMemo(() => layout.links.map((placed) => ({ placed, traced: trace(placed, layout) })), [layout]);
  const shown = trip ?? mainTrip(world);
  const lit = useMemo(
    () => (link: Link) => (focus ? link.from === focus || link.to === focus : link.loops.includes(shown)),
    [focus, shown],
  );
  return (
    <>
      {runs.map(({ placed, traced }) => (
        <Pipe key={placed.index} placed={placed} traced={traced} faded={!lit(placed.link)} trip={shown} />
      ))}
      <Traffic world={world} runs={runs} lit={lit} />
    </>
  );
}
