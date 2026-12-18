import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Vec } from "./model";
import type { Room } from "./room";

export interface Pin {
  id: string;
  at: Vec;
  className: string;
  children: ReactNode;
}

export interface StageHandle {
  /** `framed`: a card covers part of the screen; "panel": a panel covers the lower part of a phone screen. */
  go: (from: Vec, to: Vec, jump?: boolean, framed?: boolean | "panel") => void;
  view: () => { from: Vec; to: Vec } | null;
}

/**
 * The room, filling the window, with pins laid over it. Drag to look around. A tap that is not a
 * drag is passed on with the point in the room it landed on.
 */
export const Stage = forwardRef<StageHandle, { url: string; upright?: boolean; sharp?: number; poster?: string; pins: Pin[]; onTap?: (at: Vec, x: number, y: number) => void; start: { from: Vec; to: Vec } }>(
  function Stage({ url, upright, sharp, poster, pins, onTap, start }, ref) {
    const host = useRef<HTMLDivElement>(null);
    const room = useRef<Room | null>(null);
    const nodes = useRef(new Map<string, HTMLDivElement>());
    const pinsRef = useRef(pins);
    pinsRef.current = pins;
    const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
    // The cover fades out once the room is ready, then goes.
    const [covered, setCovered] = useState(true);
    useEffect(() => {
      if (state !== "ready") return setCovered(true);
      const t = setTimeout(() => setCovered(false), 500);
      return () => clearTimeout(t);
    }, [state]);
    const queued = useRef<{ from: Vec; to: Vec; jump?: boolean; framed?: boolean | "panel" }>({ ...start, jump: true });

    useImperativeHandle(ref, () => ({
      go: (from, to, jump, framed = false) => {
        if (room.current) {
          room.current.frameShift = framed === true ? 1 : 0;
          room.current.panelShift = framed === "panel" ? 1 : 0;
          room.current.go(from, to, jump);
        } else queued.current = { from, to, jump: true, framed };
      },
      view: () => room.current?.view() ?? null,
    }));

    useEffect(() => {
      let made: Room | null = null;
      let gone = false;
      setState("loading");
      import("./room")
        .then(({ Room }) => {
          if (gone) return;
          // The photo looked the way you face at the door; the room is sharp around that.
          const axis = Math.atan2(-(start.to[0] - start.from[0]), -(start.to[2] - start.from[2]));
          made = new Room(host.current!, url, upright, sharp ? { half: sharp, axis } : null);
          room.current = made;
          made.frameShift = queued.current.framed === true ? 1 : 0;
          made.panelShift = queued.current.framed === "panel" ? 1 : 0;
          made.go(queued.current.from, queued.current.to, true);
          made.onFrame = (project) => {
            for (const pin of pinsRef.current) {
              const node = nodes.current.get(pin.id);
              if (!node) continue;
              const { x, y, seen } = project(pin.at);
              node.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
              node.style.visibility = seen ? "visible" : "hidden";
              node.classList.toggle("on-left", x > (host.current?.clientWidth ?? 0) * 0.58);
            }
          };
          return made.ready;
        })
        // Wait for the room's first frames to be drawn before the cover goes.
        .then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
        .then(() => !gone && setState("ready"))
        .catch((error) => {
          console.error(error);
          if (!gone) setState("failed");
        });
      return () => {
        gone = true;
        made?.dispose();
        room.current = null;
      };
    }, [url, upright]);

    // Drag to turn; a short press without moving is a tap.
    const press = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null);
    return (
      <div className="stage">
        <div
          ref={host}
          className="stage-room"
          onPointerDown={(event) => {
            press.current = { x: event.clientX, y: event.clientY, moved: false, id: event.pointerId };
            (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
            room.current?.hold(true);
          }}
          onPointerMove={(event) => {
            const p = press.current;
            if (!p || p.id !== event.pointerId) return;
            const [dx, dy] = [event.clientX - p.x, event.clientY - p.y];
            if (!p.moved && Math.hypot(dx, dy) < 6) return;
            p.moved = true;
            room.current?.turn(dx, dy);
            p.x = event.clientX;
            p.y = event.clientY;
          }}
          onPointerCancel={() => {
            press.current = null;
            room.current?.hold(false);
          }}
          onPointerUp={(event) => {
            const p = press.current;
            press.current = null;
            room.current?.hold(false);
            if (!p || p.moved || !onTap || !room.current) return;
            const at = room.current.pick(event.clientX, event.clientY);
            if (at) onTap(at, event.clientX, event.clientY);
          }}
        />
        <div className="pins" aria-hidden={pins.length === 0}>
          {pins.map((pin) => (
            <div
              key={pin.id}
              className={`pin ${pin.className}`}
              ref={(node) => (node ? nodes.current.set(pin.id, node) : nodes.current.delete(pin.id))}
              style={{ visibility: "hidden" }}
            >
              {pin.children}
            </div>
          ))}
        </div>
        {covered && (
          <div
            className={`stage-cover${poster ? " has-poster" : ""}${state === "ready" ? " is-leaving" : ""}`}
            style={poster ? ({ "--poster": `url("${poster}")` } as CSSProperties) : undefined}
            role="status"
          >
            <span className="stage-cover-text">
              {state === "loading" ? "Opening the room…" : state === "failed" ? "This room didn't open. It needs WebGL 2; try another browser." : ""}
            </span>
          </div>
        )}
      </div>
    );
  },
);
