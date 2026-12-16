import { useMemo } from "react";
import * as THREE from "three";
import { DEPTH, WALL, type Layout } from "@shared/layout";
import type { World } from "@shared/world";
import { SURFACE_LOOKS } from "../surfaces";
import { cutBlock } from "./blocks";
import { cutOf, settingOf, shade, STAGES, zoneColors } from "./look";

/** Paint with the grain, joints and sheen of a surface, laid out in world space so nothing stretches. */
function surfaceMaterial(color: THREE.Color, surface: keyof typeof SURFACE_LOOKS) {
  const look = SURFACE_LOOKS[surface];
  const material = new THREE.MeshStandardMaterial({ color, roughness: 1 - look.gloss * 0.6, metalness: look.metal * 0.3, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPanel = { value: new THREE.Vector3(look.panel[0] * 0.5, look.panel[1] * 0.5, look.panel[2]) };
    shader.uniforms.uGrain = { value: new THREE.Vector2(look.grain, look.bump) };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFace;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;\nvFace = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vSpot; varying vec3 vFace; uniform vec3 uPanel; uniform vec2 uGrain;
        float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float blur3(vec3 x) { vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float grain = blur3(vSpot * uGrain.x * 2.2) * 0.65 + blur3(vSpot * uGrain.x * 6.0) * 0.35;
        diffuseColor.rgb *= 1.0 + (grain - 0.5) * (0.1 + uGrain.y * 0.34);
        if (uPanel.z > 0.0) {
          vec2 at = abs(vFace.z) > 0.5 ? vSpot.xy : abs(vFace.y) > 0.5 ? vSpot.xz : vSpot.zy;
          vec2 cell = at / uPanel.xy;
          cell.x += 0.5 * mod(floor(cell.y), 2.0);
          vec2 edge = min(fract(cell), 1.0 - fract(cell)) * uPanel.xy;
          float joint = 1.0 - smoothstep(0.012, 0.04, min(edge.x, edge.y));
          diffuseColor.rgb *= 1.0 - joint * 0.28 * uPanel.z;
          diffuseColor.rgb *= 0.95 + 0.1 * hash3(vec3(floor(cell), 1.0));
        }`);
  };
  return material;
}

/** A place name, lettered on the edge of its floor. */
function Nameplate({ text, width, ink, at }: { text: string; width: number; ink: string; at: [number, number, number] }) {
  const { texture, size } = useMemo(() => {
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d")!;
    const font = "600 64px Poppins, system-ui, sans-serif";
    pen.font = font;
    const length = pen.measureText(text).width + 16;
    canvas.width = Math.ceil(length);
    canvas.height = 88;
    pen.font = font;
    pen.fillStyle = ink;
    pen.textBaseline = "middle";
    pen.fillText(text, 8, 46);
    const made = new THREE.CanvasTexture(canvas);
    made.colorSpace = THREE.SRGBColorSpace;
    made.anisotropy = 8;
    const high = Math.min(WALL * 0.82, ((width - 0.5) * canvas.height) / canvas.width);
    return { texture: made, size: [(high * canvas.width) / canvas.height, high] as [number, number] };
  }, [ink, text, width]);
  return (
    <mesh position={[at[0] + size[0] / 2, at[1], at[2]]}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={texture} transparent toneMapped={false} />
    </mesh>
  );
}

export default function Places({ world, layout }: { world: World; layout: Layout }) {
  const setting = settingOf(world);
  const stage = STAGES[setting];
  const places = useMemo(() => {
    const colors = zoneColors(layout.zones.map((each) => each.zone), setting === "body" || setting === "cell");
    const edge = new THREE.MeshStandardMaterial({ color: stage.cut, roughness: 0.85 });
    return layout.zones.map(({ zone, box }, i) => {
      const color = colors[i];
      if (zone.outdoors) {
        const slab = new THREE.BoxGeometry(box.right - box.left, WALL * 0.75, DEPTH + 0.9).translate((box.left + box.right) / 2, box.bottom - WALL * 0.125, 0.1);
        return { zone, box, parts: [{ geometry: slab, material: surfaceMaterial(color, zone.surface) as THREE.Material | THREE.Material[] }] };
      }
      const { frame, back } = cutBlock(box, cutOf(zone.surface, setting), i);
      return {
        zone, box,
        parts: [
          { geometry: frame as THREE.BufferGeometry, material: [edge, surfaceMaterial(shade(color, 0.03), zone.surface)] as THREE.Material | THREE.Material[] },
          { geometry: back as THREE.BufferGeometry, material: surfaceMaterial(color, zone.surface) as THREE.Material | THREE.Material[] },
        ],
      };
    });
  }, [layout, setting, stage.cut]);

  return (
    <>
      {places.map(({ zone, box, parts }) => (
        <group key={zone.id}>
          {parts.map((part, i) => <mesh key={i} geometry={part.geometry} material={part.material} castShadow receiveShadow />)}
          <Nameplate text={zone.name} width={box.right - box.left} ink={stage.ink} at={[box.left + 0.3, box.bottom + (zone.outdoors ? -WALL * 0.125 : 0), zone.outdoors ? DEPTH / 2 + 0.56 : DEPTH / 2 + 0.01]} />
        </group>
      ))}
    </>
  );
}
