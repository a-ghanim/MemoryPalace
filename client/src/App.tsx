import { lazy, Suspense, useEffect, useState } from "react";
import ContentInput from "./components/ui/ContentInput";
import JoinRoom from "./components/ui/JoinRoom";
import { useAuth } from "./lib/hooks/useAuth";
import { invitedRoom } from "./lib/hooks/useMultiplayer";
import { useMemoryPalace } from "./lib/stores/useMemoryPalace";

// The 3D code is most of the download, so the first page doesn't wait for it.
const loadPalace = () => import("./components/palace/Palace");
const Palace = lazy(loadPalace);
const ReviewMode = lazy(() => import("./components/ui/ReviewMode"));

function Loading() {
  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ backgroundColor: "#f5f0e1" }}>
      <p className="paper-title text-xl">Opening the palace…</p>
    </div>
  );
}

export default function App() {
  const phase = useMemoryPalace((state) => state.phase);
  const checkAuth = useAuth((state) => state.checkAuth);
  const [invite, setInvite] = useState(invitedRoom);

  useEffect(() => {
    void checkAuth();
    const idle = setTimeout(() => void loadPalace(), 1500);
    return () => clearTimeout(idle);
  }, [checkAuth]);

  if (invite && phase === "input") return <JoinRoom roomId={invite} onLeave={() => setInvite(null)} />;
  if (phase === "input") return <ContentInput />;
  return <Suspense fallback={<Loading />}>{phase === "review" ? <ReviewMode /> : <Palace />}</Suspense>;
}
