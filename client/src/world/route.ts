import * as THREE from "three";
import type { Journey, Station } from "./journey";

const RADIUS: Record<Station["space"], Record<Station["size"], number>> = {
  tube: { small: 3, medium: 4, large: 5.2 },
  chamber: { small: 6.5, medium: 8.5, large: 11 },
  cave: { small: 5.5, medium: 7.5, large: 10.5 },
  corridor: { small: 3.2, medium: 3.9, large: 5 },
  hall: { small: 6, medium: 8, large: 11 },
  duct: { small: 2.8, medium: 3.5, large: 4.6 },
  open: { small: 34, medium: 42, large: 52 },
};

/** How square the space is, and where its floor lies (as a share of its radius, 1 = no floor). */
const SECTION: Record<Station["space"], { square: number; floor: number }> = {
  tube: { square: 2, floor: 1 },
  chamber: { square: 4.5, floor: 0.5 },
  cave: { square: 2.8, floor: 0.45 },
  corridor: { square: 3.4, floor: 0.62 },
  hall: { square: 9, floor: 0.45 },
  duct: { square: 9, floor: 0.95 },
  open: { square: 2, floor: 0.1 },
};

export interface Stop {
  station: Station;
  index: number;
  /** Where this station starts, is centred, and ends, as a distance along the route. */
  from: number;
  middle: number;
  to: number;
  /** Where the traveller waits. */
  wait: number;
  radius: number;
  /** Radius of the passage that leads in. */
  neck: number;
}

export interface Slice {
  point: THREE.Vector3;
  ahead: THREE.Vector3;
  side: THREE.Vector3;
  up: THREE.Vector3;
  radius: number;
  square: number;
  floor: number;
  /** The station this slice belongs to, the next one, and how far it has blended into it. */
  station: number;
  next: number;
  blend: number;
}

const STEP = 0.5;
/** Spaces you stand in, rather than pass through. */
export const ROOMS = new Set<Station["space"]>(["chamber", "cave", "hall"]);
const UP = new THREE.Vector3(0, 1, 0);
const NECK_LENGTH = 13;

export interface Route {
  stops: Stop[];
  slices: Slice[];
  length: number;
  at: (distance: number) => Slice;
}

/** Brings a colour into the range where shape and shadow can still be seen on it. */
export function within(hex: string, darkest: number, lightest: number) {
  const color = new THREE.Color(hex);
  const { h, s, l } = color.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  return color.setHSL(h, Math.min(s, 0.78), THREE.MathUtils.clamp(l, darkest, lightest), THREE.SRGBColorSpace);
}

/** Lays the stations out in space, following the turns the route really takes. */
export function buildRoute(world: Journey): Route {
  const points: THREE.Vector3[] = [];
  const lengths: { radius: number; half: number; neck: number }[] = [];
  const place = new THREE.Vector3();
  let yaw = 0;
  let pitch = 0;
  const heading = () => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

  world.stations.forEach((station, i) => {
    const radius = RADIUS[station.space][station.size];
    const room = ROOMS.has(station.space);
    const half = room ? radius * (station.space === "hall" ? 1.3 : 1.05) : station.space === "open" ? radius * 1.05 : Math.max(11, radius * 1.6);
    const before = world.stations[i - 1];
    const smaller = before ? Math.min(radius, RADIUS[before.space][before.size]) : radius;
    lengths.push({ radius, half, neck: THREE.MathUtils.clamp(smaller * 0.5, 2, 3.4) });

    const along = heading();
    points.push(place.clone(), place.clone().addScaledVector(along, half), place.clone().addScaledVector(along, half * 2));
    place.addScaledVector(along, half * 2);

    if (station.turn === "left") yaw -= 0.8;
    if (station.turn === "right") yaw += 0.8;
    const climb = station.turn === "up" ? 0.5 : station.turn === "down" ? -0.5 : 0;
    pitch = world.stations[i + 1]?.space === "open" ? 0 : THREE.MathUtils.clamp(climb || pitch * 0.35, -0.6, 0.6);
    const out = heading();
    place.addScaledVector(along, NECK_LENGTH * 0.45).addScaledVector(out, NECK_LENGTH * 0.55);
  });

  const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
  curve.arcLengthDivisions = points.length * 60;
  const length = curve.getLength();

  // Where each control point falls along the curve, measured rather than assumed.
  const cumulative = curve.getLengths();
  const distanceOf = (point: number) => cumulative[Math.round((point / (points.length - 1)) * (cumulative.length - 1))];
  const stops = world.stations.map((station, index): Stop => {
    const from = distanceOf(index * 3);
    const middle = distanceOf(index * 3 + 1);
    const to = distanceOf(index * 3 + 2);
    return { station, index, from, middle, to, wait: from + (middle - from) * 0.42, radius: lengths[index].radius, neck: lengths[index].neck };
  });

  const profile = (distance: number) => {
    const last = stops.length - 1;
    let i = stops.findIndex((stop) => distance <= stop.to);
    if (i < 0) i = last;
    const stop = stops[i];
    if (distance < stop.from && i > 0) {
      const t = (distance - stops[i - 1].to) / (stop.from - stops[i - 1].to);
      const blend = THREE.MathUtils.smoothstep(t, 0.15, 0.85);
      return { i: i - 1, next: i, blend, radius: stop.neck };
    }
    const x = Math.abs((distance - stop.middle) / (distance < stop.middle ? stop.middle - stop.from : stop.to - stop.middle));
    const entering = distance < stop.middle;
    const neck = entering ? (i === 0 ? 0 : stop.neck) : i === last ? 0 : stops[i + 1].neck;
    // A room keeps its full size almost to its ends, which close in a flat wall with a doorway in it.
    // The open air swells and shrinks; passages keep their width.
    const swell = ROOMS.has(stop.station.space)
      ? 1 - THREE.MathUtils.smoothstep(x, 0.9, 0.99)
      : stop.station.space === "open" ? Math.sqrt(Math.max(0, 1 - Math.min(1, x) ** 2.4)) : 1 - THREE.MathUtils.smoothstep(x, neck ? 0.86 : 0.94, 1);
    return { i, next: i, blend: 0, radius: neck + (stop.radius - neck) * swell };
  };

  const count = Math.ceil(length / STEP);
  const slices = Array.from({ length: count + 1 }, (_, n): Slice => {
    const u = n / count;
    const point = curve.getPointAt(u);
    const ahead = curve.getTangentAt(u).normalize();
    const side = new THREE.Vector3().crossVectors(ahead, UP).normalize();
    const up = new THREE.Vector3().crossVectors(side, ahead).normalize();
    const { i, next, blend, radius } = profile(u * length);
    const here = SECTION[stops[i].station.space];
    const then = SECTION[stops[next].station.space];
    return {
      point, ahead, side, up, radius,
      square: THREE.MathUtils.lerp(here.square, then.square, blend),
      // a passage is never as flat as the great spaces at its ends
      floor: Math.max(radius < 4 ? 0.6 : 0, THREE.MathUtils.lerp(here.floor, then.floor, blend)),
      station: i, next, blend,
    };
  });

  const at = (distance: number) => slices[THREE.MathUtils.clamp(Math.round((distance / length) * count), 0, count)];
  return { stops, slices, length, at };
}

/** A point on the wall of a slice. Angle 0 is to the right, a quarter turn is the ceiling. */
export function wallPoint(slice: Slice, angle: number, share = 1, target = new THREE.Vector3()) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const reach = slice.radius * share * Math.pow(Math.abs(c) ** slice.square + Math.abs(s) ** slice.square, -1 / slice.square);
  const x = c * reach;
  const y = Math.max(s * reach, -slice.radius * slice.floor * Math.min(1, share + 0.001));
  return target.copy(slice.point).addScaledVector(slice.side, x).addScaledVector(slice.up, y);
}
