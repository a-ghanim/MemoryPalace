import { Component, Suspense, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { PALACE_TEMPLATES, useMemoryPalace } from "@/lib/stores/useMemoryPalace";
import ExplorerHUD from "@/components/ui/ExplorerHUD";
import MiniMap from "@/components/ui/MiniMap";
import KeyboardNavigation, { useNavState } from "./KeyboardNavigation";
import Lights from "./Lights";
import MemoryNodes from "./MemoryNodes";
import PalaceEnvironment from "./PalaceEnvironment";
import RemotePlayers from "./RemotePlayers";

/** Without 3D graphics the memories are still readable through the cards. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="fixed inset-0 flex items-center justify-center p-8" style={{ backgroundColor: "#f5f0e1" }}>
        <p className="paper-text text-center max-w-sm">
          This browser couldn't start 3D graphics. You can still read and review the memories.
        </p>
      </div>
    );
  }
}

function Map() {
  const position = useNavState((state) => state.position);
  const rotation = useNavState((state) => state.rotation);
  const hidden = useNavState((state) => state.hideUI);
  return hidden ? null : <MiniMap playerPosition={position} playerRotation={rotation} />;
}

export default function Palace() {
  const selectedTemplate = useMemoryPalace((state) => state.selectedTemplate);
  const config = PALACE_TEMPLATES[selectedTemplate];

  return (
    <div className="fixed inset-0 overflow-hidden">
      <SceneBoundary>
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [0, 28, 34], fov: 60, near: 0.1, far: 260 }}
          gl={{ antialias: true, toneMapping: 4, toneMappingExposure: 1.5 }}
        >
          <color attach="background" args={["#8fa3c4"]} />
          <Lights config={config} />
          <Suspense fallback={null}>
            <PalaceEnvironment />
            <MemoryNodes />
            <RemotePlayers />
          </Suspense>
          <KeyboardNavigation />
        </Canvas>
      </SceneBoundary>

      <ExplorerHUD />
      <Map />
    </div>
  );
}
