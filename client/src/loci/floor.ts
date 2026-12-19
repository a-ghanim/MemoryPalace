/**
 * Where you can walk in a room: a grid of cells seen from above, made from the room's own splats by
 * scripts/floor-map.mjs. A cell is free when there is floor under it and nothing in the way.
 */
export interface FloorMap {
  /** The far corner of the grid in the room's x and z, in metres. */
  x0: number;
  z0: number;
  cell: number;
  w: number;
  h: number;
  /** One bit per cell, row by row; set where you can stand. */
  bits: string;
}

type Point = { x: number; z: number };

export class Floor {
  private open: Uint8Array;

  constructor(private map: FloorMap) {
    const bytes = Uint8Array.from(atob(map.bits), (c) => c.charCodeAt(0));
    this.open = new Uint8Array(map.w * map.h);
    for (let k = 0; k < this.open.length; k++) this.open[k] = (bytes[k >> 3] >> (k & 7)) & 1;
  }

  private cellOf(p: Point): [number, number] {
    return [Math.floor((p.x - this.map.x0) / this.map.cell), Math.floor((p.z - this.map.z0) / this.map.cell)];
  }

  private centre(x: number, z: number): Point {
    return { x: this.map.x0 + (x + 0.5) * this.map.cell, z: this.map.z0 + (z + 0.5) * this.map.cell };
  }

  private openAt(x: number, z: number) {
    return x >= 0 && z >= 0 && x < this.map.w && z < this.map.h && this.open[z * this.map.w + x] === 1;
  }

  free(p: Point) {
    return this.openAt(...this.cellOf(p));
  }

  /** The free cell nearest to a point, by a widening search; null if none is within `within` metres. */
  nearest(p: Point, within = 3): Point | null {
    const [cx, cz] = this.cellOf(p);
    const most = Math.ceil(within / this.map.cell);
    for (let r = 0; r <= most; r++) {
      let best: Point | null = null;
      let bestD = Infinity;
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r || !this.openAt(cx + dx, cz + dz)) continue;
          const c = this.centre(cx + dx, cz + dz);
          const d = Math.hypot(c.x - p.x, c.z - p.z);
          if (d < bestD) [best, bestD] = [c, d];
        }
      if (best) return best;
    }
    return null;
  }

  /** How far a point is from free floor: 0 on it. */
  offBy(p: Point): number {
    if (this.free(p)) return 0;
    const home = this.nearest(p, 6);
    return home ? Math.hypot(home.x - p.x, home.z - p.z) : Infinity;
  }

  /**
   * A step by (dx, dz) from `p`, sliding along whatever is in the way. `slack` lets you stand that
   * far off the free floor: a stop can stand a little off it (eye-high over the sofa), and from
   * there you can go anywhere that takes you no further off.
   */
  step(p: Point, dx: number, dz: number, slack = 0): Point {
    const ok = (q: Point) => this.free(q) || (slack > 0 && this.offBy(q) <= slack + 0.02);
    const to = { x: p.x + dx, z: p.z + dz };
    if (ok(to)) return to;
    if (ok({ x: to.x, z: p.z })) return { x: to.x, z: p.z };
    if (ok({ x: p.x, z: to.z })) return { x: p.x, z: to.z };
    return p;
  }

  /**
   * A way from `a` to the free floor nearest `b`, round whatever is in the way: corners only, the
   * first being where you stand. Null when there is no free floor near `b`.
   */
  route(a: Point, b: Point): Point[] | null {
    const goal = this.nearest(b);
    const begin = this.free(a) ? a : this.nearest(a, 6);
    if (!goal || !begin) return null;
    const { w, h } = this.map;
    const [sx, sz] = this.cellOf(begin);
    const [gx, gz] = this.cellOf(goal);
    const came = new Int32Array(w * h).fill(-1);
    const start = sz * w + sx;
    came[start] = start;
    const queue = new Int32Array(w * h);
    let [head, tail] = [0, 0];
    queue[tail++] = start;
    const end = gz * w + gx;
    while (head < tail && came[end] < 0) {
      const k = queue[head++];
      const [x, z] = [k % w, Math.floor(k / w)];
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [nx, nz] = [x + dx, z + dz];
        // A diagonal step must not cut the corner of a blocked cell.
        if (!this.openAt(nx, nz) || (dx && dz && !(this.openAt(x + dx, z) && this.openAt(x, z + dz)))) continue;
        const next = nz * w + nx;
        if (came[next] >= 0) continue;
        came[next] = k;
        queue[tail++] = next;
      }
    }
    if (came[end] < 0) return null;
    const cells: Point[] = [];
    for (let k = end; ; k = came[k]) {
      cells.push(this.centre(k % w, Math.floor(k / w)));
      if (k === start) break;
    }
    cells.reverse();
    cells[0] = begin;
    cells[cells.length - 1] = goal;
    // Keep only the corners: skip ahead while the straight line stays on free floor.
    const corners: Point[] = [a];
    if (begin !== a) corners.push(begin);
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !this.clear(cells[i], cells[j])) j--;
      corners.push(cells[j]);
      i = j;
    }
    return corners;
  }

  /** Whether the straight line between two points stays on free floor. */
  private clear(a: Point, b: Point) {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.map.cell / 3));
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      if (!this.free({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })) return false;
    }
    return true;
  }
}
