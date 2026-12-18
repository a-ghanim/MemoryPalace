import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Layout } from "@shared/layout";

interface Props {
  layout: Layout;
  focus?: string;
  onFocus?: (id: string | undefined) => void;
}

interface Rect { left: number; top: number; right: number; bottom: number }
const EDGE = 6;
const overlap = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));

/**
 * The parts' names, laid out again on every frame so no two ever overlap. Each name sits just
 * above its part when there is room, and otherwise moves up or aside, with a line back to the part.
 */
export default function Names({ layout, focus, onFocus }: Props) {
  const tags = useRef<(HTMLButtonElement | null)[]>([]);
  const lines = useRef<(SVGLineElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const { camera, size } = useThree();
  const point = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const anchors = layout.parts.map((placed, i) => {
      point.set(placed.x, placed.y + placed.height, 0.9).project(camera);
      const tag = tags.current[i];
      return { i, x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height, w: tag?.offsetWidth ?? 0, h: tag?.offsetHeight ?? 0 };
    });
    // The highest names are placed first, so the ones below can step aside for them.
    anchors.sort((a, b) => a.y - b.y || a.x - b.x);
    const taken: Rect[] = [];
    for (const { i, x, y, w, h } of anchors) {
      const tag = tags.current[i];
      if (!tag || !w) continue;
      const rectAt = (dx: number, dy: number): Rect => ({ left: x + dx - w / 2, right: x + dx + w / 2, top: y + dy - h / 2, bottom: y + dy + h / 2 });
      let best: Rect | undefined;
      let worst = Infinity;
      for (let level = 0; level < 7 && worst > 0; level++) {
        for (const dx of level ? [0, -w * 0.62, w * 0.62] : [0]) {
          const rect = rectAt(dx, -h / 2 - EDGE - level * (h + 5));
          const off = rect.left < EDGE || rect.right > size.width - EDGE || rect.top < EDGE ? 1e9 : 0;
          const clash = off + taken.reduce((sum, other) => sum + overlap(rect, { left: other.left - 4, right: other.right + 4, top: other.top - 3, bottom: other.bottom + 3 }), 0);
          if (clash < worst) [best, worst] = [rect, clash];
          if (!clash) break;
        }
      }
      const rect = best ?? rectAt(0, -h / 2 - EDGE);
      taken.push(rect);
      tag.style.transform = `translate(${Math.round(rect.left)}px, ${Math.round(rect.top)}px)`;
      // A line back to the part whenever the name had to move away from it.
      const [ex, ey] = [Math.min(Math.max(x, rect.left + 10), rect.right - 10), rect.bottom];
      const far = Math.hypot(ex - x, ey - y) > EDGE + 4;
      const line = lines.current[i];
      const dot = dots.current[i];
      if (line && dot) {
        line.setAttribute("x1", String(x)); line.setAttribute("y1", String(y));
        line.setAttribute("x2", String(ex)); line.setAttribute("y2", String(ey));
        dot.setAttribute("cx", String(x)); dot.setAttribute("cy", String(y));
        line.style.display = dot.style.display = far ? "" : "none";
      }
    }
  });

  return (
    <Html calculatePosition={() => [0, 0]} zIndexRange={[10, 0]} style={{ width: size.width, height: size.height, pointerEvents: "none" }}>
      <svg className="name-lines" width={size.width} height={size.height} aria-hidden="true">
        {layout.parts.map((placed, i) => (
          <g key={placed.part.id} className={focus && focus !== placed.part.id ? "is-dim" : ""}>
            <line ref={(el) => void (lines.current[i] = el)} />
            <circle ref={(el) => void (dots.current[i] = el)} r={3} />
          </g>
        ))}
      </svg>
      {layout.parts.map((placed, i) => (
        <button
          key={placed.part.id} ref={(el) => void (tags.current[i] = el)} type="button" onClick={() => onFocus?.(placed.part.id)}
          className={`part-tag is-placed ${focus === placed.part.id ? "is-on" : focus ? "is-dim" : ""}`}
        >
          <b>{placed.index + 1}</b>
          <span>{placed.part.name}</span>
        </button>
      ))}
    </Html>
  );
}
