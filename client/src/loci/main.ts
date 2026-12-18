import * as THREE from "three";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import { PALACE } from "./palace";
import "./loci.css";

const params = new URLSearchParams(location.search);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 200);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
const stage = document.getElementById("stage")!;
stage.appendChild(renderer.domElement);
scene.add(new SparkRenderer({ renderer }));

const room = new SplatMesh({ url: `/sample/${params.get("room") ?? "flat.spz"}` });
// Rooms Atlas builds are upright. Spark's sample scenes (kept out of the build, in harness/scenes)
// are stored with y pointing down: copy one into client/public/sample and add ?flip.
if (params.has("flip")) room.quaternion.set(1, 0, 0, 0);
scene.add(room);

const look = (x: number, y: number, z: number, tx: number, ty: number, tz: number) => {
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
};
look(0, 0, 0, 0, 0, -1);

// --- The overlay -------------------------------------------------------------------------------
type Mode = "study" | "recall";
const mode = (params.get("mode") as Mode) ?? "study";
const current = Number(params.get("stop") ?? 2);
const recalled = new Set((params.get("done") ?? "0,1").split(",").filter(Boolean).map(Number));

const layer = document.createElement("div");
layer.className = `layer is-${mode}`;
stage.appendChild(layer);
const html = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const header = document.createElement("header");
header.className = "bar";
header.innerHTML = `
  <div class="bar-title"><span class="mark" aria-hidden="true"></span><span>${html(PALACE.title)}</span></div>
  <div class="bar-place">${html(PALACE.place)} · ${PALACE.stops.length} stops</div>
  <div class="bar-mode">${mode === "study" ? "Walk" : "Recall"}</div>`;
layer.appendChild(header);

const pins = PALACE.stops.map((stop, i) => {
  const pin = document.createElement("div");
  const state = mode === "study" ? "shown" : recalled.has(i) ? "recalled" : i === current ? "asking" : "blank";
  pin.className = `pin is-${state}`;
  const label =
    state === "shown"
      ? `<div class="card"><div class="card-answer">${html(stop.answer)}</div><div class="card-image">${html(stop.image)}</div></div>`
      : state === "recalled"
        ? `<div class="tag">${html(stop.answer)}</div>`
        : "";
  pin.innerHTML = `<span class="dot">${i + 1}</span>${label}`;
  layer.appendChild(pin);
  return { pin, point: new THREE.Vector3(...stop.at) };
});

if (mode === "recall") {
  const stop = PALACE.stops[current];
  const ask = document.createElement("section");
  ask.className = "ask";
  ask.innerHTML = `
    <div class="ask-where">Stop ${current + 1} of ${PALACE.stops.length} · ${html(stop.spot)}</div>
    <h1 class="ask-q">What is waiting at ${html(stop.spot)}?</h1>
    <div class="ask-typed"><span>oculomotor, moves the eye</span></div>
    <div class="ask-reveal">
      <div class="ask-answer">${html(stop.answer)}</div>
      <div class="ask-fact">${html(stop.fact)}</div>
      <div class="ask-image">“${html(stop.image)}”</div>
    </div>
    <div class="ask-actions"><button class="btn is-miss">Missed it</button><button class="btn is-got">Got it</button></div>`;
  layer.appendChild(ask);
}

const walk = document.createElement("footer");
walk.className = "walk";
walk.innerHTML = PALACE.stops
  .map((stop, i) => {
    const state = mode === "study" ? "shown" : recalled.has(i) ? "recalled" : i === current ? "asking" : "blank";
    return `<div class="step is-${state}"><span class="step-n">${i + 1}</span><span class="step-spot">${html(stop.spot)}</span></div>`;
  })
  .join("") + `<div class="walk-note">${mode === "study" ? "Walk it once with the pictures showing." : `${recalled.size} of ${PALACE.stops.length} recalled`}</div>`;
layer.appendChild(walk);

const project = new THREE.Vector3();
function place() {
  for (const { pin, point } of pins) {
    project.copy(point).project(camera);
    const [x, y] = [(project.x * 0.5 + 0.5) * innerWidth, (-project.y * 0.5 + 0.5) * innerHeight];
    const behind = project.z > 1;
    pin.style.transform = `translate(${x}px, ${y}px)`;
    pin.style.visibility = behind ? "hidden" : "visible";
    pin.classList.toggle("on-left", x > innerWidth * 0.58);
  }
}

// --- For pictures and for finding spots ----------------------------------------------------------
const raycaster = new THREE.Raycaster();
Object.assign(window, {
  look,
  ready: false,
  pick: (px: number, py: number) => {
    raycaster.setFromCamera(new THREE.Vector2((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1), camera);
    const hit = raycaster.intersectObject(room, false)[0];
    return hit ? hit.point.toArray().map((v) => +v.toFixed(3)) : null;
  },
});
room.initialized.then(() => Object.assign(window, { ready: true }));
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  place();
});
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
