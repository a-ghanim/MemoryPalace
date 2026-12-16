import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useMultiplayer, type RemotePlayer } from "@/lib/hooks/useMultiplayer";
import { Billboard, Text } from "@react-three/drei";
import labelFont from "@fontsource/inter/files/inter-latin-600-normal.woff?url";
import { useNavState } from "./KeyboardNavigation";

const SEND_EVERY_MS = 100;

function RemotePlayerMesh({ player }: { player: RemotePlayer }) {
  const groupRef = useRef<THREE.Group>(null);
  const targetPosition = useRef(new THREE.Vector3(...player.position));
  const targetRotation = useRef(player.rotation);

  useFrame(() => {
    if (!groupRef.current) return;

    targetPosition.current.set(player.position[0], 0.8, player.position[2]);
    targetRotation.current = player.rotation;

    groupRef.current.position.lerp(targetPosition.current, 0.1);
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetRotation.current,
      0.1
    );
  });

  return (
    <group ref={groupRef} position={[player.position[0], 0.8, player.position[2]]}>
      <mesh castShadow>
        <capsuleGeometry args={[0.3, 1, 4, 8]} />
        <meshStandardMaterial
          color={player.color}
          emissive={player.color}
          emissiveIntensity={0.2}
        />
      </mesh>
      
      <mesh position={[0, 0.8, 0]}>
        <sphereGeometry args={[0.25, 16, 16]} />
        <meshStandardMaterial
          color={player.color}
          emissive={player.color}
          emissiveIntensity={0.3}
        />
      </mesh>
      
      <Billboard position={[0, 1.5, 0]}>
      <Text
        font={labelFont}
        fontSize={0.2}
        color="white"
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.02}
        outlineColor="black"
      >
        {player.name}
      </Text>
      </Billboard>
    </group>
  );
}

export default function RemotePlayers() {
  const remotePlayers = useMultiplayer((state) => state.remotePlayers);
  const roomId = useMultiplayer((state) => state.roomId);

  useEffect(() => {
    if (!roomId) return;
    let last = "";
    const timer = setInterval(() => {
      const { position, rotation } = useNavState.getState();
      const now = JSON.stringify([...position, rotation].map((n) => n.toFixed(2)));
      if (now === last) return;
      last = now;
      useMultiplayer.getState().sendPosition(position, rotation);
    }, SEND_EVERY_MS);
    return () => clearInterval(timer);
  }, [roomId]);

  return (
    <group>
      {remotePlayers.map((player) => (
        <RemotePlayerMesh key={player.id} player={player} />
      ))}
    </group>
  );
}
