import { useState, type FormEvent } from "react";
import { useMultiplayer } from "@/lib/hooks/useMultiplayer";

/** What somebody sees when they open an invite link. */
export default function JoinRoom({ roomId, onLeave }: { roomId: string; onLeave: () => void }) {
  const [name, setName] = useState("");
  const status = useMultiplayer((state) => state.status);
  const error = useMultiplayer((state) => state.error);
  const join = useMultiplayer((state) => state.join);
  const leave = useMultiplayer((state) => state.leave);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim()) join(roomId, name.trim());
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center p-4" style={{ backgroundColor: "#f5f0e1" }}>
      <form onSubmit={submit} className="paper-card p-8 w-full max-w-md">
        <h1 className="paper-title text-2xl mb-2">You're invited to a memory palace</h1>
        <p className="paper-text mb-6" style={{ color: "#555" }}>
          Walk through it together. Everyone in the palace sees your name.
        </p>
        <label htmlFor="visitor-name" className="paper-label">Your name</label>
        <input
          id="visitor-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={30}
          required
          autoFocus
          className="paper-input mb-4"
        />
        {error && <p role="alert" className="paper-text text-sm mb-4" style={{ color: "#a22" }}>{error}</p>}
        <div className="flex gap-3">
          <button type="submit" disabled={status === "connecting"} className="flex-1 paper-btn paper-btn-primary">
            {status === "connecting" ? "Going in…" : "Go in"}
          </button>
          <button type="button" onClick={() => { leave(); onLeave(); }} className="flex-1 paper-btn">
            Build my own
          </button>
        </div>
      </form>
    </div>
  );
}
