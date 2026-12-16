import { useState, type FormEvent } from "react";
import { inviteLink, useMultiplayer } from "@/lib/hooks/useMultiplayer";

/** Shares the palace on screen: first your name, then a link to send. */
export default function MultiplayerPanel({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const { status, roomId, you, remotePlayers, error, share, leave } = useMultiplayer();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) share(name.trim());
  };

  const copy = async () => {
    await navigator.clipboard.writeText(inviteLink(roomId!));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 animate-fade-in" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Walk together"
        className="paper-card p-6 max-w-md w-full mx-4 animate-expand-in"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl paper-title">Walk together</h2>
          <button onClick={onClose} aria-label="Close" className="paper-text hover:opacity-60 text-xl">✕</button>
        </div>

        {roomId ? (
          <>
            <p className="paper-text mb-3">Send this link. Whoever opens it walks in here with you.</p>
            <div className="flex gap-2 mb-5">
              <input readOnly aria-label="Invite link" value={inviteLink(roomId)} className="paper-input flex-1 min-w-0" onFocus={(event) => event.target.select()} />
              <button onClick={copy} className="paper-btn paper-btn-primary">{copied ? "Copied" : "Copy"}</button>
            </div>
            <span className="paper-label">In the palace</span>
            <ul className="space-y-2 mb-5">
              {[{ ...you!, name: `${you!.name} (you)` }, ...remotePlayers].map((player) => (
                <li key={player.id} className="flex items-center gap-2 paper-text">
                  <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: player.color }} />
                  <span className="truncate">{player.name}</span>
                </li>
              ))}
            </ul>
            <button onClick={leave} className="w-full paper-btn paper-btn-danger">Leave</button>
          </>
        ) : (
          <form onSubmit={submit}>
            <p className="paper-text mb-4">
              Get a link to this palace. Anyone who opens it gets a copy to walk through and sees where you are standing.
            </p>
            <label htmlFor="player-name" className="paper-label">Your name</label>
            <input
              id="player-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={30}
              required
              autoFocus
              className="paper-input mb-4"
            />
            {error && <p role="alert" className="paper-text text-sm mb-4" style={{ color: "#a22" }}>{error}</p>}
            <button type="submit" disabled={status === "connecting"} className="w-full paper-btn paper-btn-primary">
              {status === "connecting" ? "Opening…" : "Get a link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
