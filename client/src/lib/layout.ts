import type { LayoutAlgorithm, Room } from "./stores/useMemoryPalace";

const ROOM_SPACING = 18;

export function roomPosition(layout: LayoutAlgorithm, i: number, count: number): [number, number, number] {
  switch (layout) {
    case "linear":
      return [(i - (count - 1) / 2) * ROOM_SPACING, 0, 0];
    case "spiral": {
      const angle = i * (Math.PI * 0.75) - Math.PI / 4;
      const radius = 14 + i * 5;
      return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
    }
    case "grid": {
      const columns = Math.ceil(Math.sqrt(count));
      const rows = Math.ceil(count / columns);
      const column = i % columns;
      const row = Math.floor(i / columns);
      return [(column - (columns - 1) / 2) * ROOM_SPACING, 0, (row - (rows - 1) / 2) * ROOM_SPACING];
    }
    case "random": {
      const angle = ((i * 137.5) % 360) * (Math.PI / 180);
      const radius = 15 + ((i * 7) % 12);
      return [Math.cos(angle) * radius, 0, Math.sin(angle) * radius];
    }
    case "circular": {
      const angle = (i / count) * Math.PI * 2;
      return [Math.cos(angle) * ROOM_SPACING, 0, Math.sin(angle) * ROOM_SPACING];
    }
  }
}

type ProceduralLayoutFn = (
  nodeCount: number,
  roomCount: number,
  rooms: Room[]
) => [number, number, number][];

export function getSequentialRoomAssignments(nodeCount: number, roomCount: number): { roomIndex: number; localIndex: number }[] {
  const assignments: { roomIndex: number; localIndex: number }[] = [];
  const baseNodesPerRoom = Math.floor(nodeCount / roomCount);
  const extraNodes = nodeCount % roomCount;
  
  let nodeIdx = 0;
  for (let roomIdx = 0; roomIdx < roomCount; roomIdx++) {
    const nodesInThisRoom = baseNodesPerRoom + (roomIdx < extraNodes ? 1 : 0);
    for (let localIdx = 0; localIdx < nodesInThisRoom; localIdx++) {
      assignments.push({ roomIndex: roomIdx, localIndex: localIdx });
      nodeIdx++;
    }
  }
  
  return assignments;
}

export const layoutAlgorithms: Record<LayoutAlgorithm, ProceduralLayoutFn> = {
  circular: (nodeCount, roomCount, rooms) => {
    const positions: [number, number, number][] = [];
    const assignments = getSequentialRoomAssignments(nodeCount, roomCount);
    const roomCounts = new Map<number, number>();
    assignments.forEach(a => roomCounts.set(a.roomIndex, (roomCounts.get(a.roomIndex) || 0) + 1));
    
    for (let i = 0; i < nodeCount; i++) {
      const { roomIndex, localIndex } = assignments[i];
      const room = rooms[roomIndex];
      const totalInRoom = roomCounts.get(roomIndex) || 1;
      const angleStep = (Math.PI * 1.2) / Math.max(totalInRoom - 1, 1);
      const localAngle = -Math.PI * 0.6 + localIndex * angleStep;
      const localRadius = 4;
      positions.push([
        room.position[0] + Math.cos(localAngle) * localRadius,
        1.5,
        room.position[2] + Math.sin(localAngle) * localRadius,
      ]);
    }
    return positions;
  },
  
  linear: (nodeCount, roomCount, rooms) => {
    const positions: [number, number, number][] = [];
    const assignments = getSequentialRoomAssignments(nodeCount, roomCount);
    const roomCounts = new Map<number, number>();
    assignments.forEach(a => roomCounts.set(a.roomIndex, (roomCounts.get(a.roomIndex) || 0) + 1));
    
    for (let i = 0; i < nodeCount; i++) {
      const { roomIndex, localIndex } = assignments[i];
      const room = rooms[roomIndex];
      const totalInRoom = roomCounts.get(roomIndex) || 1;
      const spacing = 3;
      const startOffset = -((totalInRoom - 1) * spacing) / 2;
      positions.push([
        room.position[0] + startOffset + localIndex * spacing,
        1.5,
        room.position[2],
      ]);
    }
    return positions;
  },
  
  spiral: (nodeCount, roomCount, rooms) => {
    const positions: [number, number, number][] = [];
    const assignments = getSequentialRoomAssignments(nodeCount, roomCount);
    
    for (let i = 0; i < nodeCount; i++) {
      const { roomIndex, localIndex } = assignments[i];
      const room = rooms[roomIndex];
      const spiralAngle = localIndex * 1.0;
      const spiralRadius = 2 + localIndex * 0.8;
      positions.push([
        room.position[0] + Math.cos(spiralAngle) * spiralRadius,
        1.5,
        room.position[2] + Math.sin(spiralAngle) * spiralRadius,
      ]);
    }
    return positions;
  },
  
  grid: (nodeCount, roomCount, rooms) => {
    const positions: [number, number, number][] = [];
    const assignments = getSequentialRoomAssignments(nodeCount, roomCount);
    
    for (let i = 0; i < nodeCount; i++) {
      const { roomIndex, localIndex } = assignments[i];
      const room = rooms[roomIndex];
      const gridSize = 3;
      const row = Math.floor(localIndex / gridSize);
      const col = localIndex % gridSize;
      positions.push([
        room.position[0] + (col - 1) * 3,
        1.5,
        room.position[2] + (row - 1) * 3,
      ]);
    }
    return positions;
  },
  
  random: (nodeCount, roomCount, rooms) => {
    const positions: [number, number, number][] = [];
    const assignments = getSequentialRoomAssignments(nodeCount, roomCount);
    const seed = nodeCount * 1000 + roomCount;
    const seededRandom = (s: number) => {
      const x = Math.sin(s) * 10000;
      return x - Math.floor(x);
    };
    
    for (let i = 0; i < nodeCount; i++) {
      const { roomIndex, localIndex } = assignments[i];
      const room = rooms[roomIndex];
      const randX = (seededRandom(seed + roomIndex * 100 + localIndex * 2) - 0.5) * 6;
      const randZ = (seededRandom(seed + roomIndex * 100 + localIndex * 2 + 1) - 0.5) * 6;
      positions.push([
        room.position[0] + randX,
        1.5,
        room.position[2] + randZ,
      ]);
    }
    return positions;
  },
};
