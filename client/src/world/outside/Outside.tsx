import { CameraControls, Html } from "@react-three/drei";
import { EffectComposer, N8AO, SMAA, ToneMapping } from "@react-three/postprocessing";
import { useThree } from "@react-three/fiber";
import { ToneMappingMode } from "postprocessing";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { DEPTH, layOut } from "@shared/layout";
import type { World } from "@shared/world";
import { settingOf, STAGES } from "./look";
import Parts from "./Parts";
import Pipes from "./Pipes";
import Places from "./Places";

interface Props {
  world: World;
  /** The part being looked at, if any. */
  focus?: string;
  onFocus?: (id: string | undefined) => void;
  /** Hide the names, for testing yourself. */
  quiet?: boolean;
  /** Share of the width covered by a panel on the right. */
  covered?: number;
}

export default function Outside({ world, focus, onFocus, quiet, covered = 0 }: Props) {
  const layout = useMemo(() => layOut(world), [world]);
  const stage = STAGES[settingOf(world)];
  const controls = useRef<CameraControls>(null);
  const { size, camera } = useThree();

  useEffect(() => {
    const lens = camera as THREE.PerspectiveCamera;
    const aspect = (size.width * (1 - covered)) / size.height;
    const half = Math.tan(THREE.MathUtils.degToRad(lens.fov / 2));
    const placed = layout.parts.find((part) => part.part.id === focus);
    const [width, height] = placed ? [placed.width + 6.5, placed.height + 5] : [layout.width + 2.4, layout.height + 2.6];
    const distance = Math.max(height / (2 * half), width / (2 * half * aspect)) + DEPTH / 2;
    const aim = placed ? new THREE.Vector3(placed.x, placed.y + placed.height / 2, 0) : new THREE.Vector3(0, layout.height / 2 - 0.1, 0);
    const [yaw, pitch] = placed ? [0.2, 0.1] : [0.13, 0.12];
    const from = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(aim);
    controls.current!.setFocalOffset((covered * half * 2 * distance * size.width) / size.height / 2, 0, 0, true);
    void controls.current!.setLookAt(from.x, Math.max(0.6, from.y), from.z, aim.x, aim.y, aim.z, true);
  }, [camera, covered, focus, layout, size.height, size.width]);

  const reach = Math.max(layout.width, layout.height);
  return (
    <>
      <color attach="background" args={[stage.back]} />
      <fog attach="fog" args={[stage.back, reach * 3, reach * 7]} />
      <hemisphereLight args={["#ffffff", "#d9c6b4", 2.1]} />
      <directionalLight
        position={[-reach * 0.4, layout.height + reach * 0.35, reach * 1.2]} intensity={1.9} color={stage.sun} castShadow
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-reach} shadow-camera-right={reach} shadow-camera-top={reach} shadow-camera-bottom={-reach} shadow-camera-far={reach * 5}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.32} receiveShadow>
        <circleGeometry args={[reach * 8, 64]} />
        <meshStandardMaterial color={stage.floor} roughness={1} />
      </mesh>
      <Places world={world} layout={layout} />
      <Parts world={world} layout={layout} />
      <Pipes world={world} layout={layout} focus={focus} />
      {!quiet &&
        layout.parts.map((placed) => (
          <Html key={placed.part.id} position={[placed.x, placed.y + placed.height + 0.22, 0.9]} center zIndexRange={[10, 0]}>
            <button type="button" onClick={() => onFocus?.(placed.part.id)} className={`part-tag ${focus === placed.part.id ? "is-on" : focus ? "is-dim" : ""}`}>
              <b>{placed.index + 1}</b>
              <span>{placed.part.name}</span>
            </button>
          </Html>
        ))}
      <CameraControls
        ref={controls} makeDefault smoothTime={0.45} minAzimuthAngle={-0.75} maxAzimuthAngle={0.75} minPolarAngle={1} maxPolarAngle={1.56}
        minDistance={4} maxDistance={reach * 3.2}
      />
      <EffectComposer multisampling={0}>
        <N8AO aoRadius={1.1} intensity={2.6} distanceFalloff={0.6} quality="medium" />
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        <SMAA />
      </EffectComposer>
    </>
  );
}
