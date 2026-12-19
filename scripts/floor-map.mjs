// node scripts/floor-map.mjs client/public/sample/flat.spz client/src/loci/flatFloor.ts
//
// Works out where you can walk in a room built by World Labs Atlas (SPZ v2, Y up, floor near 0),
// and writes it as a grid of 10 cm cells seen from above. A cell is walkable when there is floor
// under it, nothing tall stands within about 40 cm of it, nothing low (a sofa, a table) stands in
// it, and it can be reached from the door. The camera's own spot has no floor in the scan (it
// can't see straight down), so the metre round the door counts as floor.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const [src, out] = process.argv.slice(2);
const door = { x: 0, z: -1 };
const C = 0.1, X0 = -4.5, X1 = 4.5, Z0 = -8, Z1 = 2.5;
const W = Math.round((X1 - X0) / C), H = Math.round((Z1 - Z0) / C);
// Thresholds: opaque splats per cell for a tall thing (eye height, 1 to 1.9 m), a low thing (0.3 to 1 m),
// and floor (within 12 cm of 0) summed over the cell and its neighbours. Tall things keep you 4 cells off: nearer, a wall fills the view as a blur.
const TALL = 40, LOW = 80, FLOOR = 10, CLEAR = 4;

const raw = gunzipSync(readFileSync(src));
const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
if (v.getUint32(0, true) !== 0x5053474e || v.getUint32(4, true) !== 2) throw new Error("expected SPZ v2");
const n = v.getUint32(8, true), frac = raw[13];
const alphaAt = 16 + n * 9;
const coord = (i, k) => {
  const o = 16 + i * 9 + k * 3;
  let x = raw[o] | (raw[o + 1] << 8) | (raw[o + 2] << 16);
  if (x & 0x800000) x |= ~0xffffff;
  return x / (1 << frac);
};

const tall = new Uint32Array(W * H), low = new Uint32Array(W * H), floor = new Uint32Array(W * H);
for (let i = 0; i < n; i++) {
  if (raw[alphaAt + i] < 100) continue;
  const cx = Math.floor((coord(i, 0) - X0) / C), cz = Math.floor((coord(i, 2) - Z0) / C);
  if (cx < 0 || cz < 0 || cx >= W || cz >= H) continue;
  const y = coord(i, 1), k = cz * W + cx;
  if (y >= 1 && y < 1.9) tall[k]++;
  else if (y >= 0.3 && y < 1) low[k]++;
  else if (y > -0.12 && y < 0.12) floor[k]++;
}

const blocked = new Uint8Array(W * H);
const block = (counts, least, reach) => {
  for (let z = 0; z < H; z++)
    for (let x = 0; x < W; x++) {
      if (counts[z * W + x] < least) continue;
      for (let dz = -reach; dz <= reach; dz++)
        for (let dx = -reach; dx <= reach; dx++) {
          const [a, b] = [x + dx, z + dz];
          if (dx * dx + dz * dz <= reach * reach + 1 && a >= 0 && b >= 0 && a < W && b < H) blocked[b * W + a] = 1;
        }
    }
};
block(tall, TALL, CLEAR);
block(low, LOW, 0);

const hasFloor = (x, z) => {
  if (Math.hypot(X0 + (x + 0.5) * C - door.x, Z0 + (z + 0.5) * C - door.z) < 0.9) return true;
  let sum = 0;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const [a, b] = [x + dx, z + dz];
      if (a >= 0 && b >= 0 && a < W && b < H) sum += floor[b * W + a];
    }
  return sum >= FLOOR;
};

const ok = new Uint8Array(W * H);
const start = [Math.floor((door.x - X0) / C), Math.floor((door.z - Z0) / C)];
ok[start[1] * W + start[0]] = 1;
for (const queue = [start]; queue.length; ) {
  const [x, z] = queue.pop();
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const [a, b] = [x + dx, z + dz];
    const k = b * W + a;
    if (a < 0 || b < 0 || a >= W || b >= H || ok[k] || blocked[k] || !hasFloor(a, b)) continue;
    ok[k] = 1;
    queue.push([a, b]);
  }
}

const bits = Buffer.alloc(Math.ceil((W * H) / 8));
let count = 0;
ok.forEach((on, k) => on && (count++, (bits[k >> 3] |= 1 << (k & 7))));
writeFileSync(
  out,
  `// Made by scripts/floor-map.mjs from ${src.split("/").pop()}; run it again if the room changes.\n` +
    `// Where you can walk in the sunny flat: ${count / 100} m² of 10 cm cells, a bit per cell, row by row from the far corner.\n` +
    `import type { FloorMap } from "./floor";\n\n` +
    `export const FLAT_FLOOR: FloorMap = { x0: ${X0}, z0: ${Z0}, cell: ${C}, w: ${W}, h: ${H}, bits: "${bits.toString("base64")}" };\n`,
);
console.log(out, count / 100, "m²");
