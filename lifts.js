import { world } from "./collisions.js";
import * as T from "three";
import { scene, canvas, H, V, mix, clamp } from "./mountain";
import { box, batch, place } from "./objects";
const chair = new T.Group(),
  cabin = new T.Group(),
  tower = new T.Group(),
  station = new T.Group();
const steel = 0x505d65,
  black = 0x192131,
  red = 0xd32023,
  glass = 0x20394e;
box(chair, steel, 0, -0.96, 0, 0.105, 2, 0.105);
box(chair, steel, 0, -1.92, 0, 3, 0.09, 0.1);
box(chair, black, 0, -3.14, 0, 3, 0.16, 0.67);
box(chair, black, 0, -2.78, 0.32, 3, 0.62, 0.09);
for (let s of [-1, 1]) {
  box(chair, steel, s * 1.45, -2.5, 0, 0.07, 1.2, 0.09);
  box(chair, steel, s * 1.45, -2.6, -0.25, 0.07, 0.07, 0.55);
  box(cabin, black, s * 1.15, -2.16, 0, 0.1, 1.62, 2);
  box(cabin, black, 0, -2.16, s * 0.96, 2.34, 1.58, 0.08);
  box(cabin, glass, 0, -2.16, s * 1.015, 2.17, 1.38, 0.045);
  box(cabin, glass, s * 1.21, -2.16, 0, 0.04, 1.38, 1.78);
  box(cabin, black, s * 1.25, -2.16, 0, 0.05, 1.42, 0.1);
}
box(chair, steel, 0, -2.61, -0.53, 3, 0.09, 0.09);
box(cabin, steel, 0, -0.6, 0, 0.18, 1.2, 0.2);
box(cabin, red, 0, -1.27, 0, 2.56, 0.3, 2.14);
box(cabin, red, 0, -3.17, 0, 2.5, 0.52, 2.09);
box(cabin, black, 0, -3.51, 0, 2.32, 0.19, 1.96);
box(tower, steel, 0, -0.35, 0, 6.3, 0.47, 0.75);
for (let x of [-2.55, 2.55]) box(tower, black, x, -0.12, 0, 0.52, 0.31, 4.5);
box(station, 0x193044, 0, 0, 0, 10, 2.6, 17);
box(station, red, 0, -1.25, 0, 10.15, 0.31, 17.15);
box(station, 0xe5f1fe, 0, 1.45, 0, 10.25, 0.4, 17.25);
for (let x of [-4, 4]) box(station, steel, x, -4, 0, 0.62, 9, 0.62);
// The two long glass halls have through openings at cable elevation.
const hall = new T.Group();
const slab = (...a) => box(hall, ...a);
slab(0x64717a, 0, -6.5, 0, 24, 1, 46);
slab(0x505c61, 0, 4, 0, 24, 6.6, 46);
slab(0xeff6ff, 0, 7.57, 0, 24.55, 0.6, 46.6);
for (const s of [-1, 1]) {
  slab(0x42647b, s * 12, 3.9, 0, 0.21, 6.5, 46);
  slab(0x233340, s * 12, -0.54, 0, 0.19, 2.35, 46);
  slab(0xaeb2ad, s * 12, -2, 0, 0.35, 0.49, 46);
  for (let h = 1; h <= 7; h += 1.5)
    slab(0x8395a1, s * 12.14, h, 0, 0.07, 0.08, 46);
  for (let j = -22; j <= 22; j += 2) {
    slab(0x89979b, s * 12.12, -0.54, j, 0.13, 2.7, 0.09);
    if (j % 4 === 0) slab(0x6f7d85, s * 12.12, 4, j, 0.08, 6.4, 0.065);
  }
  for (let z of [-22, -12, 0, 12, 22]) {
    slab(0x858888, s * 10, -7, z, 1.1, 14, 1.05);
    slab(0x555e62, s * 9.8, -1, z, 0.42, 3, 1.1);
  }
  slab(0x526f80, 0, 4, s * 23, 24, 0.0 + 6.45, 0.14);
  for (let j = -10; j <= 10; j += 2)
    slab(0x90a0a4, j, 3.95, s * 23.1, 0.065, 6.5, 0.08);
  slab(0x828580, s * 8.93, -2.65, 0, 5.9, 6.8, 45.9);
  slab(0x353c43, s * 6.01, -1.18, 0, 0.22, 4.2, 45.9);
  slab(0xf6ecda, s * 5.84, -0.78, 0, 0.094, 0.13, 45.65);
}
const peakHalls = batch(hall, 2);
const lettering = canvas(768, 96);
lettering.fillStyle = "#1b2833";
lettering.fillRect(0, 0, 768, 96);
lettering.fillStyle = "#a7222c";
lettering.fillRect(0, 0, 305, 96);
lettering.font = "italic 800 84px Arial";
lettering.fillStyle = "white";
lettering.fillText("PEAK 2 PEAK", 76, 78, 630);
const panelMap = new T.CanvasTexture(lettering.canvas);
panelMap.colorSpace = T.SRGBColorSpace;
function peakTerminal(q, h, yaw) {
  place(peakHalls, q.x, h, q.z, yaw);
  for (const side of [-1, 1]) {
    const sign = new T.Mesh(
      new T.PlaneGeometry(8, 1),
      new T.MeshBasicMaterial({ map: panelMap }),
    );
    sign.rotation.y = yaw + side * Math.PI * 0.5;
    sign.position.set(
      q.x + side * 12.25 * Math.cos(yaw),
      h + 4.15,
      q.z - side * 12.25 * Math.sin(yaw),
    );
    scene.add(sign);
  }
}
for (const s of [-1, 1]) {
  box(station, 0xb6bbbe, s * 4.99, 0.14, 0, 0.12, 2.34, 16.97);
  for (let j = -7; j <= 7; j += 2)
    box(station, glass, s * 5.07, 0.2, j, 0.08, 1.41, 1.83);
  box(station, glass, 0, 0.11, s * 8.54, 6.94, 1.57, 0.115);
  box(station, 0xe48b32, s * 4, -6.26, 0, 1.05, 2.85, 1.05);
  for (let j = -2; j <= 2; j++) {
    box(tower, 0x39424a, s * 2.55, -0.49, j * 0.87, 0.41, 0.53, 0.61);
  }
}

let chairs = batch(chair, 3000),
  cabins = batch(cabin, 2000),
  tops = batch(tower, 800),
  terminals = batch(station, 100);
let segments = [],
  columns = [];
export const lifts = (await (await fetch("/lifts.json")).json())
  .filter(([n]) => !/carpet|t-bar/i.test(n))
  .map(([name, p]) => {
    let peak = name.includes("Peak 2"),
      gondola = name.includes("Gondola");
    name = name.split(",")[0];
    if (!peak && H(...p[0]) > H(...p.at(-1))) p.reverse();
    let a = V(p[0][0], 0, p[0][1]),
      b = V(p.at(-1)[0], 0, p.at(-1)[1]),
      len = a.distanceTo(b),
      v = b.clone().sub(a).normalize(),
      yaw = Math.atan2(v.x, v.z);
    let point = (d) => a.clone().addScaledVector(v, d);
    let spans = peak
      ? p.map(([x, z]) => Math.hypot(x - a.x, z - a.z))
      : Array.from(
          { length: Math.ceil(len / 70) + 1 },
          (_, i) => (len * i) / Math.ceil(len / 70),
        );
    let levels = spans.map((d, i) => {
      let q = point(d),
        base = H(q.x, q.z),
        end = i === 0 || i === spans.length - 1;
      let h = base + (end ? 7 : peak ? 52 : gondola ? 22 : 19);
      if (end && peak) {
        const centre = i === 0 ? V(-222, h, 1740) : V(3031, h, -1179);
        peakTerminal(centre, h, yaw);
      } else if (end) place(terminals, q.x, h, q.z, yaw);
      else {
        world.add("Lift tower", [q], peak ? 3 : 0.7);
        place(tops, q.x, h, q.z, yaw);
        let t = new T.Mesh(
          new T.CylinderGeometry(
            peak ? 2 : 0.44,
            peak ? 3 : 0.7,
            h - base + 4,
            8,
          ),
        );
        t.position.set(q.x, (h + base) / 2 - 2, q.z);
        t.updateMatrix();
        columns.push(t.geometry.applyMatrix4(t.matrix));
      }
      return h;
    });
    function at(d, side = 1) {
      d = clamp(d, 0, len);
      let i = 1;
      while (i < spans.length - 1 && spans[i] < d) i++;
      let t = clamp((d - spans[i - 1]) / (spans[i] - spans[i - 1])),
        sag = peak && i === 3 ? 303 : peak ? 8 : 2.2;
      let q = point(d);
      q.y = mix(levels[i - 1], levels[i], t) - 4 * t * (1 - t) * sag;
      q.x += side * v.z * 2.55;
      q.z -= side * v.x * 2.55;
      return q;
    }
    for (let side of [-1, 1])
      for (let d = 0; d < len; d += 12)
        segments.push(at(d, side), at(d + 12, side));
    return {
      name,
      peak,
      spans,
      gondola,
      len,
      at,
      yaw,
      v,
      a,
      speed: peak ? len / 660 : gondola ? 6 : 5,
    };
  });
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
scene.add(
  new T.LineSegments(
    new T.BufferGeometry().setFromPoints(segments),
    new T.LineBasicMaterial({ color: 0x263344 }),
  ),
  new T.Mesh(
    mergeGeometries(columns),
    new T.MeshStandardMaterial({ color: steel }),
  ),
);
export function moveLifts(time, ride, distance) {
  chairs.count = cabins.count = 0;
  for (let l of lifts) {
    let n = Math.ceil(l.len / (l.peak ? 320 : l.gondola ? 85 : 56)),
      step = l.len / n;
    for (let s of [-1, 1])
      for (let i = 0; i < n; i++) {
        let d =
          (i * step + (ride?.line === l ? distance : time * l.speed)) % l.len;
        if (s < 0) d = l.len - d;

        if (
          ride?.line === l &&
          Math.abs(d - (ride.reverse ? l.len - distance : distance)) < 6 &&
          s === (ride.reverse ? -1 : 1)
        )
          continue;
        let q = l.at(d, s);
        place(
          l.gondola ? cabins : chairs,
          q.x,
          q.y,
          q.z,
          l.yaw + (s > 0 ? Math.PI : 0),
          l.peak ? 1.55 : 1,
        );
      }
  }
}
export function rideRoute(line, reverse) {
  let s = reverse ? -1 : 1;
  return {
    line,
    reverse,
    len: line.len,
    name: line.name,
    m: line.peak
      ? reverse
        ? "Blackcomb → Whistler"
        : "Whistler → Blackcomb"
      : "Lift ride",
    at: (d) => line.at(reverse ? line.len - d : d, s),
    dir: () => line.v.clone().multiplyScalar(s),
    p: [line.at(0), line.at(line.len)].map((q) => [q.x, q.z]),
  };
}
