import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Journey } from "./journey";
import Flow from "./Flow";
import GateAt from "./Gates";
import { buildRoute, ROOMS, within, type Route } from "./route";
import Things from "./Things";
import { useRide } from "./useRide";
import Walls, { skyOf } from "./Walls";

const TOP_SPEED = 13;

/** Carries the camera along the route and keeps the light, fog and air right for where it is. */
function Rider({ world, route }: { world: Journey; route: Route }) {
  const { camera, scene } = useThree();
  const distance = useRef(route.stops[0].from + 3);
  const speed = useRef(0);
  const lamp = useRef<THREE.PointLight>(null);
  const glow = useRef<THREE.PointLight>(null);
  const sky = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const gaze = useMemo(() => new THREE.Vector3(), []);
  const facing = useMemo(() => new THREE.Quaternion(), []);

  const airs = useMemo(
    () =>
      route.stops.map(({ station, radius }) => {
        const open = station.space === "open";
        const light = within(station.light, 0.72, 0.92);
        const wall = within(station.color, 0.3, 0.68);
        const fog = open ? skyOf(station.light).lerp(new THREE.Color("#ffffff"), 0.45) : wall.clone().lerp(light, 0.1).multiplyScalar(0.16);
        return { light, fog, reach: open ? 130 : 24 + radius * 3.6, lamp: open ? 0 : 9 + radius * 4.2, ambient: open ? 1.5 : 0.34, sun: open ? 2.6 : 0 };
      }),
    [route],
  );

  useEffect(() => {
    distance.current = Math.max(1, route.stops[useRide.getState().stop].wait - 6);
    scene.fog = new THREE.Fog("#000000", 2, 60);
    return () => void (scene.fog = null);
  }, [route, scene]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const { stop, arrived, setArrived, look } = useRide.getState();
    const target = route.stops[stop].wait;
    const left = target - distance.current;
    // Speeds up out of a stop and brakes into the next one.
    const wanted = Math.sign(left) * Math.min(TOP_SPEED, Math.sqrt(2 * 5.5 * Math.abs(left)));
    speed.current += (wanted - speed.current) * (1 - Math.exp(-2.6 * delta));
    if (Math.abs(left) > 110) distance.current = target - Math.sign(left) * 60;
    else distance.current += speed.current * delta;
    if (Math.abs(left) < 1.2 && !arrived) setArrived(true);

    const here = route.at(distance.current);
    const time = state.clock.elapsedTime;
    camera.userData.distance = distance.current;
    // In rooms with a floor you stand on it; elsewhere you float in the middle.
    const eye = here.floor < 0.7 ? Math.min(0, -here.radius * here.floor + Math.max(2, here.radius * 0.34)) : 0;
    const bob = Math.sin(time * 0.9) * 0.07;
    camera.position.lerp(gaze.copy(here.point).addScaledVector(here.up, eye + bob), 1 - Math.exp(-9 * delta));

    const ahead = route.at(distance.current + 7 + here.radius * 0.5);
    gaze.copy(ahead.point).addScaledVector(ahead.up, eye * 0.8);
    // In a room you look across it, at what stands on its floor and walls, not down the way out.
    const room = ROOMS.has(world.stations[here.station].space) ? 1 - here.blend : 0;
    gaze.addScaledVector(ahead.side, here.radius * 0.42 * room).addScaledVector(ahead.up, -here.radius * 0.12 * room);
    const matrix = new THREE.Matrix4().lookAt(camera.position, gaze, new THREE.Vector3(0, 1, 0));
    facing.setFromRotationMatrix(matrix).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, "YXZ")));
    camera.quaternion.slerp(facing, 1 - Math.exp(-5 * delta));

    const [a, b] = [airs[here.station], airs[here.next]];
    const t = here.blend;
    const fog = scene.fog as THREE.Fog;
    fog.color.copy(a.fog).lerp(b.fog, t);
    fog.far = THREE.MathUtils.lerp(a.reach, b.reach, t);
    fog.near = fog.far * 0.08;
    if (!(scene.background instanceof THREE.Color)) scene.background = new THREE.Color();
    scene.background.copy(fog.color);
    lamp.current!.position.copy(camera.position).addScaledVector(here.up, 0.6);
    lamp.current!.color.copy(a.light).lerp(b.light, t);
    lamp.current!.intensity = THREE.MathUtils.lerp(a.lamp, b.lamp, t);
    const front = route.at(distance.current + 13);
    glow.current!.position.copy(front.point).addScaledVector(front.up, front.radius * 0.45);
    glow.current!.color.copy(airs[front.station].light);
    glow.current!.intensity = airs[front.station].lamp * 1.9;
    sky.current!.intensity = THREE.MathUtils.lerp(a.ambient, b.ambient, t);
    sky.current!.color.copy(lamp.current!.color);
    sun.current!.intensity = THREE.MathUtils.lerp(a.sun, b.sun, t);
    sun.current!.position.copy(camera.position).add(new THREE.Vector3(30, 50, 18));
    sun.current!.target.position.copy(camera.position);
    sun.current!.target.updateMatrixWorld();
  });

  return (
    <>
      <pointLight ref={lamp} distance={60} decay={1.35} />
      <pointLight ref={glow} distance={55} decay={1.35} />
      <hemisphereLight ref={sky} groundColor="#3a2a33" />
      <directionalLight ref={sun} />
    </>
  );
}

export default function WorldScene({ world }: { world: Journey }) {
  const route = useMemo(() => buildRoute(world), [world]);
  const beat = useMemo(() => ({ value: 0 }), []);
  useFrame(({ clock }) => {
    if (!world.pulse) return;
    // Two close beats and a rest, about once a second.
    const t = (clock.elapsedTime * 0.95) % 1;
    const thump = (at: number, width: number) => Math.exp(-(((t - at) / width) ** 2));
    beat.value = 0.26 * thump(0.2, 0.07) + 0.17 * thump(0.42, 0.08);
  });

  return (
    <>
      <Rider key={world.title} world={world} route={route} />
      <Walls world={world} route={route} beat={beat} />
      <Flow world={world} route={route} beat={beat} />
      {route.stops.map((stop, i) => (
        <group key={i}>
          {i > 0 && <GateAt stop={stop} before={route.stops[i - 1]} route={route} />}
          <Things stop={stop} route={route} />
        </group>
      ))}
    </>
  );
}
