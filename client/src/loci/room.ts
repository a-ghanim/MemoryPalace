import * as THREE from "three";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import type { Vec } from "./model";

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * One place you can stand in. You stand at a spot and turn to look; going to the next stop
 * glides you there. Pins live in the page, laid over the room where their points fall.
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
  /** 1 when a card covers part of the screen, so the spot is framed beside it. */
  frameShift = 0;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  onFrame: (project: (point: Vec) => { x: number; y: number; seen: boolean }) => void = () => {};

  constructor(private host: HTMLElement, url: string, upright = false) {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.camera = new THREE.PerspectiveCamera(this.fov(), 1, 0.01, 200);
    host.appendChild(this.renderer.domElement);
    this.scene.add(new SparkRenderer({ renderer: this.renderer }));
    this.splat = new SplatMesh({ url });
    // The Spark sample scenes are stored with y pointing down; rooms Atlas builds are already upright.
    if (!upright) this.splat.quaternion.set(1, 0, 0, 0);
    this.scene.add(this.splat);
    this.ready = this.splat.initialized.then(() => undefined);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(host);
    this.renderer.setAnimationLoop((time) => this.frame(time));
  }

  private fov() {
    return innerWidth < innerHeight ? 78 : 62;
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
    // A slow breath, so the room reads as space rather than a picture.
    const sway = this.calm ? 0 : Math.sin(time / 2400) * 0.012;
    this.camera.position.copy(this.from);
    this.camera.position.y += sway;
    this.camera.lookAt(this.to);
    // Leave room for the card: the spot sits left of centre on a wide screen, above it on a tall one.
    const tall = this.host.clientHeight > this.host.clientWidth;
    this.camera.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), this.yaw + (tall ? 0 : -0.16 * this.frameShift));
    this.camera.rotateX(this.pitch + (tall ? -0.22 * this.frameShift : 0));
    this.renderer.render(this.scene, this.camera);
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const point = new THREE.Vector3();
    this.onFrame((p) => {
      point.set(...p).project(this.camera);
      return { x: (point.x * 0.5 + 0.5) * w, y: (-point.y * 0.5 + 0.5) * h, seen: point.z < 1 && Math.abs(point.x) < 1.15 && Math.abs(point.y) < 1.15 };
    });
  }

  dispose() {
    this.stopped = true;
    this.renderer.setAnimationLoop(null);
    this.splat.dispose?.();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
