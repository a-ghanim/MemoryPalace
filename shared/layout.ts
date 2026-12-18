import { linksOf, mainTrip, type Link, type Part, type World, type Zone } from "./world";

/**
 * Works out where everything in a World goes. The AI says which place holds what; this decides
 * the exact positions, so parts never sit on top of each other and every pipe has a clear way
 * through. Units are metres in a dollhouse about 25 wide. x runs right, y up, z to the viewer.
 */

export interface Box { left: number; right: number; bottom: number; top: number }
export interface PlacedZone { zone: Zone; box: Box }
export interface PlacedPart {
  part: Part;
  index: number;
  /** Middle of the part's base. */
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PlacedLink {
  link: Link;
  index: number;
  /** Corners of the way it takes, in the plane of the model. */
  way: [x: number, y: number][];
  /** Each trip runs at its own depth, so crossing pipes pass in front of each other. */
  depth: number;
  /** Where it goes through a wall, and whether it is travelling sideways there. */
  holes: { x: number; y: number; sideways: boolean }[];
}
export interface Layout {
  zones: PlacedZone[];
  parts: PlacedPart[];
  links: PlacedLink[];
  width: number;
  height: number;
  /** True when things stand on floors, false when they float, as in a body. */
  gravity: boolean;
}

/** Thickness of the cut walls, and how far the model reaches from front to back. */
export const WALL = 0.5;
export const DEPTH = 4.4;

const WIDTH = { small: 1.7, medium: 2.5, large: 3.2 };
const HEIGHT = { small: 1.5, medium: 2.2, large: 2.9 };
const GAP = 1;

/** The width a part needs: its own, or that of its name on up to two lines. */
function slot(part: Part) {
  const words = part.name.split(" ");
  const longest = Math.max(...words.map((word) => word.length), Math.ceil(part.name.length / 2) + 1);
  return Math.max(WIDTH[part.size], Math.min(longest, part.name.length) * 0.2 + 0.9);
}
const CELL = 0.5;

interface Shelf { items: Part[]; width: number; height: number }

/** Puts a zone's parts on one, two or three shelves, in the order things reach them. */
function shelve(parts: Part[], gravity: boolean, order: Map<string, number>, wide: boolean): Shelf[] {
  const byX = (a: Part, b: Part) => a.x - b.x || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
  let rows: Part[][];
  if (gravity) {
    // Heavy things stand on the floor, whatever the AI said about "middle".
    const up = parts.filter((part) => part.level === "ceiling" || (part.level === "middle" && part.size === "small"));
    const down = parts.filter((part) => !up.includes(part));
    rows = [down, up];
  } else {
    rows = [parts.filter((p) => p.level === "floor"), parts.filter((p) => p.level === "middle"), parts.filter((p) => p.level === "ceiling")];
    if (rows.filter((row) => row.length).length === 1 && parts.length > 2 && !wide) {
      const sorted = [...parts].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      const half = Math.ceil(sorted.length / 2);
      rows = [sorted.slice(half), sorted.slice(0, half)];
    }
  }
  return rows
    .filter((row) => row.length)
    .map((row) => ({
      items: row.sort(byX),
      width: row.reduce((sum, part) => sum + slot(part) + GAP, GAP),
      height: Math.max(...row.map((part) => HEIGHT[part.size])),
    }));
}

/** Widens columns (or rows) until everything that spans them fits. */
function stretch(count: number, least: number, spans: { from: number; size: number; need: number }[]) {
  const sizes = Array.from({ length: count }, () => least);
  for (const { from, size, need } of [...spans].sort((a, b) => a.size - b.size)) {
    const has = sizes.slice(from, from + size).reduce((sum, n) => sum + n, 0);
    if (has < need) for (let i = from; i < from + size; i++) sizes[i] += (need - has) / size;
  }
  return sizes;
}

export function layOut(world: World): Layout {
  const gravity = world.setting !== "body" && world.setting !== "cell" && world.setting !== "space";
  const order = new Map(world.tour.map((id, i) => [id, i]));

  // Leave out empty rows and columns, so a gap in the AI's table isn't a hole in the model.
  const used = (from: "row" | "col", span: "rows" | "cols") =>
    [...new Set(world.zones.flatMap((zone) => Array.from({ length: zone[span] }, (_, i) => zone[from] + i)))].sort((a, b) => a - b);
  const rowIds = used("row", "rows");
  const colIds = used("col", "cols");
  const grid = world.zones.map((zone) => ({
    zone,
    row: rowIds.indexOf(zone.row),
    col: colIds.indexOf(zone.col),
    shelves: shelve(world.parts.filter((part) => part.zone === zone.id), gravity, order, zone.cols > zone.rows),
  }));

  const columns = stretch(colIds.length, 3.4, grid.map(({ zone, col, shelves }) => ({
    from: col, size: zone.cols, need: Math.max(3.4, ...shelves.map((shelf) => shelf.width)) + WALL,
  })));
  const rows = stretch(rowIds.length, 2.6, grid.map(({ zone, row, shelves }) => ({
    from: row, size: zone.rows, need: shelves.reduce((sum, shelf) => sum + shelf.height + 1.1, 0.35) + WALL,
  })));
  const width = columns.reduce((a, b) => a + b, 0);
  const height = rows.reduce((a, b) => a + b, 0);
  const sum = (list: number[], to: number) => list.slice(0, to).reduce((a, b) => a + b, 0);

  const zones: PlacedZone[] = [];
  const parts: PlacedPart[] = [];
  for (const { zone, row, col, shelves } of grid) {
    const box = {
      left: sum(columns, col) - width / 2,
      right: sum(columns, col + zone.cols) - width / 2,
      top: height - sum(rows, row),
      bottom: height - sum(rows, row + zone.rows),
    };
    zones.push({ zone, box });

    const inside = { left: box.left + WALL / 2, right: box.right - WALL / 2, bottom: box.bottom + WALL / 2, top: box.top - WALL / 2 };
    const spare = inside.top - inside.bottom - shelves.reduce((total, shelf) => total + shelf.height, 0);
    let y = inside.bottom + (gravity ? 0 : spare / (shelves.length + 1));
    shelves.forEach((shelf, s) => {
      const onFloor = gravity && s === 0 && shelf.items.some((part) => !(part.level === "ceiling" || (part.level === "middle" && part.size === "small")));
      if (gravity && !onFloor) y = inside.top - shelf.height - Math.min(0.75, spare * 0.3);
      const free = inside.right - inside.left - shelf.items.reduce((total, part) => total + slot(part), 0);
      let x = inside.left + free / (shelf.items.length + 1);
      for (const part of shelf.items) {
        const [w, h] = [WIDTH[part.size], HEIGHT[part.size]];
        parts.push({ part, index: world.parts.indexOf(part), x: x + slot(part) / 2, y: onFloor ? y : y + (shelf.height - h) / 2, width: w, height: h });
        x += slot(part) + free / (shelf.items.length + 1);
      }
      y += shelf.height + (gravity ? 0 : spare / (shelves.length + 1));
    });
  }

  return { zones, parts, links: route(linksOf(world), parts, zones, width, height, mainTrip(world)), width, height, gravity };
}

/** Finds each connection a way that bends little, keeps off other parts and avoids other pipes. */
function route(links: Link[], parts: PlacedPart[], zones: PlacedZone[], width: number, height: number, main: number): PlacedLink[] {
  const margin = 2;
  const across = Math.ceil((width + margin * 2) / CELL);
  const up = Math.ceil((height + margin * 2) / CELL);
  const at = (cx: number, cy: number) => cy * across + cx;
  const toX = (cx: number) => (cx + 0.5) * CELL - width / 2 - margin;
  const toY = (cy: number) => (cy + 0.5) * CELL - margin;
  const cellX = (x: number) => Math.min(across - 1, Math.max(0, Math.floor((x + width / 2 + margin) / CELL)));
  const cellY = (y: number) => Math.min(up - 1, Math.max(0, Math.floor((y + margin) / CELL)));

  const owner = new Int16Array(across * up).fill(-1);
  const room = new Int16Array(across * up).fill(-1);
  const wall = new Uint8Array(across * up); // 1 upright, 2 level
  const outside = new Uint8Array(across * up).fill(1);
  zones.forEach(({ zone, box }, z) => {
    for (let cy = cellY(box.bottom + 0.01); cy <= cellY(box.top - 0.01); cy++) {
      for (let cx = cellX(box.left + 0.01); cx <= cellX(box.right - 0.01); cx++) {
        outside[at(cx, cy)] = 0;
        room[at(cx, cy)] = z;
        if (zone.outdoors) continue;
        if (Math.abs(toX(cx) - box.left) < CELL * 0.6 || Math.abs(toX(cx) - box.right) < CELL * 0.6) wall[at(cx, cy)] |= 1;
        if (Math.abs(toY(cy) - box.bottom) < CELL * 0.6 || Math.abs(toY(cy) - box.top) < CELL * 0.6) wall[at(cx, cy)] |= 2;
      }
    }
  });
  const roomOf = (part: PlacedPart) => zones.findIndex(({ zone }) => zone.id === part.part.zone);
  parts.forEach((part, i) => {
    for (let cy = cellY(part.y); cy <= cellY(part.y + part.height - 0.01); cy++) {
      for (let cx = cellX(part.x - part.width / 2); cx <= cellX(part.x + part.width / 2 - 0.01); cx++) owner[at(cx, cy)] = i;
    }
  });

  const busy = new Float32Array(across * up);
  const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const loops = [...new Set(links.map((link) => link.loop))];

  const find = (from: number, to: number): [number, number][] => {
    const [a, b] = [parts[from], parts[to]];
    const ends = [roomOf(a), roomOf(b)];
    const start = at(cellX(a.x), cellY(a.y + a.height * 0.5));
    const goal = at(cellX(b.x), cellY(b.y + b.height * 0.5));
    const [gx, gy] = [goal % across, Math.floor(goal / across)];
    const cost = new Float32Array(across * up * 4).fill(Infinity);
    const before = new Int32Array(across * up * 4).fill(-1);
    const queue: [number, number][] = STEPS.map((_, d) => [0, start * 4 + d]);
    for (const [, state] of queue) cost[state] = 0;
    let end = -1;
    while (queue.length) {
      let best = 0;
      for (let i = 1; i < queue.length; i++) if (queue[i][0] < queue[best][0]) best = i;
      const [, state] = queue[best];
      queue[best] = queue[queue.length - 1];
      queue.pop();
      const cell = state >> 2;
      const facing = state & 3;
      if (cell === goal) { end = state; break; }
      const [cx, cy] = [cell % across, Math.floor(cell / across)];
      STEPS.forEach(([dx, dy], d) => {
        const [nx, ny] = [cx + dx, cy + dy];
        if (nx < 0 || ny < 0 || nx >= across || ny >= up) return;
        const next = at(nx, ny);
        let price = 1 + busy[next];
        if (cell !== start && d !== facing) price += 3.2;
        if (owner[next] >= 0 && owner[next] !== from && owner[next] !== to) price += 14;
        // A pipe that cuts through a room it has nothing to do with reads as a step of the trip.
        if (room[next] >= 0 && !ends.includes(room[next])) price += 7;
        if (outside[next]) price += toY(ny) < 0.25 ? 1e6 : 3.5;
        // Going through a wall is fine. Running along inside one hides the pipe.
        if ((wall[next] & 1 && dx === 0) || (wall[next] & 2 && dy === 0)) price += 90;
        const total = cost[state] + price;
        const key = next * 4 + d;
        if (total < cost[key]) {
          cost[key] = total;
          before[key] = state;
          queue.push([total + Math.abs(nx - gx) + Math.abs(ny - gy), key]);
        }
      });
    }
    const cells: number[] = [];
    for (let state = end; state >= 0; state = before[state]) cells.push(state >> 2);
    cells.reverse();
    for (const cell of cells) {
      if (owner[cell] === from || owner[cell] === to) continue;
      busy[cell] += 6;
      const [cx, cy] = [cell % across, Math.floor(cell / across)];
      for (const [dx, dy] of STEPS) if (cx + dx >= 0 && cy + dy >= 0 && cx + dx < across && cy + dy < up) busy[at(cx + dx, cy + dy)] += 1.5;
    }
    return cells.map((cell) => [toX(cell % across), toY(Math.floor(cell / across))]);
  };

  const order = links.map((link, index) => ({ link, index })).sort((a, b) => Number(b.link.loops.includes(main)) - Number(a.link.loops.includes(main)) || a.index - b.index);
  const placed = order.map(({ link, index }): PlacedLink => {
    const from = parts.findIndex((p) => p.part.id === link.from);
    const to = parts.findIndex((p) => p.part.id === link.to);
    const cells = find(from, to);
    const holes: PlacedLink["holes"] = [];
    cells.forEach(([x, y], i) => {
      const [px, py] = cells[i - 1] ?? [x, y];
      const mark = wall[at(cellX(x), cellY(y))];
      const sideways = y === py;
      if ((sideways && mark & 1) || (!sideways && mark & 2)) {
        const last = holes[holes.length - 1];
        if (!last || Math.hypot(last.x - x, last.y - y) > CELL * 1.5) holes.push({ x, y, sideways });
      }
      void px;
    });
    // Only the corners matter.
    const way = cells.filter(([x, y], i) => {
      const [a, b] = [cells[i - 1], cells[i + 1]];
      return !a || !b || !((a[0] === x && b[0] === x) || (a[1] === y && b[1] === y));
    });
    return { link, index, way, depth: -1.15 + loops.indexOf(link.loop) * 0.62, holes };
  });
  return placed.sort((a, b) => a.index - b.index);
}
