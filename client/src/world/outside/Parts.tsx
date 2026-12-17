import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { type Layout, type PlacedPart } from "@shared/layout";
import type { World } from "@shared/world";
import { RECIPES, thingGeometry } from "../recipes";
import { within } from "../route";
import { Craft } from "../shapes";
import { seeded } from "../Walls";
import { shell } from "./blocks";
import { cutOf, settingOf, STAGES } from "./look";

const readable = (hex: string) => `#${within(hex, 0.16, 0.86).getHexString()}`;

type Solid = PlacedPart["part"]["build"][number];

/** Lets pieces that hang in the air come down onto the ones below them. */
function grounded(solids: Solid[]): Solid[] {
  const bottom = (solid: Solid) => solid.at[1] - solid.size[1] / 2;
  let top = -Infinity;
  let drop = 0;
  return [...solids].sort((a, b) => bottom(a) - bottom(b)).map((solid) => {
    const gap = bottom(solid) - drop - top;
    if (top > -Infinity && gap > 0) drop += gap + 0.01;
    top = Math.max(top, bottom(solid) - drop + solid.size[1]);
    return { ...solid, at: [solid.at[0], solid.at[1] - drop, solid.at[2]] };
  });
}

/** The toy the AI described, joined into one piece and scaled to stand in its place. */
function toy({ part, width, height }: PlacedPart) {
  const [plain, lit] = [new Craft(), new Craft()];
  const solids = part.build.length >= 2 ? part.build : [
    { shape: "box" as const, at: [0, 0.5, 0] as [number, number, number], size: [1.2, 1, 0.8] as [number, number, number], color: part.color, glow: false },
  ];
  for (const solid of grounded(solids)) (solid.glow ? lit : plain).solid(solid.shape, solid.at, solid.size, readable(solid.color));
  const pieces = [plain, lit].map((craft) => (craft.empty ? undefined : craft.build()));
  const bounds = new THREE.Box3();
  for (const piece of pieces) if (piece) { piece.computeBoundingBox(); bounds.union(piece.boundingBox!); }
  const size = bounds.getSize(new THREE.Vector3());
  const middle = bounds.getCenter(new THREE.Vector3());
  const scale = Math.min(width / size.x, height / size.y, 2.6 / size.z);
  for (const piece of pieces) piece?.translate(-middle.x, -bounds.min.y, -middle.z).scale(scale, scale, scale);
  return { plain: pieces[0], lit: pieces[1], depth: size.z * scale };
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
function glowInOwnColour(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "totalEmissiveRadiance = diffuseColor.rgb * 0.9;");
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

  const contents = useMemo(() => {
    const random = seeded(placed.index + 11);
    const kinds = (part.inside?.things ?? []).filter((thing) => RECIPES[thing.kind].build).slice(0, 2);
    return kinds.flatMap((thing, k) =>
      Array.from({ length: thing.amount === "few" ? 1 : 2 }, (_, i) => {
        const spot = RECIPES[thing.kind].spot;
        const scale = Math.min(width, height) * (spot === "air" ? 0.16 : 0.26);
        const across = ((k * 2 + i + 0.7) / (kinds.length * 2 + 0.4) - 0.5) * (width - thick * 4) * (round ? 0.62 : 0.8);
        const lift = spot === "air" ? height * (0.35 + random() * 0.35) : spot === "ceiling" ? height - thick * 1.2 : round ? thick * 2 + (across / width) ** 2 * height : thick;
        return { geometry: thingGeometry(thing.kind, readable(thing.color)), scale, at: [across, lift, -depth * 0.12] as [number, number, number], turn: random() * 1.2 - 0.6, glow: RECIPES[thing.kind].glow ?? 0 };
      }),
    );
  }, [depth, height, part.inside, placed.index, round, thick, width]);

  return (
    <group position={[placed.x, placed.y, 0]}>
      <mesh geometry={geometry} castShadow receiveShadow><meshStandardMaterial vertexColors roughness={0.48} side={THREE.DoubleSide} /></mesh>
      {contents.map((thing, i) => (
        <mesh key={i} geometry={thing.geometry} position={thing.at} scale={thing.scale} rotation-y={thing.turn} castShadow>
          <meshStandardMaterial vertexColors roughness={0.5} emissive="#ffffff" emissiveIntensity={Math.min(0.2, thing.glow * 0.15)} />
        </mesh>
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
