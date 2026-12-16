import { useEffect, useRef } from "react";
import { useThree, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useMemoryPalace } from "@/lib/stores/useMemoryPalace";
import { create } from "zustand";
import { viewpointFor } from "@/lib/viewpoint";

const OVERVIEW: [number, number, number] = [0, 28, 34];

interface NavState {
  currentNodeIndex: number;
  position: [number, number, number];
  targetPosition: [number, number, number];
  rotation: number;
  freeNavigation: boolean;
  hideUI: boolean;
  setPosition: (pos: [number, number, number]) => void;
  setTargetPosition: (pos: [number, number, number]) => void;
  setRotation: (rot: number) => void;
  goTo: (index: number) => void;
  toggleFreeNavigation: () => void;
  toggleHideUI: () => void;
}

export const useNavState = create<NavState>((set) => ({
  currentNodeIndex: 0,
  position: [0, 4, 15],
  targetPosition: [0, 4, 15],
  rotation: 0,
  freeNavigation: false,
  hideUI: false,
  setPosition: (pos) => set({ position: pos }),
  setTargetPosition: (pos) => set({ targetPosition: pos }),
  setRotation: (rot) => set({ rotation: rot }),
  goTo: (index) => {
    const { nodes, rooms, selectNode } = useMemoryPalace.getState();
    const node = nodes[index];
    if (!node) return;
    set({ currentNodeIndex: index, targetPosition: viewpointFor(node, rooms, nodes), freeNavigation: false });
    selectNode(node.id);
  },
  toggleFreeNavigation: () => set((state) => ({ freeNavigation: !state.freeNavigation })),
  toggleHideUI: () => set((state) => ({ hideUI: !state.hideUI })),
}));

export default function KeyboardNavigation() {
  const { camera } = useThree();
  const nodes = useMemoryPalace((state) => state.nodes);
  const rooms = useMemoryPalace((state) => state.rooms);
  const selectNode = useMemoryPalace((state) => state.selectNode);
  const selectedNodeId = useMemoryPalace((state) => state.selectedNodeId);
  
  const currentNodeIndex = useNavState((s) => s.currentNodeIndex);
  const goTo = useNavState((s) => s.goTo);
  const targetPosition = useNavState((s) => s.targetPosition);
  const setTargetPosition = useNavState((s) => s.setTargetPosition);
  const setPosition = useNavState((s) => s.setPosition);
  const setRotation = useNavState((s) => s.setRotation);
  const freeNavigation = useNavState((s) => s.freeNavigation);
  const toggleFreeNavigation = useNavState((s) => s.toggleFreeNavigation);
  const toggleHideUI = useNavState((s) => s.toggleHideUI);

  const currentPos = useRef(new THREE.Vector3(0, 4, 15));
  const lookAtTarget = useRef(new THREE.Vector3(0, 1, 0));
  const freeRotation = useRef({ x: 0, y: 0 });
  const velocity = useRef(new THREE.Vector3());
  const keysPressed = useRef<Set<string>>(new Set());

  useEffect(() => {
    camera.position.set(0, 4, 15);
    camera.lookAt(0, 1, 0);
  }, [camera]);

  // A palace opens at its first memory. Edits replace nodes but keep the rooms.
  const openedPalace = rooms[0]?.id;
  useEffect(() => {
    if (openedPalace) goTo(0);
  }, [openedPalace, goTo]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest("input, textarea, [role=dialog]")) return;
      keysPressed.current.add(e.key.toLowerCase());
      
      if (e.key === "h" || e.key === "H") {
        toggleHideUI();
        return;
      }
      
      if (e.key === "f" || e.key === "F") {
        toggleFreeNavigation();
        return;
      }
      
      if (freeNavigation) return;
      
      if (nodes.length === 0) return;

      let newIndex = currentNodeIndex;

      switch (e.key) {
        case "ArrowLeft":
        case "a":
        case "A":
          newIndex = currentNodeIndex <= 0 ? nodes.length - 1 : currentNodeIndex - 1;
          break;
        case "ArrowRight":
        case "d":
        case "D":
          newIndex = currentNodeIndex >= nodes.length - 1 ? 0 : currentNodeIndex + 1;
          break;
        case "ArrowUp":
        case "w":
        case "W":
          newIndex = Math.max(0, currentNodeIndex - 3);
          break;
        case "ArrowDown":
        case "s":
        case "S":
          newIndex = Math.min(nodes.length - 1, currentNodeIndex + 3);
          break;
        case "Home":
          newIndex = 0;
          break;
        case "End":
          newIndex = nodes.length - 1;
          break;
        case "Enter":
        case " ":
          if (target.closest("button")) return;
          e.preventDefault();
          goTo(currentNodeIndex);
          return;
        case "Escape":
          selectNode(null);
          setTargetPosition(OVERVIEW);
          return;
        default: {
          const number = /^[1-9]$/.test(e.key) ? Number(e.key) : 0;
          if (!number || number > nodes.length) return;
          newIndex = number - 1;
        }
      }

      if (newIndex !== currentNodeIndex || !useMemoryPalace.getState().selectedNodeId) goTo(newIndex);
    };
    
    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.key.toLowerCase());
    };
    
    const handleMouseMove = (e: MouseEvent) => {
      if (!freeNavigation) return;
      if (document.pointerLockElement) {
        freeRotation.current.y -= e.movementX * 0.002;
        freeRotation.current.x -= e.movementY * 0.002;
        freeRotation.current.x = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, freeRotation.current.x));
      }
    };
    
    const handleCanvasClick = (e: MouseEvent) => {
      const canvas = e.target as HTMLElement;
      if (freeNavigation && canvas.tagName === "CANVAS" && !document.pointerLockElement) {
        canvas.requestPointerLock();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("click", handleCanvasClick);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("click", handleCanvasClick);
    };
  }, [nodes, currentNodeIndex, goTo, setTargetPosition, selectNode, freeNavigation, toggleFreeNavigation, toggleHideUI]);

  // Free roam starts facing whatever you were looking at.
  useEffect(() => {
    if (!freeNavigation) return void document.exitPointerLock?.();
    const { x, y } = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    freeRotation.current = { x, y };
    velocity.current.set(0, 0, 0);
  }, [freeNavigation, camera]);

  useFrame((_, delta) => {
    // Speeds are per 60th of a second, whatever the screen's refresh rate.
    const ticks = Math.min(delta, 0.1) * 60;
    const ease = (perTick: number) => 1 - Math.pow(1 - perTick, ticks);

    if (freeNavigation) {
      const MOVE_SPEED = 0.02 * ticks;
      const FRICTION = Math.pow(0.85, ticks);
      
      const direction = new THREE.Vector3();
      if (keysPressed.current.has("w") || keysPressed.current.has("arrowup")) direction.z -= 1;
      if (keysPressed.current.has("s") || keysPressed.current.has("arrowdown")) direction.z += 1;
      if (keysPressed.current.has("a") || keysPressed.current.has("arrowleft")) direction.x -= 1;
      if (keysPressed.current.has("d") || keysPressed.current.has("arrowright")) direction.x += 1;
      
      direction.normalize();
      
      const forward = new THREE.Vector3(0, 0, -1);
      forward.applyQuaternion(camera.quaternion);
      forward.y = 0;
      forward.normalize();
      
      const right = new THREE.Vector3(1, 0, 0);
      right.applyQuaternion(camera.quaternion);
      right.y = 0;
      right.normalize();
      
      const moveVector = new THREE.Vector3();
      moveVector.addScaledVector(forward, -direction.z * MOVE_SPEED);
      moveVector.addScaledVector(right, direction.x * MOVE_SPEED);
      
      velocity.current.add(moveVector);
      velocity.current.multiplyScalar(FRICTION);
      
      currentPos.current.addScaledVector(velocity.current, ticks);
      currentPos.current.y = Math.max(1, Math.min(20, currentPos.current.y));
      
      camera.position.copy(currentPos.current);
      
      const euler = new THREE.Euler(freeRotation.current.x, freeRotation.current.y, 0, "YXZ");
      camera.quaternion.setFromEuler(euler);
      
      setPosition([currentPos.current.x, currentPos.current.y, currentPos.current.z]);
      
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      const rotation = Math.atan2(lookDir.x, lookDir.z);
      setRotation(rotation);
    } else {
      const target = new THREE.Vector3(targetPosition[0], targetPosition[1], targetPosition[2]);
      currentPos.current.lerp(target, ease(0.05));
      camera.position.copy(currentPos.current);

      if (selectedNodeId && nodes[currentNodeIndex]) {
        const node = nodes[currentNodeIndex];
        lookAtTarget.current.lerp(
          new THREE.Vector3(node.position[0], 1.3, node.position[2]),
          ease(0.08)
        );
      } else {
        lookAtTarget.current.lerp(new THREE.Vector3(0, 1, 0), ease(0.05));
      }
      
      camera.lookAt(lookAtTarget.current);
      setPosition([currentPos.current.x, currentPos.current.y, currentPos.current.z]);
      
      const lookDir = new THREE.Vector3();
      camera.getWorldDirection(lookDir);
      const rotation = Math.atan2(lookDir.x, lookDir.z);
      setRotation(rotation);
    }
  });

  return null;
}
