import type { MemoryNode, Room } from "@/lib/stores/useMemoryPalace";

type Point = readonly [x: number, z: number];

const DISTANCE = 4.6;
/** Rooms have walls 7 units from their centre. */
const ROOM_REACH = 6;

function distanceToSegment([px, pz]: Point, [ax, az]: Point, [bx, bz]: Point) {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

/**
 * Where to stand to look at a memory: inside its room, with no other memory in the way and
 * as close as possible to the far side of the room, so the memory has the wall behind it.
 */
export function viewpointFor(node: MemoryNode, rooms: Room[], nodes: MemoryNode[]): [number, number, number] {
  const [nodeX, , nodeZ] = node.position;
  const [roomX, , roomZ] = rooms[node.roomIndex]?.position ?? [0, 0, 0];
  const others = nodes.filter((other) => other.id !== node.id && other.roomIndex === node.roomIndex);

  let best: Point = [nodeX, nodeZ + DISTANCE];
  let bestScore = -Infinity;
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    const spot: Point = [nodeX + Math.cos(angle) * DISTANCE, nodeZ + Math.sin(angle) * DISTANCE];
    const fromCentre = Math.hypot(spot[0] - roomX, spot[1] - roomZ);
    const clearance = Math.min(
      2.5,
      ...others.map((other) => distanceToSegment([other.position[0], other.position[2]], spot, [nodeX, nodeZ])),
    );
    const score = clearance * 3 - fromCentre * 0.5 - Math.max(0, fromCentre - ROOM_REACH) * 10;
    if (score > bestScore) {
      best = spot;
      bestScore = score;
    }
  }
  return [best[0], 2.6, best[1]];
}

/** True when something of this size at (x, z) would hide a memory or stand where a visitor stands. */
export function blocksView(x: number, z: number, size: number, rooms: Room[], nodes: MemoryNode[]) {
  return nodes.some((node) => {
    const [viewX, , viewZ] = viewpointFor(node, rooms, nodes);
    return distanceToSegment([x, z], [viewX, viewZ], [node.position[0], node.position[2]]) < size + 0.9;
  });
}
