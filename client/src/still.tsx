import { createRoot } from "react-dom/client";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { layOut } from "@shared/layout";
import type { World } from "@shared/world";
import { journeyThrough } from "./world/journey";
import Outside from "./world/outside/Outside";
import { useRide } from "./world/useRide";
import WorldScene from "./world/WorldScene";
import "./index.css";
function Still() {
  const [world, setWorld] = useState<World>();
  const [view, setView] = useState<{ focus?: string; inside?: string; trip?: number }>({});
  useEffect(() => { fetch("/@fs" + new URLSearchParams(location.search).get("file")).then((r) => r.json()).then(setWorld); Object.assign(window, { ride: useRide, setView }); }, []);
  const journey = useMemo(() => (world && view.inside ? journeyThrough(world, layOut(world), view.inside) : undefined), [view.inside, world]);
  if (!world) return null;
  return journey
    ? <Canvas key="in" dpr={1} camera={{ fov: 68, near: 0.1, far: 220 }} gl={{ antialias: true, toneMapping: 4, toneMappingExposure: 1.15 }}><WorldScene world={journey} /></Canvas>
    : <Canvas key="out" dpr={1} shadows flat camera={{ fov: 28, near: 0.5, far: 400, position: [8, 12, 60] }}><Outside world={world} focus={view.focus} trip={view.trip} onFocus={(focus) => setView({ focus })} /></Canvas>;
}
createRoot(document.getElementById("root")!).render(<Still />);
