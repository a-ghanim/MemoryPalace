import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Vec } from "./model";
import type { Room } from "./room";
import { Floor, type FloorMap } from "./floor";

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
 * Keys that walk, as [ahead, right, turn left], by where they sit on the keyboard, so they work on
 * an Arabic or any other layout. The left and right arrows are left to step between stops.
 * Letters act only while the room has focus (it takes it when you press on it), so typing or
 * speaking a letter elsewhere never walks; the up and down arrows walk wherever focus is.
 */
const WALK_KEYS: Record<string, [number, number, number]> = {
  ArrowUp: [1, 0, 0], ArrowDown: [-1, 0, 0],
  KeyW: [1, 0, 0], KeyS: [-1, 0, 0], KeyA: [0, -1, 0], KeyD: [0, 1, 0], KeyQ: [0, 0, 1], KeyE: [0, 0, -1],
};

/**
 * The room, filling the window, with pins laid over it. Drag to look around. A tap that is not a
 * drag is passed on with the point in the room it landed on. In a room with a floor map, `walk`
 * lets you walk: "keys" with the keyboard only, true with a tap on the floor as well.
 */
export const Stage = forwardRef<
  StageHandle,
  { url: string; upright?: boolean; sharp?: number; poster?: string; floor?: FloorMap; walk?: boolean | "keys"; onWalked?: (walked: boolean) => void; pins: Pin[]; onTap?: (at: Vec, x: number, y: number) => void; start: { from: Vec; to: Vec } }
>(
  function Stage({ url, upright, sharp, poster, floor, walk = false, onWalked, pins, onTap, start }, ref) {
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
          made = new Room(host.current!, url, upright, sharp ? { half: sharp, axis } : null, floor ? new Floor(floor) : null);
          made.onWalked = (on) => walkedRef.current?.(on);
          walkedRef.current?.(false);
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
    }, [url, upright, floor]);

    const walkedRef = useRef(onWalked);
    walkedRef.current = onWalked;

    // Walking keys, held down: tracked by keydown and keyup, and all let go when the window loses focus.
    useEffect(() => {
      if (!walk || !floor) return;
      const down = new Set<string>();
      const apply = () => {
        const sum = [0, 0, 0];
        for (const key of down) WALK_KEYS[key].forEach((v, i) => (sum[i] += v));
        room.current?.move(Math.sign(sum[0]), Math.sign(sum[1]), Math.sign(sum[2]));
      };
      const press = (event: KeyboardEvent) => {
        const key = event.code;
        // With Cmd down a Mac sends no keyup for the other keys, so a shortcut lets go of them all.
        if (event.metaKey || event.ctrlKey || event.altKey) return clear();
        if (!(key in WALK_KEYS)) return;
        if ((event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
        if (key.startsWith("Key") && document.activeElement !== host.current) return;
        event.preventDefault();
        down.add(key);
        apply();
      };
      const lift = (event: KeyboardEvent) => {
        if (down.delete(event.code)) apply();
      };
      const clear = () => {
        down.clear();
        apply();
      };
      addEventListener("keydown", press);
      addEventListener("keyup", lift);
      addEventListener("blur", clear);
      document.addEventListener("visibilitychange", clear);
      return () => {
        removeEventListener("keydown", press);
        removeEventListener("keyup", lift);
        removeEventListener("blur", clear);
        document.removeEventListener("visibilitychange", clear);
        clear();
      };
    }, [walk, floor]);

    // Drag to turn; a short press without moving is a tap.
    const press = useRef<{ x: number; y: number; moved: boolean; id: number } | null>(null);
    return (
      <div className="stage">
        <div
          ref={host}
          className="stage-room"
          {...(walk && floor
            ? { tabIndex: 0, role: "group", "aria-roledescription": "room", "aria-label": "The room. Arrow keys up and down, or W A S D, walk; Q and E turn." }
            : {})}
          onPointerDown={(event) => {
            if (walk && floor) host.current?.focus({ preventScroll: true });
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
            if (!p || p.moved || !room.current) return;
            if (!onTap) {
              if (walk === true) room.current.walkTo(event.clientX, event.clientY);
              return;
            }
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
