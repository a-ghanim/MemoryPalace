import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { within, type Route, type Stop } from "./route";

/** Opens as you come near, so a gate is seen shut, then seen working. */
function useOpening(distance: number, apply: (open: number, time: number) => void) {
  const { camera } = useThree();
  const open = useRef(0);
  useFrame(({ clock }, delta) => {
    const ahead = distance - ((camera.userData.distance as number | undefined) ?? 0);
    const target = ahead < 7 ? 1 : 0;
    open.current += (target - open.current) * (1 - Math.exp(-3.4 * Math.min(delta, 0.05)));
    apply(open.current, clock.elapsedTime);
  });
}

function Leaflets({ distance, radius, color, count }: { distance: number; radius: number; color: string; count: number }) {
  const leaves = useRef<(THREE.Group | null)[]>([]);
  const geometry = useMemo(() => {
    // A curved flap: wide where it joins the wall, coming to a soft point in the middle.
    const made = new THREE.PlaneGeometry(1, 1, 18, 14);
    const at = made.getAttribute("position");
    const half = Math.PI / count;
    const tones = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      const across = at.getX(i) * 2;
      const inward = at.getY(i) + 0.5;
      const angle = across * half * 1.02;
      const reach = radius * 1.12 * (1 - inward * (1 - 0.02));
      const billow = -inward * 0.28 * radius + Math.sin(inward * Math.PI) * 0.1 * radius;
      // paler at the free edge, darker where it joins the wall
      const tone = 0.55 + 0.5 * inward - (Math.abs(across) > 0.93 ? 0.4 : 0);
      tones.set([tone, tone * (0.86 + inward * 0.14), tone * (0.84 + inward * 0.16)], i * 3);
      at.setXYZ(i, Math.sin(angle) * reach, Math.cos(angle) * reach - radius * 1.12, billow);
    }
    made.setAttribute("color", new THREE.BufferAttribute(tones, 3));
    made.computeVertexNormals();
    return made;
  }, [count, radius]);
  useOpening(distance, (open, time) => {
    leaves.current.forEach((leaf, i) => {
      if (leaf) leaf.rotation.x = -open * 1.25 + Math.sin(time * 2.4 + i) * 0.05;
    });
  });
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} rotation-z={(i / count) * Math.PI * 2}>
          <group position-y={radius * 1.12} ref={(group) => void (leaves.current[i] = group)}>
            <mesh geometry={geometry}>
              <meshStandardMaterial vertexColors color={color} roughness={0.4} side={THREE.DoubleSide} emissive={color} emissiveIntensity={0.04} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

function Blades({ radius, color }: { radius: number; color: string }) {
  const fan = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const world = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    if (!fan.current) return;
    fan.current.rotation.z += Math.min(delta, 0.05) * 5;
    // The blades fold out of the way as you pass between them.
    const near = fan.current.getWorldPosition(world).distanceTo(camera.position);
    fan.current.scale.setScalar(THREE.MathUtils.lerp(1.6, 1, THREE.MathUtils.smoothstep(near, 2, 8)));
  });
  return (
    <group ref={fan}>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation-z={(i / 5) * Math.PI * 2}>
          <mesh position={[0, radius * 0.6, 0]} rotation-y={0.6}>
            <boxGeometry args={[radius * 0.42, radius * 0.8, 0.07]} />
            <meshStandardMaterial color={color} metalness={0.5} roughness={0.35} />
          </mesh>
        </group>
      ))}
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[radius * 0.2, radius * 0.2, 0.4, 24]} />
        <meshStandardMaterial color="#39424c" metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Sliding({ distance, radius, color, kind }: { distance: number; radius: number; color: string; kind: "door" | "grate" | "filter" | "iris" }) {
  const parts = useRef<(THREE.Group | null)[]>([]);
  const sides = kind === "iris" ? 8 : 2;
  useOpening(distance, (open) => {
    parts.current.forEach((part) => {
      if (part) part.position.x = open * radius * (kind === "iris" ? 1.15 : 1.35);
    });
  });
  const size = radius * 1.35;
  return (
    <>
      {Array.from({ length: sides }, (_, i) => (
        <group key={i} rotation-z={(i / sides) * Math.PI * 2}>
          <group ref={(group) => void (parts.current[i] = group)}>
            {kind === "iris" ? (
              <mesh position={[size * 0.5, 0, i * 0.03]} rotation-z={Math.PI / 4}>
                <cylinderGeometry args={[size * 0.62, size * 0.62, 0.05, 3]} />
                <meshStandardMaterial color={color} metalness={0.45} roughness={0.4} />
              </mesh>
            ) : kind === "door" ? (
              <group position-x={size / 2}>
                <mesh><boxGeometry args={[size, size * 2, 0.22]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>
                {[0.5, -0.5].map((y) => (
                  <mesh key={y} position={[0, y * size, 0.12]}><boxGeometry args={[size * 0.68, size * 0.7, 0.06]} /><meshStandardMaterial color={color} roughness={0.35} emissive={color} emissiveIntensity={0.15} /></mesh>
                ))}
              </group>
            ) : (
              Array.from({ length: kind === "filter" ? 14 : 5 }, (_, b) => (
                <mesh key={b} position={[((b + 0.5) / (kind === "filter" ? 14 : 5)) * size, 0, kind === "filter" ? (b % 2) * 0.16 : 0]} rotation-y={kind === "filter" ? (b % 2 ? 0.8 : -0.8) : 0}>
                  <boxGeometry args={[kind === "filter" ? 0.3 : 0.12, size * 2, kind === "filter" ? 0.03 : 0.12]} />
                  <meshStandardMaterial color={color} metalness={kind === "filter" ? 0 : 0.5} roughness={0.5} />
                </mesh>
              ))
            )}
          </group>
        </group>
      ))}
    </>
  );
}

function Skin({ distance, radius, color }: { distance: number; radius: number; color: string }) {
  const mesh = useRef<THREE.Mesh>(null);
  useOpening(distance, (open, time) => {
    const material = mesh.current!.material as THREE.MeshStandardMaterial;
    material.opacity = 0.72 * (1 - open);
    mesh.current!.scale.setScalar(1 + Math.sin(time * 1.4) * 0.02);
    mesh.current!.visible = open < 0.97;
  });
  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[radius * 1.15, 32, 16, 0, Math.PI * 2, 0, 1.2]} />
      <meshStandardMaterial color={color} transparent opacity={0.7} roughness={0.2} side={THREE.DoubleSide} emissive={color} emissiveIntensity={0.3} />
    </mesh>
  );
}

function Frame({ radius, color, kind }: { radius: number; color: string; kind: "arch" | "beams" | "ring" }) {
  if (kind === "beams") {
    const [w, h] = [radius * 0.95, radius * 0.95];
    return (
      <>
        {[-w, w].map((x) => (
          <mesh key={x} position={[x, -h * 0.1, 0]}><boxGeometry args={[0.42, h * 2, 0.42]} /><meshStandardMaterial color={color} roughness={0.85} /></mesh>
        ))}
        <mesh position={[0, h * 0.86, 0]}><boxGeometry args={[w * 2.5, 0.46, 0.5]} /><meshStandardMaterial color={color} roughness={0.85} /></mesh>
      </>
    );
  }
  if (kind === "ring") {
    return <mesh><torusGeometry args={[radius * 1.02, 0.14, 12, 56]} /><meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.2} /></mesh>;
  }
  return (
    <>
      {Array.from({ length: 11 }, (_, i) => {
        const a = -0.35 + (i / 10) * (Math.PI + 0.7);
        return (
          <mesh key={i} position={[Math.cos(a) * radius * 1.02, Math.sin(a) * radius * 1.02, 0]} rotation-z={a}>
            <boxGeometry args={[0.6, radius * 0.36, 0.9]} /><meshStandardMaterial color={color} roughness={0.75} />
          </mesh>
        );
      })}
    </>
  );
}

export default function GateAt({ stop, before, route }: { stop: Stop; before: Stop; route: Route }) {
  const distance = (before.to + stop.from) / 2;
  const place = useMemo(() => {
    const slice = route.at(distance);
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(slice.side, slice.up, slice.ahead.clone().negate()));
    return { point: slice.point, turn };
  }, [distance, route]);
  const { gate, color, surface } = stop.station;
  const soft = ["flesh", "muscle", "membrane", "cell", "leaf"].includes(surface);
  const tint = useMemo(() => `#${within(color, 0.35, 0.68).lerp(new THREE.Color(soft ? "#ffe3d2" : "#d8d2c4"), gate === "valve" || gate === "membrane" ? 0.4 : 0.25).getHexString()}`, [color, gate, soft]);
  if (gate === "none") return null;

  return (
    <group position={place.point} quaternion={place.turn}>
      {gate === "valve" && <Leaflets distance={distance} radius={stop.neck} color={tint} count={3} />}
      {gate === "fan" && <Blades radius={stop.neck} color={tint} />}
      {(gate === "door" || gate === "grate" || gate === "filter" || gate === "iris") && <Sliding distance={distance} radius={stop.neck} color={tint} kind={gate} />}
      {gate === "membrane" && <Skin distance={distance} radius={stop.neck} color={tint} />}
      {(gate === "arch" || gate === "beams" || gate === "ring") && <Frame radius={stop.neck} color={gate === "beams" ? "#7d5534" : tint} kind={gate} />}
    </group>
  );
}
