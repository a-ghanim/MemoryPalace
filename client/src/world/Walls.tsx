import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";
import type { Journey } from "./journey";
import { wallPoint, within, type Route } from "./route";
import { SURFACE_LOOKS } from "./surfaces";

const AROUND = 88;
/** Ground that rolls into hills. Paved, built and worked ground stays flat. */
const WILD = new Set(["earth", "rock", "sand", "ice", "lava", "leaf", "water"]);

export function seeded(seed: number) {
  let state = (seed * 7919 + 17) % 2147483647;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** The colour of the sky over an outdoor station. */
export function skyOf(light: string) {
  return within(light, 0.6, 0.9).lerp(new THREE.Color("#8fc4ee"), 0.62);
}

function buildWalls(world: Journey, route: Route) {
  const noise = new SimplexNoise({ random: seeded(world.title.length + world.stations.length) });
  const rows = route.slices.length;
  const total = rows * (AROUND + 1);
  const position = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  const look = new Float32Array(total * 4);
  const finish = new Float32Array(total * 4);
  const panel = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const round = new Float32Array(total);

  const colors = world.stations.map((station) => within(station.color, 0.3, 0.68));
  const skies = world.stations.map((station) => skyOf(station.light));
  const point = new THREE.Vector3();
  const shade = new THREE.Color();
  const step = route.length / (rows - 1);

  route.slices.forEach((slice, row) => {
    const a = SURFACE_LOOKS[world.stations[slice.station].surface];
    const b = SURFACE_LOOKS[world.stations[slice.next].surface];
    const mix = (from: number, to: number) => from + (to - from) * slice.blend;
    const outdoors = world.stations[slice.station].space === "open" && slice.blend < 0.5;
    const rough = mix(a.rough, b.rough);
    const joints = slice.blend < 0.5 ? a.panel : b.panel;
    const fade = Math.abs(slice.blend - 0.5) * 2;

    for (let i = 0; i <= AROUND; i++) {
      const angle = (i / AROUND) * Math.PI * 2;
      const n = row * (AROUND + 1) + i;
      wallPoint(slice, angle, 1, point);
      const height = point.clone().sub(slice.point).dot(slice.up);
      const onFloor = height <= -slice.radius * slice.floor + 0.02;
      const sky = outdoors && !onFloor;

      const size = 0.32;
      const bumps =
        noise.noise3d(point.x * size, point.y * size, point.z * size) * 0.75 +
        noise.noise3d(point.x * size * 2.7, point.y * size * 2.7, point.z * size * 2.7) * 0.3;
      // Walls swell inwards and out; floors stay walkable, and the sky stays smooth.
      const push = sky ? 0 : bumps * rough * Math.min(1.5, 0.45 + slice.radius * 0.1) * (onFloor ? 0.28 : 1);
      if (outdoors && onFloor && WILD.has(world.stations[slice.station].surface)) {
        // Level by the path, hills further out.
        const away = THREE.MathUtils.smoothstep(Math.abs(Math.cos(angle)) * slice.radius, 9, 34);
        point.y += away * (2.6 + noise.noise3d(point.x * 0.06, 3, point.z * 0.06) * 4.5) + push;
      } else point.addScaledVector(slice.point.clone().sub(point).normalize(), push);
      point.toArray(position, n * 3);

      shade.copy(colors[slice.station]).lerp(colors[slice.next], slice.blend);
      if (sky) {
        const rise = THREE.MathUtils.clamp(height / (slice.radius * 0.7), 0, 1);
        shade.copy(skies[slice.station]).lerp(new THREE.Color("#ffffff"), 0.6 * (1 - rise) ** 2).multiplyScalar(1 - rise * 0.25);
      }
      shade.toArray(color, n * 3);
      look.set([mix(a.grain, b.grain), sky ? 0 : mix(a.bump, b.bump), sky ? 0 : mix(a.ridges, b.ridges), sky ? 1 : 0], n * 4);
      finish.set([mix(a.gloss, b.gloss), mix(a.metal, b.metal), mix(a.glow, b.glow), onFloor ? 1 : 0], n * 4);
      panel.set([joints[0], joints[1], sky ? 0 : joints[2] * fade], n * 3);
      uv.set([row * step, angle], n * 2);
      round[n] = Math.min(9, route.stops[slice.blend < 0.5 ? slice.station : slice.next].radius);
    }
  });

  const index: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let i = 0; i < AROUND; i++) {
      const p = row * (AROUND + 1) + i;
      const q = p + AROUND + 1;
      index.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setAttribute("aLook", new THREE.BufferAttribute(look, 4));
  geometry.setAttribute("aFinish", new THREE.BufferAttribute(finish, 4));
  geometry.setAttribute("aPanel", new THREE.BufferAttribute(panel, 3));
  geometry.setAttribute("aWall", new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute("aRound", new THREE.BufferAttribute(round, 1));
  geometry.computeVertexNormals();
  return geometry;
}

const NOISE = /* glsl */ `
  float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float soft(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float layered(vec3 p) { return soft(p) * 0.55 + soft(p * 2.3 + 4.7) * 0.28 + soft(p * 5.1 + 9.2) * 0.17; }
`;

function wallMaterial(pulse: { value: number }, time: { value: number }) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uPulse: pulse, uTime: time });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 aLook, aFinish; attribute vec3 aPanel; attribute vec2 aWall; attribute float aRound; varying float vRound;
        varying vec4 vLook, vFinish; varying vec3 vPanel, vAt; varying vec2 vWall; uniform float uPulse;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vLook = aLook; vFinish = aFinish; vPanel = aPanel; vWall = aWall; vRound = aRound; vAt = position;
        transformed += normalize(objectNormal) * uPulse * (0.6 + 0.4 * sin(aWall.x * 0.25));`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec4 vLook, vFinish; varying vec3 vPanel, vAt; varying vec2 vWall; varying float vRound; uniform float uTime;
        float relief = 0.5; float joint = 0.0;
        ${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float sky = vLook.w;
        vec3 spot = vAt * vLook.x;
        float ridge = layered(vec3(vWall.x * 0.16, cos(vWall.y) * vRound * 0.8, sin(vWall.y) * vRound * 0.8) + layered(vAt * 0.35) * 0.9);
        relief = mix(layered(spot), ridge, vLook.z * 0.8);
        if (vPanel.z > 0.01 && sky < 0.5) {
          // a whole number of rows around, so the pattern meets itself
          float rows = max(4.0, floor(6.2832 * vRound / max(vPanel.y, 0.1)));
          vec2 cell = vec2(vWall.x / max(vPanel.x, 0.1), vWall.y / 6.2832 * rows);
          float rowIndex = floor(cell.y);
          cell.x += mod(rowIndex, 2.0) * 0.5;
          vec2 edge = min(fract(cell), 1.0 - fract(cell)) * vPanel.xy;
          joint = (1.0 - smoothstep(0.015, 0.06, min(edge.x, edge.y))) * vPanel.z;
          float tint = hash3(vec3(floor(cell.x), rowIndex, 3.0)) - 0.5;
          diffuseColor.rgb *= 1.0 + tint * 0.28 * vPanel.z;
        }
        if (sky < 0.5) {
          float crease = smoothstep(0.2, 0.75, relief);
          diffuseColor.rgb *= mix(0.3, 1.18, mix(0.72, crease, min(1.0, vLook.y + vLook.z)));
          diffuseColor.rgb *= 1.0 - joint * 0.55;
          diffuseColor.rgb *= mix(1.0, 0.82, vFinish.w);
        } else {
          float cloud = smoothstep(0.5, 0.78, layered(vAt * vec3(0.05, 0.11, 0.05) + vec3(uTime * 0.01, 0.0, 0.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), cloud * 0.6);
        }`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(1.0 - vFinish.x * (0.75 + 0.35 * relief), 0.08, 1.0);`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = vFinish.y;`)
      .replace("#include <normal_fragment_maps>", `
        if (vLook.w < 0.5) {
          vec3 dpdx = dFdx(-vViewPosition), dpdy = dFdy(-vViewPosition);
          float calm = exp(-length(vViewPosition) * 0.045);
          float h = (relief * (vLook.y + vLook.z * 0.5) * 0.85 - joint * 0.05) * calm;
          vec2 slope = vec2(dFdx(h), dFdy(h));
          vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
          float det = dot(dpdx, r1) * faceDirection;
          vec3 grad = sign(det) * (slope.x * r1 + slope.y * r2);
          normal = normalize(abs(det) * normal - grad);
        }`)
      .replace("#include <emissivemap_fragment>", `
        if (vLook.w > 0.5) totalEmissiveRadiance += diffuseColor.rgb * 0.9;
        else {
          float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);
          totalEmissiveRadiance += diffuseColor.rgb * vFinish.z * (0.16 + rim * 0.5);
        }`)
      .replace("#include <opaque_fragment>", `if (vLook.w > 0.5) outgoingLight = diffuseColor.rgb;
        #include <opaque_fragment>`)
      .replace("#include <fog_fragment>", `if (vLook.w < 0.5) {
        #include <fog_fragment>
        }`);
  };
  return material;
}

/** The inside of the whole route, as one continuous skin that changes from place to place. */
export default function Walls({ world, route, beat }: { world: Journey; route: Route; beat: { value: number } }) {
  const geometry = useMemo(() => buildWalls(world, route), [world, route]);
  const time = useMemo(() => ({ value: 0 }), []);
  const material = useMemo(() => wallMaterial(beat, time), [beat, time]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, delta) => void (time.value += delta));
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}
