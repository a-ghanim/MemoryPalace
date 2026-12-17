import * as THREE from "three";
import type { Surface, World, Zone } from "@shared/world";

/** The room around the model, the colour of its cut edges, and the ink for names on them. */
export const STAGES: Record<World["setting"], { back: string; floor: string; cut: string; ink: string; sun: string }> = {
  building: { back: "#8dbccb", floor: "#7aaec0", cut: "#b23a2a", ink: "#fff4e6", sun: "#fff0d6" },
  ground: { back: "#e2a94f", floor: "#d2973d", cut: "#3b2620", ink: "#ffe9c4", sun: "#fff0d6" },
  body: { back: "#f0b09c", floor: "#e59f8a", cut: "#8c1f35", ink: "#ffe9e2", sun: "#fff1e6" },
  cell: { back: "#8ccab2", floor: "#78bba1", cut: "#17544f", ink: "#e8fff5", sun: "#fffbe6" },
  device: { back: "#e3b23f", floor: "#d3a02e", cut: "#22333f", ink: "#fdf3d8", sun: "#fff3da" },
  landscape: { back: "#9fd0e6", floor: "#86bdd6", cut: "#6b4a2c", ink: "#fff3dc", sun: "#fff2d0" },
  space: { back: "#141b38", floor: "#0f152c", cut: "#5a4fc0", ink: "#f0eeff", sun: "#fff6e0" },
};

/** What a surface looks like when the AI only offers a grey. */
const NATURAL: Record<Surface, string> = {
  flesh: "#e28a78", muscle: "#c9504a", membrane: "#e6a08a", bone: "#e3d2a8", cell: "#7cc3a0", leaf: "#6fae58",
  rock: "#a07a5c", earth: "#8f6038", sand: "#e0b870", ice: "#a5d8ea", water: "#3f93b5", lava: "#d8532a",
  metal: "#5f8ba3", brick: "#c06a48", concrete: "#88a3ac", wood: "#b9803f", plaster: "#ecc98f", glass: "#9fd3da",
  circuit: "#2f7d62", fabric: "#b7637f", space: "#2a3470",
};

const LIVING = new Set<Surface>(["flesh", "muscle", "membrane", "bone", "cell", "leaf", "water"]);
const EARTHEN = new Set<Surface>(["rock", "earth", "sand", "ice", "lava"]);

/** How a space is cut: round where it is alive, worn where it is rock, square where it was built. */
export function cutOf(surface: Surface, setting: World["setting"]): "round" | "worn" | "square" {
  if (setting === "body" || setting === "cell") return "round";
  if (EARTHEN.has(surface)) return "worn";
  return surface !== "water" && LIVING.has(surface) ? "round" : "square";
}

/** The setting as drawn: a topic only counts as underground when most of it is in the earth. */
export function settingOf(world: World): World["setting"] {
  const earthen = world.zones.filter((zone) => EARTHEN.has(zone.surface)).length;
  return world.setting === "ground" && earthen * 2 < world.zones.length ? "building" : world.setting;
}

/** Zone colours strong enough to tell neighbours apart, even when the AI chose three greys. */
export function zoneColors(zones: Zone[], living: boolean): THREE.Color[] {
  const chosen: THREE.Color[] = [];
  const hsl = { h: 0, s: 0, l: 0 };
  for (const zone of zones) {
    let color = new THREE.Color(zone.color);
    color.getHSL(hsl, THREE.SRGBColorSpace);
    // Living things keep the colours of living things.
    if (hsl.s < 0.22) color = new THREE.Color(NATURAL[zone.surface]);
    else if (living) color.lerp(new THREE.Color(NATURAL[LIVING.has(zone.surface) ? zone.surface : "flesh"]), 0.8);
    color.getHSL(hsl, THREE.SRGBColorSpace);
    let { h, l } = hsl;
    const s = THREE.MathUtils.clamp(hsl.s, 0.3, 0.72);
    l = THREE.MathUtils.clamp(l, 0.45, 0.74);
    for (let tries = 0; tries < 6; tries++) {
      const near = chosen.some((other) => {
        const o = other.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
        return Math.min(Math.abs(o.h - h), 1 - Math.abs(o.h - h)) < 0.035 && Math.abs(o.l - l) < 0.07;
      });
      if (!near) break;
      l = tries % 2 ? l - 0.1 * (tries + 1) : l + 0.1 * (tries + 1);
      l = THREE.MathUtils.clamp(l, 0.4, 0.8);
      h = (h + 0.012) % 1;
    }
    chosen.push(new THREE.Color().setHSL(h, s, l, THREE.SRGBColorSpace));
  }
  return chosen;
}

export function shade(color: THREE.Color | string, lighter: number) {
  return new THREE.Color(color).offsetHSL(0, 0, lighter);
}
