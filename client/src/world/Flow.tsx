import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TRAVELLERS } from "@shared/world";
import type { Journey } from "./journey";
import { within, type Route } from "./route";
import { Craft } from "./shapes";
import { seeded } from "./Walls";

type Traveller = (typeof TRAVELLERS)[number];

const COUNT = 420;
const BEHIND = 22;
const AHEAD = 80;

export function bodyOf(kind: Traveller) {
  switch (kind) {
    case "discs": {
      // a red cell: a disc, thinner in the middle
      const outline = [[0, 0.05], [0.14, 0.07], [0.28, 0.14], [0.4, 0.15], [0.48, 0.08], [0.5, 0], [0.48, -0.08], [0.4, -0.15], [0.28, -0.14], [0.14, -0.07], [0, -0.05]];
      const geometry = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 20);
      return { geometry, size: 0.62, glow: 0.12, smooth: true };
    }
    case "bubbles": return { geometry: new THREE.SphereGeometry(0.5, 14, 12), size: 0.34, glow: 0.35, smooth: true };
    case "drops": return { geometry: new THREE.SphereGeometry(0.5, 14, 12).scale(0.7, 0.7, 1.25), size: 0.4, glow: 0.2, smooth: true };
    case "sparks": return { geometry: new THREE.IcosahedronGeometry(0.5, 1), size: 0.15, glow: 2.4, smooth: true };
    case "streaks": return { geometry: new THREE.CapsuleGeometry(0.06, 1.6, 3, 8).rotateX(Math.PI / 2), size: 0.75, glow: 1.2, smooth: true };
    case "grains": return { geometry: new THREE.IcosahedronGeometry(0.5, 0), size: 0.26, glow: 0.18, smooth: false };
    case "cubes": return { geometry: new THREE.BoxGeometry(0.7, 0.7, 0.7), size: 0.34, glow: 0.5, smooth: false };
    case "sheets": return { geometry: new THREE.BoxGeometry(0.7, 0.02, 0.95), size: 0.6, glow: 0.25, smooth: false };
    case "leaves": return { geometry: new THREE.SphereGeometry(0.5, 10, 8).scale(0.45, 0.08, 1), size: 0.5, glow: 0.15, smooth: true };
    case "people": return { geometry: new Craft().tube(0.12, 0.17, 0.75, 10, "#ffffff", [0, -0.5, 0]).ball(0.14, 2, "#ffffff", [0, 0.4, 0]).build(), size: 1.3, glow: 0.12, smooth: false };
  }
}

/** What you are following: a stream that moves with you and changes colour when the real thing does. */
export default function Flow({ world, route, beat }: { world: Journey; route: Route; beat: { value: number } }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const { camera } = useThree();
  const body = useMemo(() => bodyOf(world.traveller), [world.traveller]);
  const colors = useMemo(() => world.stations.map((station) => within(station.flow, 0.28, 0.85)), [world]);
  const upright = world.traveller === "people";
  const pieces = useMemo(() => {
    const random = seeded(5);
    return Array.from({ length: COUNT }, () => ({
      along: random() * (AHEAD + BEHIND), angle: random() * Math.PI * 2, share: Math.sqrt(random()),
      pace: 0.75 + random() * 0.5, size: 0.7 + random() * 0.6, spin: [random() * 6, random() * 6, random() * 2 - 1],
    }));
  }, []);
  const here = useRef(0);

  useEffect(() => void mesh.current!.instanceMatrix.setUsage(THREE.DynamicDrawUsage), []);

  const object = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const face = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const ridden = (camera.userData.distance as number | undefined) ?? 0;
    here.current = ridden;
    const push = Math.min(delta, 0.05) * (3.2 + (world.pulse ? beat.value * 26 : 0));
    const time = clock.elapsedTime;
    pieces.forEach((piece, i) => {
      piece.along += push * piece.pace;
      const span = AHEAD + BEHIND;
      const distance = ridden - BEHIND + ((((piece.along - ridden + BEHIND) % span) + span) % span);
      if (distance < 1 || distance > route.length - 1) {
        object.scale.setScalar(0);
      } else {
        const slice = route.at(distance);
        // Stays near the middle in great spaces, and squeezes together through the narrow ones.
        const reach = Math.min(slice.radius * 0.72, 6);
        const lane = 0.16 + 0.84 * piece.share;
        const swirl = piece.angle + Math.sin(time * 0.2 + piece.spin[0]) * 0.3;
        const floorY = -slice.radius * slice.floor;
        const y = upright ? floorY + 0.65 : Math.max(floorY + 0.35, Math.sin(swirl) * reach * lane);
        object.position.copy(slice.point).addScaledVector(slice.side, Math.cos(swirl) * reach * lane).addScaledVector(slice.up, y);
        const near = object.position.distanceTo(camera.position);
        // Anything about to hit your face shrinks away.
        object.scale.setScalar(body.size * piece.size * THREE.MathUtils.smoothstep(near, 1.1, 2.6));
        if (world.traveller === "streaks" || world.traveller === "drops" || world.traveller === "leaves") object.lookAt(face.copy(object.position).add(slice.ahead));
        else if (upright) object.rotation.set(0, 0, 0);
        else object.rotation.set(piece.spin[0] + time * 0.4 * piece.spin[2], piece.spin[1] + time * 0.3, 0);
        color.copy(colors[slice.station]).lerp(colors[slice.next], slice.blend);
        mesh.current!.setColorAt(i, color);
      }
      object.updateMatrix();
      mesh.current!.setMatrixAt(i, object.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    if (mesh.current!.instanceColor) mesh.current!.instanceColor.needsUpdate = true;
  });

  const material = useMemo(() => {
    const made = new THREE.MeshStandardMaterial({ roughness: 0.42, flatShading: !body.smooth });
    // Each piece glows in its own colour rather than one colour for all.
    made.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `totalEmissiveRadiance += diffuseColor.rgb * ${body.glow.toFixed(2)};`,
      );
    };
    return made;
  }, [body]);

  return <instancedMesh ref={mesh} args={[body.geometry, material, COUNT]} frustumCulled={false} />;
}
