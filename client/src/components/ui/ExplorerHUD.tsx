import { useState } from "react";
import { landmarkFor } from "@shared/landmarks";
import { useNavState } from "@/components/palace/KeyboardNavigation";
import { useMultiplayer } from "@/lib/hooks/useMultiplayer";
import { useMemoryPalace, type MemoryNode } from "@/lib/stores/useMemoryPalace";
import MultiplayerPanel from "./MultiplayerPanel";

function Key({ children }: { children: string }) {
  return <strong className="whitespace-nowrap">{children}</strong>;
}

function Controls({ freeRoam }: { freeRoam: boolean }) {
  return (
    <div className="hidden lg:block fixed top-4 right-4 p-4 paper-card-overlay" style={{ position: "fixed" }}>
      <h2 className="paper-title text-lg mb-2">Controls</h2>
      <dl className="paper-text text-sm grid grid-cols-[auto_auto] gap-x-4 gap-y-1" style={{ color: "#555" }}>
        {freeRoam ? (
          <>
            <dt><Key>W A S D</Key></dt><dd>Walk</dd>
            <dt><Key>Click</Key></dt><dd>Look with the mouse</dd>
            <dt><Key>Esc</Key></dt><dd>Free the mouse</dd>
            <dt><Key>F</Key></dt><dd>Guided walk</dd>
          </>
        ) : (
          <>
            <dt><Key>← →</Key></dt><dd>Previous, next</dd>
            <dt><Key>1 to 9</Key></dt><dd>Go to a memory</dd>
            <dt><Key>Esc</Key></dt><dd>See it all</dd>
            <dt><Key>F</Key></dt><dd>Free roam</dd>
          </>
        )}
        <dt><Key>H</Key></dt><dd>Hide the panels</dd>
      </dl>
    </div>
  );
}

function MemoryCard({ node, index }: { node: MemoryNode; index: number }) {
  const rooms = useMemoryPalace((state) => state.rooms);
  const count = useMemoryPalace((state) => state.nodes.length);
  const updateNodeContent = useMemoryPalace((state) => state.updateNodeContent);
  const selectNode = useMemoryPalace((state) => state.selectNode);
  const goTo = useNavState((state) => state.goTo);
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <section
      aria-label="Memory"
      className="paper-card-overlay p-4 sm:p-5 flex flex-col inset-x-2 bottom-2 max-h-[52vh] md:inset-x-auto md:right-4 md:bottom-4 md:w-96 md:max-h-[62vh]"
      style={{ position: "fixed" }}
    >
      <div className="flex justify-between items-start gap-3">
        <div>
          <p className="paper-text text-sm" style={{ color: "#666" }}>
            {rooms[node.roomIndex]?.name}, on the {landmarkFor(index)}
          </p>
          <h2 className="text-xl paper-title">{node.title}</h2>
        </div>
        <button onClick={() => selectNode(null)} aria-label="Close" className="paper-text hover:opacity-60 text-xl">✕</button>
      </div>

      <div className="overflow-y-auto my-3 flex-1 min-h-0">
        {draft === null ? (
          <>
            {node.mnemonic && (
              <div className="p-3 rounded mb-3" style={{ backgroundColor: "#fff3d1", border: "1px dashed #b98500" }}>
                <p className="paper-text font-bold text-sm mb-1" style={{ color: "#7a5600" }}>Memory trick</p>
                <p className="paper-text" style={{ lineHeight: 1.5 }}>{node.mnemonic}</p>
              </div>
            )}
            <p className="paper-text whitespace-pre-line" style={{ lineHeight: 1.6 }}>{node.content}</p>
          </>
        ) : (
          <textarea
            aria-label="Memory text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={4000}
            className="paper-input resize-none"
            style={{ height: "9rem" }}
            autoFocus
          />
        )}
      </div>

      {draft === null ? (
        <div className="flex items-center gap-2">
          <button onClick={() => goTo((index - 1 + count) % count)} className="flex-1 paper-btn" style={{ paddingInline: "0.5rem" }}>← Prev</button>
          <span className="paper-text text-sm whitespace-nowrap" style={{ color: "#555" }}>{index + 1} of {count}</span>
          <button onClick={() => goTo((index + 1) % count)} className="flex-1 paper-btn" style={{ paddingInline: "0.5rem" }}>Next →</button>
          <button onClick={() => setDraft(node.content)} className="paper-btn" style={{ paddingInline: "0.75rem" }}>Edit</button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            onClick={() => {
              updateNodeContent(node.id, draft.trim() || node.content);
              setDraft(null);
            }}
            className="flex-1 paper-btn paper-btn-primary"
          >
            Done
          </button>
          <button onClick={() => setDraft(null)} className="flex-1 paper-btn">Cancel</button>
        </div>
      )}
    </section>
  );
}

function SaveDialog({ onClose }: { onClose: () => void }) {
  const palaceName = useMemoryPalace((state) => state.palaceName);
  const setPalaceName = useMemoryPalace((state) => state.setPalaceName);
  const savePalace = useMemoryPalace((state) => state.savePalace);
  const isLoading = useMemoryPalace((state) => state.isLoading);

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
      <form
        role="dialog"
        aria-label="Save palace"
        className="paper-card p-6 max-w-sm w-full mx-4"
        onClick={(event) => event.stopPropagation()}
        onSubmit={async (event) => {
          event.preventDefault();
          await savePalace();
          onClose();
        }}
      >
        <h2 className="text-xl paper-title mb-4">Save palace</h2>
        <label htmlFor="palace-name" className="paper-label">Name</label>
        <input
          id="palace-name"
          value={palaceName}
          onChange={(event) => setPalaceName(event.target.value)}
          maxLength={80}
          autoFocus
          className="paper-input mb-4"
        />
        <div className="flex gap-3">
          <button type="submit" disabled={isLoading} className="flex-1 paper-btn paper-btn-primary">
            {isLoading ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onClose} className="flex-1 paper-btn">Cancel</button>
        </div>
      </form>
    </div>
  );
}

export default function ExplorerHUD() {
  const nodes = useMemoryPalace((state) => state.nodes);
  const rooms = useMemoryPalace((state) => state.rooms);
  const selectedNodeId = useMemoryPalace((state) => state.selectedNodeId);
  const palaceName = useMemoryPalace((state) => state.palaceName);
  const currentPalaceId = useMemoryPalace((state) => state.currentPalaceId);
  const dueCount = useMemoryPalace((state) => state.getDueCount());
  const startReviewSession = useMemoryPalace((state) => state.startReviewSession);
  const reset = useMemoryPalace((state) => state.reset);
  const notice = useMemoryPalace((state) => state.notice);
  const setNotice = useMemoryPalace((state) => state.setNotice);

  const hideUI = useNavState((state) => state.hideUI);
  const toggleHideUI = useNavState((state) => state.toggleHideUI);
  const freeNavigation = useNavState((state) => state.freeNavigation);
  const currentNodeIndex = useNavState((state) => state.currentNodeIndex);
  const goTo = useNavState((state) => state.goTo);

  const roomId = useMultiplayer((state) => state.roomId);
  const companions = useMultiplayer((state) => state.remotePlayers.length);
  const leave = useMultiplayer((state) => state.leave);

  const [dialog, setDialog] = useState<"save" | "together" | null>(null);

  if (hideUI) {
    return (
      <button onClick={toggleHideUI} className="fixed bottom-4 left-4 paper-btn text-sm">
        Show panels (H)
      </button>
    );
  }

  const selectedIndex = nodes.findIndex((node) => node.id === selectedNodeId);

  return (
    <>
      {dialog === "save" && <SaveDialog onClose={() => setDialog(null)} />}
      {dialog === "together" && <MultiplayerPanel onClose={() => setDialog(null)} />}

      <header
        className="paper-card-overlay p-3 md:p-4 top-2 inset-x-2 md:top-4 md:left-4 md:right-auto md:w-72"
        style={{ position: "fixed" }}
      >
        <h1 className="text-lg md:text-xl paper-title truncate">{palaceName || "My palace"}</h1>
        <p className="paper-text text-sm mb-3" style={{ color: "#555" }}>
          {nodes.length} memories in {rooms.length} {rooms.length === 1 ? "room" : "rooms"}
          {currentPalaceId && <span style={{ color: "#1c7a48" }}> · Saved</span>}
        </p>
        <div className="grid grid-cols-4 md:grid-cols-2 gap-2 text-sm [&>button]:!px-2 [&>button]:!text-sm">
          <button onClick={startReviewSession} disabled={dueCount === 0} className="paper-btn paper-btn-primary">
            Review<span className="hidden md:inline"> {dueCount > 0 ? `(${dueCount})` : ""}</span>
          </button>
          <button onClick={() => setDialog("save")} className="paper-btn">Save</button>
          <button onClick={() => setDialog("together")} className="paper-btn">
            {roomId ? `${companions + 1} here` : "Invite"}
          </button>
          <button
            onClick={() => {
              if (roomId) leave();
              reset();
            }}
            className="paper-btn"
          >
            New
          </button>
        </div>
      </header>

      {notice && (
        <div
          role="status"
          className="paper-card-overlay p-3 flex gap-3 items-start z-40 top-36 inset-x-2 md:top-4 md:inset-x-auto md:left-1/2 md:-translate-x-1/2 md:w-96"
          style={{ position: "fixed" }}
        >
          <p className="paper-text text-sm flex-1">{notice}</p>
          <button onClick={() => setNotice("")} aria-label="Close" className="paper-text hover:opacity-60">✕</button>
        </div>
      )}

      <Controls freeRoam={freeNavigation} />

      {selectedIndex >= 0 && !freeNavigation ? (
        <MemoryCard key={nodes[selectedIndex].id} node={nodes[selectedIndex]} index={selectedIndex} />
      ) : (
        !freeNavigation && (
          <button
            onClick={() => goTo(currentNodeIndex)}
            className="fixed bottom-4 left-1/2 -translate-x-1/2 paper-btn paper-btn-primary"
          >
            Start walking
          </button>
        )
      )}
    </>
  );
}
