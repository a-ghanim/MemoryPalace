import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Station } from "./journey";
import { wallPoint, type Route, type Stop } from "./route";
import { builtOf, glowInOwnColour } from "./built";
import { seeded } from "./Walls";

type Placed = Station["things"][number];

/** How tall each size of thing stands, in metres, before the space limits it. */
const TALL = { small: 1.1, medium: 2.2, large: 3.4 };
/** Keeps the middle of the route clear, so nothing hits you or hides what's ahead. */
const CLEAR = 1.6;
const UP = new THREE.Vector3(0, 1, 0);

interface Copy { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: number }

/** Where each copy of a thing goes: along the space, on alternate sides, where it really belongs. */
function copiesOf(thing: Placed, size: THREE.Vector3, route: Route, slots: number[], seed: number): Copy[] {
  const random = seeded(seed);
  return slots.map((u, n) => {
    const slice = route.at(u);
    const side = n % 2 ? -1 : 1;
    const object = new THREE.Object3D();
    const wide = Math.max(size.x, size.z, 0.2);
    // In a round space the floor lies far below the eye, so what stands on it is drawn bigger.
    const tall = Math.max(TALL[thing.size], thing.spot === "floor" && slice.floor > 0.6 ? slice.radius * 0.5 : 0);
    let scale = Math.min(tall, slice.radius * 0.85, (slice.radius * 0.75) / wide);
    const floorY = -slice.radius * slice.floor;

    if (thing.spot === "floor") {
      // Half the width of the floor, for round rooms.
      const width = slice.radius * Math.pow(Math.max(0.04, 1 - slice.floor ** slice.square), 1 / slice.square);
      scale = Math.min(scale, Math.max(0.4, (width - CLEAR) / wide));
      // Close beside the way through, where it is seen, however wide the space.
      const x = side * Math.max(CLEAR + (scale * wide) / 2, Math.min(CLEAR + (scale * wide) / 2 + random() * 0.8, width * 0.92 - (scale * wide) / 2));
      object.position.copy(slice.point).addScaledVector(slice.side, x).addScaledVector(UP, floorY);
      object.lookAt(slice.point.x, object.position.y, slice.point.z);
    } else if (thing.spot === "air") {
      object.position.copy(slice.point).addScaledVector(slice.side, side * (CLEAR + scale)).addScaledVector(UP, slice.radius * (0.1 + random() * 0.25));
      object.rotation.y = random() * Math.PI * 2;
    } else {
      // On the wall at about head height, or hanging from the ceiling, facing into the space.
      const angle = thing.spot === "ceiling" ? Math.PI / 2 + side * (0.35 + random() * 0.25) : side > 0 ? 0.15 : Math.PI - 0.15;
      const spot = wallPoint(slice, angle, 0.98);
      const inward = slice.point.clone().sub(spot).normalize();
      object.position.copy(spot);
      object.quaternion.setFromUnitVectors(UP, inward);
    }
    return { position: object.position.clone(), quaternion: object.quaternion.clone(), scale };
  });
}

function Thing({ thing, route, slots, seed }: { thing: Placed; route: Route; slots: number[]; seed: number }) {
  const made = useMemo(() => builtOf(thing.build), [thing.build]);
  useEffect(() => () => { made.plain?.dispose(); made.lit?.dispose(); }, [made]);
  const copies = useMemo(() => copiesOf(thing, made.size, route, slots, seed), [made.size, route, seed, slots, thing]);
  return (
    <>
      {copies.map((copy, i) => (
        <group key={i} position={copy.position} quaternion={copy.quaternion} scale={copy.scale}>
          {made.plain && <mesh geometry={made.plain} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.5} /></mesh>}
          {made.lit && <mesh geometry={made.lit}><meshStandardMaterial vertexColors emissive="#ffffff" emissiveIntensity={0.6} onBeforeCompile={glowInOwnColour} /></mesh>}
        </group>
      ))}
    </>
  );
}

/** What is really in this space, each thing built for it and set out along the way through. */
export default function Things({ stop, route }: { stop: Stop; route: Route }) {
  // Worlds written before things were built have nothing to build here.
  const things = useMemo(() => stop.station.things.filter((thing) => Array.isArray(thing.build) && thing.build.length >= 3), [stop.station.things]);
  const slots = useMemo(() => {
    // Every copy gets its own stretch of the space; the things take turns, so each is seen early.
    const order = things.flatMap((thing, t) => Array.from({ length: thing.count }, (_, c) => ({ t, c }))).sort((a, b) => a.c - b.c || a.t - b.t);
    const range = stop.to - stop.from;
    const at = order.map((_, j) => stop.from + range * (0.08 + (0.6 * (j + 0.5)) / Math.max(1, order.length)));
    return things.map((_, t) => order.flatMap((slot, j) => (slot.t === t ? [at[j]] : [])));
  }, [stop.from, stop.to, things]);
  return (
    <>
      {things.map((thing, t) => (
        <Thing key={t} thing={thing} route={route} slots={slots[t]} seed={stop.index * 10 + t + 1} />
      ))}
    </>
  );
}
