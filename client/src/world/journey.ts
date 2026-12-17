import { SPACES, TRAVELLERS, type Gate, type Surface, type Thing, type World } from "@shared/world";
import type { Layout } from "@shared/layout";

/** One space to stand in. */
export interface Station {
  part: string;
  name: string;
  notice: string;
  space: (typeof SPACES)[number];
  size: "small" | "medium" | "large";
  turn: "straight" | "left" | "right" | "up" | "down";
  surface: Surface;
  color: string;
  light: string;
  flow: string;
  gate: Gate;
  things: { kind: Thing; color: string; amount: "few" | "some" | "many" }[];
}
export interface Journey {
  title: string;
  traveller: (typeof TRAVELLERS)[number];
  pulse: boolean;
  stations: Station[];
}

/** What stands between two spaces, told from the plain words in a part's name. */
const GATE_WORDS: [RegExp, Gate][] = [
  [/valve/i, "valve"], [/door|gate|hatch|lock/i, "door"], [/filter|sieve|screen/i, "filter"],
  [/fan|blower|turbine|propeller|impeller/i, "fan"], [/grille|grate|vent|register|drain/i, "grate"],
  [/membrane|wall|barrier|skin/i, "membrane"], [/arch|entrance|portal/i, "arch"],
];

/**
 * The spaces you can stand in along one trip, in the order it reaches them. Turns follow the
 * model seen from outside, and a small part between two spaces becomes the gate you pass.
 */
export function journeyThrough(world: World, layout: Layout, partId: string): Journey {
  const enterable = new Map(world.parts.filter((part) => part.inside).map((part) => [part.id, part]));
  const trips = world.loops.filter((loop) => loop.steps.some((step) => step.part === partId));
  const trip = trips.sort((a, b) => b.steps.filter((s) => enterable.has(s.part)).length - a.steps.filter((s) => enterable.has(s.part)).length)[0];
  const place = new Map(layout.parts.map((part) => [part.part.id, part]));

  const stations: Station[] = [];
  let between = "";
  for (const step of trip?.steps ?? []) {
    const part = enterable.get(step.part);
    if (!part) {
      between += ` ${world.parts.find((other) => other.id === step.part)?.name ?? ""}`;
      continue;
    }
    if (stations.some((station) => station.part === part.id)) continue;
    const { inside } = part;
    const before = stations[stations.length - 1];
    if (before) {
      const [a, b] = [place.get(before.part)!, place.get(part.id)!];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      before.turn = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? "up" : "down") : Math.abs(dx) < 1 ? "straight" : dx > 0 ? "right" : "left";
    }
    const living = world.setting === "body" || world.setting === "cell";
    stations.push({
      part: part.id, name: part.name, notice: inside!.notice,
      space: inside!.space, size: inside!.size, surface: inside!.surface, light: inside!.light, things: inside!.things,
      turn: "straight", color: part.color, flow: step.color,
      gate: before ? GATE_WORDS.find(([words]) => words.test(between))?.[1] ?? (living ? "none" : "arch") : "none",
    });
    between = "";
  }
  return { title: world.title, traveller: world.traveller, pulse: world.pulse, stations };
}
