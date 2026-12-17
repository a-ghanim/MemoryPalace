import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Station } from "./journey";
import { wallPoint, type Route, type Stop } from "./route";
import { Craft } from "./shapes";
import { RECIPES, thingGeometry } from "./recipes";
import { seeded } from "./Walls";

const AMOUNT = { few: 0.4, some: 1, many: 1.9 };
type Placed = Station["things"][number];

/** Keeps the middle of the route clear, so nothing hits you or hides what's ahead. */
const CLEAR = 1.7;

function Scattered({ thing, stop, route, seed }: { thing: Placed; stop: Stop; route: Route; seed: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const recipe = RECIPES[thing.kind];
  const geometry = thingGeometry(thing.kind, thing.color);
  const count = Math.max(1, Math.round(recipe.count * AMOUNT[thing.amount] * (stop.station.space === "open" ? 1.5 : 1)));
  const open = stop.station.space === "open";
  // Outdoors there are no walls or ceiling, so those things stand on the ground.
  const belongs = open && (recipe.spot === "wall" || recipe.spot === "ceiling") ? "floor" : recipe.spot;

  useEffect(() => {
    const random = seeded(seed);
    const object = new THREE.Object3D();
    const spot = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const spin = new THREE.Quaternion();
    const range = stop.to - stop.from;

    for (let i = 0; i < count; i++) {
      const slice = route.at(stop.from + range * (0.06 + random() * 0.88));
      const scale = recipe.size * (0.65 + random() * 0.7) * Math.min(1.25, 0.5 + slice.radius * 0.1);
      const floorY = -slice.radius * slice.floor;
      // Half the width of the floor at this height, for round rooms.
      const width = slice.radius * Math.pow(Math.max(0.04, 1 - slice.floor ** slice.square), 1 / slice.square);

      if (belongs === "floor" || belongs === "ceiling") {
        const ceiling = belongs === "ceiling";
        const reach = (ceiling ? slice.radius * 0.6 : width) * (open ? 0.75 : 0.9);
        const hug = random();
        const x = (random() > 0.5 ? 1 : -1) * Math.max(Math.min(CLEAR + scale * 0.5, reach), hug * reach);
        const top = slice.radius * Math.pow(Math.max(0.05, 1 - Math.abs(x / slice.radius) ** slice.square), 1 / slice.square);
        object.position.copy(slice.point).addScaledVector(slice.side, x).addScaledVector(new THREE.Vector3(0, 1, 0), ceiling ? top : floorY);
        object.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2);
        if (!ceiling && ["shelves", "screens", "benches", "statues", "ladders"].includes(thing.kind)) {
          object.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-slice.side.x * Math.sign(x), -slice.side.z * Math.sign(x)));
        }
      } else if (belongs === "wall") {
        const floorless = slice.floor > 0.95;
        const angle = floorless ? random() * Math.PI * 2 : -0.5 + random() * (Math.PI + 1);
        wallPoint(slice, angle, open ? 0.2 : 0.97, spot);
        const inward = slice.point.clone().sub(spot).normalize();
        basis.lookAt(new THREE.Vector3(), slice.ahead, inward);
        object.position.copy(spot);
        object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), inward).multiply(spin.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2));
      } else {
        const angle = random() * Math.PI * 2;
        const share = Math.min(0.85, (CLEAR + scale * 0.5) / slice.radius + random() * 0.6);
        wallPoint(slice, open ? Math.abs(angle - Math.PI) : angle, open ? 0.15 + random() * 0.4 : share, object.position);
        object.rotation.set(random() * 6, random() * 6, random() * 6);
        if (thing.kind === "clouds" || thing.kind === "helix") object.rotation.set(0, random() * 6, 0.2);
      }
      object.scale.setScalar(Math.min(scale, belongs === "ceiling" || belongs === "floor" ? slice.radius * (open ? 1 : 1.25) : slice.radius * 0.7));
      object.updateMatrix();
      mesh.current!.setMatrixAt(i, object.matrix);
    }
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, [count, geometry, open, recipe, route, seed, belongs, stop, thing.kind]);

  const drift = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (recipe.spot === "air" && drift.current) drift.current.position.y = Math.sin(clock.elapsedTime * 0.5 + seed) * 0.18;
  });

  return (
    <group ref={drift}>
      <instancedMesh ref={mesh} args={[geometry, undefined, count]}>
        <meshStandardMaterial vertexColors roughness={0.55} emissive={thing.color} emissiveIntensity={(recipe.glow ?? 0.03) * 0.5} />
      </instancedMesh>
    </group>
  );
}

/** Pipes, vessels, rails and roots: lines that travel with you along the walls. */
function Alongside({ thing, stop, route, seed }: { thing: Placed; stop: Stop; route: Route; seed: number }) {
  const recipe = RECIPES[thing.kind];
  const geometry = useMemo(() => {
    const random = seeded(seed);
    const line = recipe.line!;
    const pieces: THREE.BufferGeometry[] = [];
    const count = thing.kind === "rails" ? 2 : Math.max(2, Math.round(recipe.count * AMOUNT[thing.amount]));
    const begin = stop.index === 0 ? stop.from + 2 : stop.from - 4;
    for (let i = 0; i < count; i++) {
      const start = thing.kind === "rails" ? -H - (i ? 0.2 : -0.2) : -0.3 + ((i + random() * 0.5) / count) * (Math.PI + 0.6);
      let angle = start;
      const points: THREE.Vector3[] = [];
      for (let s = begin; s < stop.to + 4; s += 1.6) {
        const slice = route.at(s);
        if (thing.kind === "rails") {
          points.push(slice.point.clone().addScaledVector(slice.side, i ? 0.75 : -0.75).addScaledVector(slice.up, -slice.radius * slice.floor + 0.1));
        } else {
          angle += (random() - 0.5) * line.wander * 0.35;
          points.push(wallPoint(slice, angle, slice.station === stop.index && stop.station.space === "open" ? 0.15 : 0.95));
        }
      }
      const thick = line.radius * (line.wander ? 0.5 + random() : 1) * Math.min(1.6, 0.6 + stop.radius * 0.09);
      pieces.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), points.length * 3, thick, 7));
      if (line.wander >= 1) {
        // branches
        for (let b = 4; b < points.length - 4; b += 4) {
          const twig = [points[b]];
          let bend = angle + (random() > 0.5 ? 0.25 : -0.25);
          for (let k = 1; k < 5; k++) {
            bend += (random() - 0.3) * 0.2;
            twig.push(wallPoint(route.at(begin + (b + k * 0.8) * 1.6), bend, 0.97));
          }
          pieces.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(twig), 10, thick * 0.5, 5));
        }
      }
    }
    if (thing.kind === "rails") {
      const ties = new Craft();
      for (let s = begin; s < stop.to + 4; s += 1.5) {
        const slice = route.at(s);
        const p = slice.point.clone().addScaledVector(slice.up, -slice.radius * slice.floor);
        ties.box(2.1, 0.08, 0.28, "#ffffff", [p.x, p.y, p.z], [0, Math.atan2(-slice.ahead.x, -slice.ahead.z), 0]);
      }
      const wood = ties.build();
      wood.deleteAttribute("color");
      wood.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(wood.getAttribute("position").count * 2), 2));
      pieces.push(wood);
    }
    return mergeGeometries(pieces.map((piece) => (piece.index ? piece.toNonIndexed() : piece)));
  }, [recipe, route, seed, stop, thing]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={thing.color} roughness={0.4} metalness={thing.kind === "pipes" || thing.kind === "rails" ? 0.5 : 0} emissive={thing.color} emissiveIntensity={0.08} />
    </mesh>
  );
}
const H = Math.PI / 2;

export default function Things({ stop, route }: { stop: Stop; route: Route }) {
  return (
    <>
      {stop.station.things.map((thing, i) => {
        const Kind = RECIPES[thing.kind].spot === "along" ? Alongside : Scattered;
        return <Kind key={i} thing={thing} stop={stop} route={route} seed={stop.index * 10 + i + 1} />;
      })}
    </>
  );
}
