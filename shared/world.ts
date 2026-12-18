import { z } from "zod";

/**
 * A world is a subject you can look at, take apart and step into: its parts, where each one
 * really sits, and what runs between them. The AI describes one using only the words below,
 * and the client knows how to build each word, so any topic it can describe can be explored.
 */

export const SPACES = ["tube", "chamber", "cave", "corridor", "hall", "duct", "open"] as const;
export const SURFACES = [
  "flesh", "muscle", "membrane", "bone", "cell", "leaf",
  "rock", "earth", "sand", "ice", "water", "lava",
  "metal", "brick", "concrete", "wood", "plaster", "glass", "circuit", "fabric", "space",
] as const;
export const GATES = ["none", "valve", "door", "iris", "grate", "fan", "filter", "membrane", "arch", "beams", "ring"] as const;
export const TRAVELLERS = ["discs", "bubbles", "drops", "sparks", "streaks", "grains", "cubes", "sheets", "leaves", "people"] as const;
export const SHAPES = ["box", "ball", "tube", "cone", "ring", "dome"] as const;

const oneOf = <const T extends readonly [string, ...string[]]>(words: T, fallback: T[number]) =>
  z
    .unknown()
    .transform((value): T[number] => {
      const word = typeof value === "string" ? value.toLowerCase().trim() : "";
      return words.includes(word) ? word : fallback;
    });
const words = (max: number) => z.string().trim().transform((value) => value.slice(0, max));
const needed = (max: number) => words(max).pipe(z.string().min(1));
/** Accepts "#abc", "abcdef" and "#aabbccff" as well as the form that was asked for. */
const hex = (fallback: string) =>
  z.unknown().transform((value): string => {
    const digits = typeof value === "string" ? value.trim().match(/^#?([0-9a-fA-F]{3,8})$/)?.[1] : undefined;
    if (!digits) return fallback;
    return digits.length < 6 ? `#${[...digits.slice(0, 3)].map((d) => d + d).join("")}` : `#${digits.slice(0, 6)}`;
  });
const within = (min: number, max: number, fallback: number) =>
  z.coerce.number().finite().transform((n) => Math.min(max, Math.max(min, n))).catch(fallback);
/** Keeps the good entries of a list and drops the rest. */
const listOf = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z.array(z.unknown()).catch([]).transform((list) =>
    list.flatMap((entry) => {
      const parsed = item.safeParse(entry);
      return parsed.success ? [parsed.data as z.output<T>] : [];
    }).slice(0, max),
  );

/** Places that hold the parts: rooms of a house, layers of ground, regions of a body. */
export const SETTINGS = ["building", "ground", "body", "cell", "device", "landscape", "space"] as const;
export const LINKS = ["pipe", "duct", "vessel", "wire", "tunnel", "road", "river", "beam", "path", "belt"] as const;

/** A simple solid, written by the AI as "box x y z width height depth #color", to save words. */
const solid = z.string().transform((text, context) => {
  const match = text.trim().toLowerCase().replace(/,/g, " ").match(/^(\w+)((?:\s+-?[\d.]+){6})\s+(#[0-9a-f]{6})(\s+glow)?/);
  if (!match || !(SHAPES as readonly string[]).includes(match[1])) {
    context.addIssue({ code: "custom", message: "Not a solid" });
    return z.NEVER;
  }
  const [x, y, zed, w, h, d] = match[2].trim().split(/\s+/).map(Number);
  const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : 0));
  return {
    shape: match[1] as (typeof SHAPES)[number],
    at: [clamp(x, -1.5, 1.5), clamp(y, 0, 2.5), clamp(zed, -1.2, 1.2)] as [number, number, number],
    size: [clamp(w, 0.03, 3), clamp(h, 0.03, 3), clamp(d, 0.03, 2.4)] as [number, number, number],
    color: match[3],
    glow: Boolean(match[4]),
  };
});

export type Solid = z.output<typeof solid>;

/** Something really found in a space, built from solids the same way a part is. */
const thingSchema = z.object({
  name: needed(40),
  count: within(1, 6, 2).transform(Math.round),
  spot: oneOf(["floor", "wall", "ceiling", "air"], "floor"),
  size: oneOf(["small", "medium", "large"], "medium"),
  build: listOf(solid, 12),
}).refine((thing) => thing.build.length >= 3);

const insideSchema = z.object({
  space: oneOf(SPACES, "chamber"),
  size: oneOf(["small", "medium", "large"], "medium"),
  surface: oneOf(SURFACES, "rock"),
  light: hex("#ffe2b8"),
  notice: words(200).catch(""),
  things: listOf(thingSchema, 4),
});

const id = needed(40).transform((value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "_"));
const cell = (min: number, max: number) => within(min, max, min).transform(Math.round);

export const zoneSchema = z.object({
  id,
  name: needed(40),
  /** Place on the plan, counted from the top left, like cells in a table. */
  row: cell(0, 5),
  col: cell(0, 5),
  rows: cell(1, 6),
  cols: cell(1, 6),
  outdoors: z.boolean().catch(false),
  /** How high the place really is: 0 at ground level, below ground negative, upstairs or in the sky positive. */
  height: within(-3, 3, 0),
  surface: oneOf(SURFACES, "plaster"),
  color: hex("#d8cbb8"),
});

/** One trip through the system: each step names a part and what leaves it. */
export const loopSchema = z.object({
  name: needed(40),
  kind: oneOf(LINKS, "pipe"),
  returns: z.boolean().catch(false),
  steps: listOf(z.object({ part: id, name: z.string().transform((name) => name.replace(/\s*[([].*$/, "").trim().slice(0, 40)).catch(""), sends: words(60).catch(""), color: hex("#5aa9e6") }), 14),
}).transform((loop) => {
  // "a > b > c > a" is the loop a > b > c, and a step never leads to itself.
  const steps = loop.steps.filter((step, i) => step.part !== loop.steps[i - 1]?.part);
  const closed = steps.length > 2 && steps[0].part === steps[steps.length - 1].part;
  return { ...loop, returns: loop.returns || closed, steps: closed ? steps.slice(0, -1) : steps };
});

/** First: what travels through the system, and in what order. This is what gets fact-checked. */
export const tripsSchema = z.object({
  title: needed(60),
  idea: words(300).catch(""),
  traveller: oneOf(TRAVELLERS, "sparks"),
  pulse: z.boolean().catch(false),
  /** The part the whole system exists for: the person, room, organ or place it serves. */
  serves: z.string().transform((value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "_")).catch(""),
  loops: listOf(loopSchema, 5),
});
export type Trips = z.output<typeof tripsSchema>;

/** Second: where each part really sits. */
export const placesSchema = z.object({
  setting: oneOf(SETTINGS, "device"),
  zones: listOf(zoneSchema, 9),
  parts: listOf(
    z.object({
      id,
      zone: id,
      /** Across its zone, 0 is the left edge and 100 the right. */
      x: within(0, 100, 50),
      level: oneOf(["floor", "middle", "ceiling"], "floor"),
      size: oneOf(["small", "medium", "large"], "medium"),
    }),
    20,
  ),
});
export type Places = z.output<typeof placesSchema>;

/** Alongside: what a learner reads, sees and can step into at one part. */
export const detailSchema = z.object({
  id,
  does: needed(400),
  picture: words(400).catch(""),
  color: hex("#c9c2b6"),
  hollow: z.boolean().catch(false),
  build: listOf(solid, 14),
  inside: insideSchema.nullable().catch(null),
});
export type Detail = z.output<typeof detailSchema>;

export interface Link {
  from: string;
  to: string;
  kind: (typeof LINKS)[number];
  carries: string;
  color: string;
  /** The first trip that uses this connection. */
  loop: number;
  /** Every trip that uses it, so each trip lights whole when shown on its own. */
  loops: number[];
}
export type Zone = Places["zones"][number];
export type Part = { name: string } & Places["parts"][number] & Omit<Detail, "id">;
export type Inside = NonNullable<Detail["inside"]>;
export type World = Trips & Pick<Places, "setting" | "zones"> & { parts: Part[]; links: Link[]; tour: string[] };

/** Every part, named once, in the order things reach it. The longest trip leads. */
export function partsOf(trips: Trips): { id: string; name: string }[] {
  const names = new Map<string, string>();
  for (const loop of [...trips.loops].sort((a, b) => b.steps.length - a.steps.length)) {
    for (const step of loop.steps) if (!names.get(step.part)) names.set(step.part, step.name);
  }
  return [...names].map(([key, name]) => ({ id: key, name: name || key.replace(/_/g, " ") }));
}

/** The trip the system is for: the longest one that reaches whoever it serves. */
export function mainTrip(trips: Pick<Trips, "loops" | "serves">): number {
  const ranked = trips.loops
    .map((loop, index) => ({ index, serves: loop.steps.some((step) => step.part === trips.serves), length: loop.steps.length }))
    .sort((a, b) => Number(b.serves) - Number(a.serves) || b.length - a.length);
  return ranked[0]?.index ?? 0;
}

/** One strong colour per trip, so each can be followed by eye; the moving things show its state. */
export const TRIP_COLORS = ["#1f6fe5", "#e0421f", "#14a058", "#9440d8", "#e8a20c"];

/** The connections follow from the trips, so every trip is whole and every loop closes. */
export function linksOf(trips: Trips): Link[] {
  const links: Link[] = [];
  trips.loops.forEach((loop, index) => {
    loop.steps.forEach((step, i) => {
      const next = loop.steps[i + 1] ?? (loop.returns ? loop.steps[0] : undefined);
      if (!next || next.part === step.part) return;
      const known = links.find((link) => link.from === step.part && link.to === next.part);
      if (known) { if (!known.loops.includes(index)) known.loops.push(index); }
      else links.push({ from: step.part, to: next.part, kind: loop.kind, carries: step.sends, color: step.color, loop: index, loops: [index] });
    });
  });
  return links;
}

/** What is wrong with the trips, in words the AI can act on. Empty when they can be used. */
export function tripProblems(trips: Trips): string[] {
  const problems: string[] = [];
  const parts = partsOf(trips);
  if (parts.length < 5) problems.push("There are fewer than 5 parts. Follow the trips all the way, through every part.");
  if (parts.length > 16) problems.push(`There are ${parts.length} parts. Keep the 14 that matter most.`);
  const ids = new Set(parts.map((part) => part.id));
  if (!trips.serves) problems.push(`"serves" is empty. Name the part the whole system exists for, and make sure a trip reaches it.`);
  else if (!ids.has(trips.serves)) problems.push(`"serves" is "${trips.serves}", but no trip reaches a part with that id. Follow the main trip all the way to it.`);
  for (const loop of trips.loops) {
    if (loop.steps.length < 3) problems.push(`Trip "${loop.name}" has fewer than 3 steps. Write it in full, or drop it.`);
  }
  // Trips with nothing in common are separate lessons, not one system.
  const groups = trips.loops.map((loop) => new Set(loop.steps.map((step) => step.part)));
  groups.forEach((group, i) => {
    if (groups.length > 1 && !groups.some((other, j) => i !== j && [...group].some((part) => other.has(part)))) {
      problems.push(`Trip "${trips.loops[i].name}" shares no part with any other trip. Show the part where it meets the rest, using the same part id in both, or drop it.`);
    }
  });
  return problems;
}

/** What is wrong with the places. Empty when they can be built. */
export function placeProblems(places: Places, parts: { id: string }[]): string[] {
  const problems: string[] = [];
  const zones = new Set(places.zones.map((zone) => zone.id));
  const placed = new Map(places.parts.map((part) => [part.id, part]));
  if (places.zones.length < 2) problems.push("There are fewer than 2 zones.");
  for (const { id: part } of parts) {
    const spot = placed.get(part);
    if (!spot) problems.push(`"${part}" has no place.`);
    else if (!zones.has(spot.zone)) problems.push(`"${part}" is in zone "${spot.zone}", which does not exist.`);
  }
  for (const zone of places.zones) {
    const held = parts.filter((part) => placed.get(part.id)?.zone === zone.id).length;
    if (!held) problems.push(`Zone "${zone.id}" holds no part. Leave it out.`);
    if (held > 7) problems.push(`Zone "${zone.id}" holds ${held} parts. Split it into real smaller places.`);
  }
  // What is higher in life is higher in the model.
  for (const a of places.zones) {
    for (const b of places.zones) {
      if (a.row + a.rows <= b.row && a.height < b.height) {
        problems.push(`Zone "${a.id}" is drawn above "${b.id}" but is lower in life (height ${a.height} against ${b.height}). Swap their rows or correct the heights.`);
      }
    }
  }
  places.zones.forEach((a, i) =>
    places.zones.slice(i + 1).forEach((b) => {
      const apart = a.col + a.cols <= b.col || b.col + b.cols <= a.col || a.row + a.rows <= b.row || b.row + b.rows <= a.row;
      if (!apart) problems.push(`Zones "${a.id}" and "${b.id}" overlap.`);
    }),
  );
  return problems;
}

/**
 * Last resort for places the AI could not get right: drops empty zones, moves lost parts in
 * with the part before them, and sets overlapping zones side by side.
 */
export function settle(places: Places, parts: { id: string }[]): Places {
  const placed = new Map(places.parts.map((part) => [part.id, part]));
  const zoneIds = new Set(places.zones.map((zone) => zone.id));
  let last = places.zones[0].id;
  const spots = parts.map((part) => {
    const spot = placed.get(part.id) ?? { id: part.id, zone: last, x: 50, level: "floor" as const, size: "medium" as const };
    last = zoneIds.has(spot.zone) ? spot.zone : last;
    return { ...spot, zone: last };
  });
  // Rows follow real height, highest at the top, whatever order they were given in.
  const rows = [...new Set(places.zones.map((zone) => zone.row))].sort((a, b) => a - b);
  const heightOf = (row: number) => {
    const here = places.zones.filter((zone) => zone.row === row);
    return here.reduce((sum, zone) => sum + zone.height, 0) / here.length;
  };
  const order = [...rows].sort((a, b) => heightOf(b) - heightOf(a) || a - b);
  const span = new Map(rows.map((row) => [row, Math.max(...places.zones.filter((zone) => zone.row === row).map((zone) => zone.rows))]));
  const newRow = new Map<number, number>();
  if (places.zones.every((zone) => zone.rows === 1)) {
    let next = 0;
    for (const row of order) { newRow.set(row, next); next += span.get(row)!; }
  }
  const restacked = places.zones.map((zone) => ({ ...zone, row: newRow.get(zone.row) ?? zone.row }));
  const kept: Places["zones"] = [];
  for (const zone of restacked.filter((each) => spots.some((spot) => spot.zone === each.id))) {
    const clash = (z: typeof zone) =>
      kept.some((b) => !(z.col + z.cols <= b.col || b.col + b.cols <= z.col || z.row + z.rows <= b.row || b.row + b.rows <= z.row));
    const moved = { ...zone };
    while (clash(moved)) moved.col += 1;
    kept.push(moved);
  }
  return { ...places, zones: kept, parts: spots };
}

export type Surface = (typeof SURFACES)[number];
export type Gate = (typeof GATES)[number];
