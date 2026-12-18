import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Layout, type PlacedPart } from "@shared/layout";
import type { World } from "@shared/world";
import { builtOf, glowInOwnColour, grounded, readable } from "../built";
import { Craft } from "../shapes";
import { seeded } from "../Walls";
import { shell } from "./blocks";
import { cutOf, settingOf, STAGES } from "./look";


/** The toy the AI described, joined into one piece and scaled to stand in its place. */
function toy({ part, width, height }: PlacedPart) {
  const solids = part.build.length >= 2 ? part.build : [
    { shape: "box" as const, at: [0, 0.5, 0] as [number, number, number], size: [1.2, 1, 0.8] as [number, number, number], color: part.color, glow: false },
  ];
  const { plain, lit, size } = builtOf(solids);
  const scale = Math.min(width / size.x, height, 2.6 / size.z);
  plain?.scale(scale, scale, scale);
  lit?.scale(scale, scale, scale);
  return { plain, lit, depth: size.z * scale };
}

function Toy({ placed, seat }: { placed: PlacedPart; seat: number }) {
  const { plain, lit } = useMemo(() => toy(placed), [placed]);
  return (
    <group position={[placed.x, placed.y, seat]}>
      {plain && <mesh geometry={plain} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.5} /></mesh>}
      {lit && <mesh geometry={lit}><meshStandardMaterial vertexColors emissive="#ffffff" emissiveIntensity={0.55} roughness={0.5} onBeforeCompile={glowInOwnColour} /></mesh>}
    </group>
  );
}

/** A chamber or tank, cut open, with a few of the things you would meet inside it. */
function Hollow({ placed, round, cut }: { placed: PlacedPart; round: boolean; cut: string }) {
  const { part, width, height } = placed;
  const { geometry, thick, depth } = useMemo(() => {
    const made = shell(width, height, round, cut, readable(part.color));
    const clean = made.pieces.map((piece) => {
      const flat = piece.index ? piece.toNonIndexed() : piece;
      flat.deleteAttribute("uv");
      return flat;
    });
    return { geometry: mergeGeometries(clean), thick: made.thick, depth: made.depth };
  }, [cut, height, part.color, round, width]);

  // The first two things really found inside, built, one or two of each.
  const contents = useMemo(() => {
    const random = seeded(placed.index + 11);
    const things = (part.inside?.things ?? []).filter((thing) => Array.isArray(thing.build) && thing.build.length >= 3).slice(0, 2);
    return things.flatMap((thing, k) => {
      const made = builtOf(thing.build);
      const copies = Math.min(2, thing.count);
      return Array.from({ length: copies }, (_, i) => {
        const slot = (width - thick * 4) * (round ? 0.62 : 0.8) / (things.length * copies);
        const across = ((k * copies + i + 0.5) / (things.length * copies) - 0.5) * (width - thick * 4) * (round ? 0.62 : 0.8);
        const scale = Math.min(height * (thing.spot === "air" ? 0.2 : 0.34), (slot * 0.85) / Math.max(made.size.x, 0.2));
        const lift = thing.spot === "air" ? height * (0.35 + random() * 0.3) : thing.spot === "ceiling" ? height - thick * 1.2 - scale : round ? thick * 2 + (across / width) ** 2 * height : thick;
        return { made, scale, at: [across, lift, -depth * 0.12] as [number, number, number], turn: random() * 0.8 - 0.4 };
      });
    });
  }, [depth, height, part.inside, placed.index, round, thick, width]);

  return (
    <group position={[placed.x, placed.y, 0]}>
      <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.48} side={THREE.DoubleSide} /></mesh>
      {contents.map((thing, i) => (
        <group key={i} position={thing.at} scale={thing.scale} rotation-y={thing.turn}>
          {thing.made.plain && <mesh geometry={thing.made.plain} castShadow><meshStandardMaterial vertexColors roughness={0.5} /></mesh>}
          {thing.made.lit && <mesh geometry={thing.made.lit}><meshStandardMaterial vertexColors emissive="#ffffff" emissiveIntensity={0.6} onBeforeCompile={glowInOwnColour} /></mesh>}
        </group>
      ))}
    </group>
  );
}

export default function Parts({ world, layout }: { world: World; layout: Layout }) {
  const setting = settingOf(world);
  return (
    <>
      {layout.parts.map((placed) =>
        placed.part.hollow ? (
          <Hollow key={placed.part.id} placed={placed} round={cutOf(placed.part.inside?.surface ?? "metal", setting) !== "square"} cut={STAGES[setting].cut} />
        ) : (
          <Toy key={placed.part.id} placed={placed} seat={0.15} />
        ),
      )}
    </>
  );
}
