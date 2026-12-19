import * as THREE from "three";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import type { Vec } from "./model";
import type { Floor } from "./floor";

/** Walking pace, metres a second. */
const PACE = 1.4;
/** How far from a tapped thing you stop, in metres: near enough to see it, far enough that it is sharp. */
const VIEW = 1.5;
/** Turning by key, radians a second. */
const SPIN = 1.4;
/** Which way you face, as a turn about the vertical from facing -Z and a tilt up from level. */
const heading = (d: THREE.Vector3) => ({ turn: Math.atan2(-d.x, -d.z), tilt: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)) });
const facing = (turn: number, tilt: number) => new THREE.Vector3(-Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), -Math.cos(turn) * Math.cos(tilt));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * One place you can stand in. You stand at a spot and turn to look; going to the next stop
 * glides you there. In a room with a floor map you can also walk: hold a key, or tap a spot and
 * be walked there round whatever is in the way, turning to face it. Pins live in the page, laid over the room
 * where their points fall.
 */
export class Room {
  readonly ready: Promise<void>;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private splat: SplatMesh;
  private raycaster = new THREE.Raycaster();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3(0, 0, -1);
  private flight: { from: THREE.Vector3; to: THREE.Vector3; aimFrom: THREE.Vector3; aimTo: THREE.Vector3; start: number; time: number } | null = null;
  /** Turning by drag, on top of where the stop faces. */
  private yaw = 0;
  private pitch = 0;
  private stopped = false;
  /** When the last frame was drawn, so the spring-back runs on time, not on frames. */
  private last = 0;
  /** A finger or the mouse is down on the room. Past the edge the view gives a little while held, and springs back after. */
  private held = false;
  /** 1 when a card covers part of the screen, so the spot is framed beside it. */
  frameShift = 0;
  /** 1 when a panel covers the lower part of a tall screen, so the room is framed in the strip above it. */
  panelShift = 0;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** The room has opened; until then keys and taps do nothing. */
  private opened = false;
  /** Keys held down, each -1, 0 or 1: ahead, to the right, and turning left. */
  private keys = { ahead: 0, right: 0, spin: 0 };
  private pace = new THREE.Vector2();
  /**
   * A walk to a tapped spot: the corners left to pass at walking pace, how far it is in all and
   * how far gone, and the turn from where you faced to where you will face, made as you go.
   */
  private stroll: { path: THREE.Vector3[]; total: number; gone: number; start: number; from: { turn: number; tilt: number }; to: { turn: number; tilt: number } } | null = null;
  private probe = new THREE.PerspectiveCamera();
  /** Moved off where the last go() put you. */
  private walked = false;
  /** How far off the free floor you may stand: where the last stop put you, shrinking as you leave it. Null until worked out. */
  private slack: number | null = null;
  onWalked: (walked: boolean) => void = () => {};
  onFrame: (project: (point: Vec) => { x: number; y: number; seen: boolean }) => void = () => {};

  /**
   * `sharp`: the cone, around the way the photo looked (`axis`, a turn about the vertical from
   * facing -Z), in which the room is sharp. The view is kept inside it; null lets you turn all round.
   */
  constructor(private host: HTMLElement, url: string, upright = false, private sharp: { half: number; axis: number } | null = null, private floor: Floor | null = null) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.camera = new THREE.PerspectiveCamera(this.fov(), 1, 0.01, 200);
    host.appendChild(this.renderer.domElement);
    this.scene.add(new SparkRenderer({ renderer: this.renderer }));
    this.splat = new SplatMesh({ url });
    // The Spark sample scenes are stored with y pointing down; rooms Atlas builds are already upright.
    if (!upright) this.splat.quaternion.set(1, 0, 0, 0);
    this.scene.add(this.splat);
    this.ready = this.splat.initialized.then(() => void (this.opened = true));
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", (event) => (this.calm = event.matches));
    this.resize();
    new ResizeObserver(() => this.resize()).observe(host);
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  /**
   * A tall phone screen sees 78°, which is more than the sharp part of the room, so there the
   * view is kept to where it stands. A wide screen sees 54° high: narrow enough that the soft
   * floor and the guessed ceiling fall outside the frame at the home view, and the view can still
   * turn about 13° either way and tilt about 5° before it reaches the edge of what is sharp.
   */
  private fov() {
    return innerWidth < innerHeight ? 78 : 54;
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = this.fov();
    this.camera.updateProjectionMatrix();
  }

  /** Stand at `from`, facing `to`. Glides there unless told to jump. */
  go(from: Vec, to: Vec, jump = false) {
    const [next, aim] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
    this.yaw = this.pitch = 0;
    this.stroll = null;
    this.pace.set(0, 0);
    this.slack = null;
    this.setWalked(false);
    if (jump || this.calm) {
      this.flight = null;
      this.from.copy(next);
      this.to.copy(aim);
      return;
    }
    const time = 650 + Math.min(900, this.from.distanceTo(next) * 500 + this.to.clone().sub(this.from).angleTo(aim.clone().sub(next)) * 260);
    this.flight = { from: this.from.clone(), to: next, aimFrom: this.to.clone(), aimTo: aim, start: performance.now(), time };
  }

  /** Turn by a drag of so many pixels. */
  turn(dx: number, dy: number) {
    const k = (this.camera.fov * Math.PI) / 180 / this.host.clientHeight;
    this.yaw = THREE.MathUtils.clamp(this.yaw - dx * k, -Math.PI, Math.PI);
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * k, -1.1, 1.1);
  }

  get canWalk() {
    return this.floor !== null;
  }

  /** Hold or let go of the walking keys: each -1, 0 or 1. A key ends a glide or a walk where it is. */
  move(ahead: number, right: number, spin = 0) {
    this.keys = { ahead, right, spin };
    if (!ahead && !right && !spin) return;
    this.flight = null;
    if (this.stroll) {
      this.stroll = null;
      this.pace.set(0, 0);
    }
  }

  /** Where you face now, drag included and the card's framing left out. */
  private aim(): THREE.Vector3 {
    this.probe.position.copy(this.from);
    this.probe.lookAt(this.to);
    this.probe.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.yaw);
    this.probe.rotateX(this.pitch);
    return this.probe.getWorldDirection(new THREE.Vector3());
  }

  /**
   * Walk to a spot on the screen, round what is in the way, turning to face it. A spot on the floor
   * takes you there, facing the way you went. A thing takes you to about 1.5 m from it, facing it;
   * nearer than that, you only turn to it. Returns false when there is nowhere to go (the sky).
   */
  walkTo(x: number, y: number): boolean {
    if (!this.floor || !this.opened) return false;
    const hit = this.pick(x, y);
    // The room's own hit test can miss (a thin or see-through part). Then walk the way of the tap,
    // as far as the floor goes, and face that way.
    const ray = this.raycaster.ray.direction.clone();
    // A tap during a glide between stops ends it where it is.
    this.flight = null;
    const here = { x: this.from.x, z: this.from.z };
    const thing = !!hit && hit[1] > 0.25;
    let goal = hit ? { x: hit[0], z: hit[2] } : here;
    if (!hit) {
      const flat = Math.hypot(ray.x, ray.z);
      if (flat < 0.1) return false;
      for (let d = 0.1; d <= 8; d += 0.1) {
        const p = { x: here.x + (ray.x / flat) * d, z: here.z + (ray.z / flat) * d };
        if (!this.floor.free(p)) break;
        goal = p;
      }
    } else if (thing) {
      const [dx, dz] = [here.x - hit[0], here.z - hit[2]];
      const far = Math.hypot(dx, dz) || 1;
      goal = far <= VIEW ? here : { x: hit[0] + (dx / far) * VIEW, z: hit[2] + (dz / far) * VIEW };
    }
    const corners = goal === here ? [here] : this.floor.route(here, goal);
    if (!corners) return false;
    const eye = this.from.y;
    const path = corners.slice(1).map((c) => new THREE.Vector3(c.x, eye, c.z));
    const end = path.length ? path[path.length - 1] : this.from.clone();
    const was = heading(this.aim());
    let will = was;
    if (!hit) {
      will = { turn: heading(ray).turn, tilt: THREE.MathUtils.clamp(heading(ray).tilt, -0.5, 0.5) };
    } else if (thing) {
      // Face the thing, not tilted further than about 30° up or down.
      const look = heading(new THREE.Vector3(...hit).sub(end).normalize());
      will = { turn: look.turn, tilt: THREE.MathUtils.clamp(look.tilt, -0.5, 0.5) };
    } else if (path.length) {
      const before = path.length > 1 ? path[path.length - 2] : this.from;
      const leg = new THREE.Vector3(end.x - before.x, 0, end.z - before.z);
      if (leg.lengthSq() > 1e-4) will = { turn: heading(leg.normalize()).turn, tilt: was.tilt };
    }
    let total = 0;
    path.forEach((p, i) => (total += Math.hypot(p.x - (i ? path[i - 1] : this.from).x, p.z - (i ? path[i - 1] : this.from).z)));
    if (total < 0.05 && Math.abs(wrap(will.turn - was.turn)) < 0.05 && Math.abs(will.tilt - was.tilt) < 0.05) return false;
    // From here on the way you face is carried by `to` alone.
    this.yaw = this.pitch = 0;
    this.to.copy(this.from).add(facing(was.turn, was.tilt));
    this.keys = { ahead: 0, right: 0, spin: 0 };
    this.pace.set(0, 0);
    this.setWalked(true);
    if (this.calm) {
      this.from.copy(end);
      this.to.copy(end).add(facing(will.turn, will.tilt));
      return true;
    }
    this.stroll = { path, total, gone: 0, start: performance.now(), from: was, to: will };
    return true;
  }

  private setWalked(on: boolean) {
    if (on === this.walked) return;
    this.walked = on;
    this.onWalked(on);
  }

  /** Move where you stand and what you face by the same amount, so the view keeps its heading. */
  private shift(by: THREE.Vector3) {
    if (by.lengthSq() === 0) return;
    this.from.add(by);
    this.to.add(by);
    this.setWalked(true);
  }

  private walk(dt: number) {
    if (!this.floor || this.flight || !this.opened) return;
    if (this.stroll) {
      // Speed up over about 300 ms, and slow down over the last half metre.
      const st = this.stroll;
      const next = st.path[0];
      if (next) {
        const gap = Math.hypot(next.x - this.from.x, next.z - this.from.z);
        const left = st.total - st.gone;
        const speed = Math.min(this.pace.length() + (PACE * dt) / 0.3, PACE, Math.max(0.3, (left / 0.5) * PACE));
        this.pace.set(speed, 0);
        const go = Math.min(gap, speed * dt);
        if (gap > 0) this.shift(new THREE.Vector3(((next.x - this.from.x) / gap) * go, 0, ((next.z - this.from.z) / gap) * go));
        st.gone += go;
        if (gap - go < 1e-3) st.path.shift();
      }
      // Turn as you go: by the distance walked, or over 600 ms when you only turn.
      const k = st.path.length ? (st.total > 0.05 ? Math.min(1, st.gone / st.total) : 1) : st.total > 0.05 ? 1 : Math.min(1, (performance.now() - st.start) / 600);
      const e = ease(k);
      this.to.copy(this.from).add(facing(st.from.turn + wrap(st.to.turn - st.from.turn) * e, st.from.tilt + (st.to.tilt - st.from.tilt) * e));
      if (k >= 1) {
        this.stroll = null;
        this.pace.set(0, 0);
      }
      return;
    }
    if (this.keys.spin) this.yaw += this.keys.spin * SPIN * dt;
    // Keys: speed up and slow down over about 150 ms, heading where you look.
    const ahead = new THREE.Vector3();
    this.camera.getWorldDirection(ahead);
    ahead.y = 0;
    if (ahead.lengthSq() < 1e-6) return;
    ahead.normalize();
    const right = new THREE.Vector3(-ahead.z, 0, ahead.x);
    const want = new THREE.Vector2(ahead.x * this.keys.ahead + right.x * this.keys.right, ahead.z * this.keys.ahead + right.z * this.keys.right);
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(PACE);
    const k = this.calm ? 1 : 1 - Math.exp(-dt / 0.05);
    this.pace.lerp(want, k);
    if (this.pace.lengthSq() < 1e-4) return this.pace.set(0, 0);
    this.slack ??= this.floor.offBy({ x: this.from.x, z: this.from.z });
    const at = this.floor.step({ x: this.from.x, z: this.from.z }, this.pace.x * dt, this.pace.y * dt, this.slack);
    this.shift(new THREE.Vector3(at.x - this.from.x, 0, at.z - this.from.z));
    if (this.slack > 0) this.slack = Math.min(this.slack, this.floor.offBy(at));
  }

  hold(on: boolean) {
    this.held = on;
  }

  /** Where you are standing and looking now, to keep as a stop's view. */
  view(): { from: Vec; to: Vec } {
    const ahead = new THREE.Vector3();
    this.camera.getWorldDirection(ahead);
    return { from: this.camera.position.toArray() as Vec, to: this.camera.position.clone().add(ahead).toArray() as Vec };
  }

  /** The point in the room under a spot on the screen, if it hits anything. */
  pick(x: number, y: number): Vec | null {
    const box = this.host.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), this.camera);
    const hit = this.raycaster.intersectObject(this.splat, false)[0];
    return hit ? (hit.point.toArray().map((v) => +v.toFixed(3)) as Vec) : null;
  }

  private frame(time: number) {
    if (this.stopped) return;
    if (this.flight) {
      const f = this.flight;
      const t = Math.min(1, (performance.now() - f.start) / f.time);
      const k = ease(t);
      this.from.lerpVectors(f.from, f.to, k);
      this.to.lerpVectors(f.aimFrom, f.aimTo, k);
      if (t >= 1) this.flight = null;
    }
    const dt = this.last ? Math.min(0.1, Math.max(0, (time - this.last) / 1000)) : 1 / 60;
    this.last = time;
    this.walk(dt);
    // A slow breath, so the room reads as space rather than a picture.
    const sway = this.calm ? 0 : Math.sin(time / 2400) * 0.012;
    this.camera.position.copy(this.from);
    this.camera.position.y += sway;
    this.camera.lookAt(this.to);
    // Leave room for the card: the spot sits left of centre on a wide screen, above it on a tall one.
    const tall = this.host.clientHeight > this.host.clientWidth;
    const turnShift = tall ? -0.08 * this.panelShift : -0.16 * this.frameShift;
    const tiltShift = tall ? -0.22 * this.frameShift - 0.4 * this.panelShift : 0;
    const [yaw, pitch] = this.sharp ? this.keepInside(this.sharp, turnShift, tiltShift, dt) : [this.yaw, this.pitch];
    this.camera.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), yaw + turnShift);
    this.camera.rotateX(pitch + tiltShift);
    this.renderer.render(this.scene, this.camera);
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const point = new THREE.Vector3();
    this.onFrame((p) => {
      point.set(...p).project(this.camera);
      return { x: (point.x * 0.5 + 0.5) * w, y: (-point.y * 0.5 + 0.5) * h, seen: point.z < 1 && Math.abs(point.x) < 1.15 && Math.abs(point.y) < 1.15 };
    });
  }

  /**
   * Keep the view inside the sharp part of the room. Turned past the edge while held, it gives a
   * little, harder the further you push, and springs back when let go. A stop that already faces
   * past the edge keeps its view; you can only turn back from it. Returns the turn and tilt to show.
   */
  private keepInside(sharp: { half: number; axis: number }, turnShift: number, tiltShift: number, dt: number): [number, number] {
    const halfHigh = (this.camera.fov * Math.PI) / 360;
    const halfWide = Math.atan(Math.tan(halfHigh) * this.camera.aspect);
    const ahead = this.to.clone().sub(this.camera.position);
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const give = 0.05;
    // The edge of the sharp part is itself a little soft, so the view stops about a degree short of it.
    const edge = 0.015;
    // Spring back by elapsed time (about 80 ms to close most of the gap), the same at 30 and 144 Hz.
    const back = this.calm ? 1 : 1 - Math.exp(-dt / 0.08);
    const settle = (base: number, offset: number, lo: number, hi: number): [number, number] => {
      const [low, high] = [Math.min(lo, base), Math.max(hi, base)];
      let at = THREE.MathUtils.clamp(base + offset, low - 3 * give, high + 3 * give);
      if (!this.held) at += (THREE.MathUtils.clamp(at, low, high) - at) * back;
      const shown = at > high ? high + give * Math.tanh((at - high) / give) : at < low ? low - give * Math.tanh((low - at) / give) : at;
      return [at - base, shown - base];
    };
    const baseTurn = wrap(Math.atan2(-ahead.x, -ahead.z) - sharp.axis) + turnShift;
    const turnLimit = Math.max(0, sharp.half - halfWide - edge);
    const [yaw, shownYaw] = settle(baseTurn, this.yaw, -turnLimit, turnLimit);
    // Up and down: the photo saw about 32° above and below eye level; the ceiling and floor past that are guessed.
    const baseTilt = Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)) + tiltShift;
    const tiltLimit = 0.56 - halfHigh - edge;
    // On a tall phone screen the strip above the panel is all you see, and tilting up soon shows the guessed ceiling: three degrees up from where it stands.
    const tiltUp = this.camera.aspect < 1 ? Math.min(tiltLimit, baseTilt + 0.052) : tiltLimit;
    const [pitch, shownPitch] = settle(baseTilt, this.pitch, -tiltLimit, tiltUp);
    this.yaw = yaw;
    this.pitch = pitch;
    return [shownYaw, shownPitch];
  }

  dispose() {
    this.stopped = true;
    this.renderer.setAnimationLoop(null);
    this.splat.dispose?.();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

