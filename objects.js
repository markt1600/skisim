import { homes as plots } from "./village";
import * as T from "three";
import {
  mobile,
  scene,
  H,
  V,
  canvas,
  clamp,
  gap,
  density,
  shadows,
} from "./mountain";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export function box(parent, color, x, y, z, w, h, d, angle = 0) {
  let m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color }),
  );
  m.position.set(x, y, z);
  m.rotation.z = angle;
  parent.add(m);
  return m;
}
export function bake(g) {
  let geometries = [];
  g.updateMatrixWorld();
  g.traverse((m) => {
    if (!m.isMesh) return;
    let a = m.geometry.clone().applyMatrix4(m.matrixWorld),
      n = a.attributes.position.count;
    let c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) m.material.color.toArray(c, i * 3);
    a.setAttribute("color", new T.BufferAttribute(c, 3));
    geometries.push(a);
  });
  return mergeGeometries(geometries);
}
export function batch(g, n) {
  let m = new T.InstancedMesh(
    bake(g),
    new T.MeshStandardMaterial({ vertexColors: true }),
    n,
  );
  m.frustumCulled = false;
  m.count = 0;
  scene.add(m);
  return m;
}
export const dummy = new T.Object3D();
export function place(m, x, y, z, a = 0, s = 1) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, a, 0);
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  m.setMatrixAt(m.count++, dummy.matrix);
  m.instanceMatrix.needsUpdate = true;
}
function pine(seed) {
  let c = canvas(384, 1024),
    rand = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  c.fillStyle = "#413c38";
  c.fillRect(185, 100, 14, 924);
  function line(x, y, a, b, w, col) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.stroke();
  }
  c.lineCap = "round";
  for (let j = 0; j < 215; j++) {
    let t = 1 - j / 215,
      y = 18 + t * 913,
      dx =
        (rand() < 0.5 ? -1 : 1) *
        (14 + 156 * t ** 0.7) *
        (0.14 + rand() * 0.86),
      dy = (0.28 + rand() * 0.44) * Math.abs(dx) + rand() * 31 - 19;
    let dark = rand() < 0.5 ? "#0b2226" : "#173537",
      snow = rand() > 0.46;
    line(192, y, 192 + dx, y + dy, 4, dark);
    for (let i = 0; i < 34; i++) {
      let k = i / 34,
        x = 192 + dx * k,
        b = y + dy * k + Math.sin(k * 3) * 12 * t,
        l = (rand() * 32 + 8) * (0.4 + t * 0.7) * (1 - 0.4 * k),
        a = x + (rand() - 0.42) * l * 1.4;
      line(x, b, a, b + l, 3 + rand() * 6, dark);
      for (let z = 0; z < 4; z++)
        line(
          a,
          b + l * 0.7,
          a + (rand() - 0.5) * 19,
          b + l + rand() * 14,
          1.6,
          dark,
        );
      if (snow || rand() < 0.17) {
        let s = rand() * 5 + 1 + t * 3;
        line(x, b - 3, a, b + l * 0.34, s + 3, "#7291af");
        line(x, b - 6, a, b + l * 0.34 - 4, s, dx < 0 ? "#d6e8fa" : "#839eb7");
        for (let u = 0; u < 9; u++) {
          let px = x + rand() * 13 - 6,
            py = b + rand() * l * 0.48 - 8;
          line(
            px,
            py,
            px + rand() * 7 - 3,
            py + rand() * 6,
            rand() * 3,
            rand() < 0.5 ? "#e7eff7" : "#819ab3",
          );
        }
      }
    }
  }
  let tex = new T.CanvasTexture(c.canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
let forests = Array.from({ length: 3 }, (_, i) => {
  let g = new T.PlaneGeometry(0.395, 1).translate(0, 0.5, 0);
  let m = new T.InstancedMesh(
    mergeGeometries([g, g.clone().rotateY(Math.PI / 2)]),
    new T.MeshBasicMaterial({
      map: pine(980 + i),
      alphaTest: 0.37,
      side: T.DoubleSide,
    }),
    14000,
  );
  m.frustumCulled = false;
  scene.add(m);
  return m;
});
export const corridors = [];
let tx = 99999,
  tz = 99999,
  trees = [];
const hash = (i, j) => {
  let a = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return a - Math.floor(a);
};
export function refresh() {
  tx = 99999;
}
export function forest(x, z, r) {
  if (Math.hypot(x - tx, z - tz) < 43) return;
  tx = x;
  tz = z;
  trees = [];
  forests.forEach((m) => (m.count = 0));
  for (let i = Math.floor(x / 5) - 82; i <= Math.floor(x / 5) + 82; i++)
    for (let j = Math.floor(z / 5) - 82; j <= Math.floor(z / 5) + 82; j++) {
      let a = i * 5 + hash(i, j) * 5,
        b = j * 5 + hash(j, i) * 5,
        dist = Math.hypot(a - x, b - z);
      if (dist > (mobile ? 255 : 405)) continue;
      let h = H(a, b),
        rnd = hash(i + 7, j),
        d = gap(a, b);
      if (
        h > 1980 ||
        rnd > density(a, b) * clamp((1980 - h) / 210) ||
        d < 6 + hash(j + 42, i) * 5
      )
        continue;
      if (
        corridors.some((l) => {
          let dx = a - l.a.x,
            dz = b - l.a.z;
          if (Math.abs(dx * l.v.z - dz * l.v.x) > 8) return false;
          let u = dx * l.v.x + dz * l.v.z;
          return (
            u > -9 && u < l.len + 9 && (!l.peak || u < 700 || u > l.len - 450)
          );
        })
      )
        continue;
      if (
        (Math.abs(a - 180) < 180 &&
          Math.abs(b + 3270) < 160 &&
          plots.some(
            ([x, z, y, n, w, l]) =>
              Math.abs((a - x) * Math.cos(y) - (b - z) * Math.sin(y)) <
                l / 2 + 2 &&
              Math.abs((a - x) * Math.sin(y) + (b - z) * Math.cos(y)) < 7,
          )) ||
        r.clear?.(a, b) ||
        ((a - 150) ** 2 + (b + 3250) ** 2 < 31000 && accessRoute?.clear(a, b))
      )
        continue;
      let size = (7 + hash(j, i - 19) * 15) * clamp((2030 - h) / 280, 0.24, 1);
      place(
        forests[Math.floor(hash(i, j + 3) * 3)],
        a,
        h - 1.6,
        b,
        hash(i - 3, j) * 3,
        size,
      );
      if (dist < 200) trees.push([a, b, size]);
    }
  shadows(x, z, trees);
}
export function collision(x, z) {
  return trees.some(
    ([a, b]) => Math.abs(x - a) < 0.83 && Math.abs(z - b) < 0.83,
  );
}
export function sign(name, color) {
  let c = canvas(1024, 192);
  c.fillStyle = "white";
  c.fillRect(0, 0, 1024, 192);
  c.fillStyle = color;
  c.fillRect(7, 7, 1010, 178);
  c.fillStyle = "white";
  c.font = "bold 85px Arial";
  c.fillText(name, 42, 126, 820);
  c.fillText("↑", 910, 120);
  let tex = new T.CanvasTexture(c.canvas);
  tex.colorSpace = T.SRGBColorSpace;
  let g = new T.Group(),
    plate = new T.Mesh(
      new T.PlaneGeometry(3.6, 0.675),
      new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
    );
  plate.position.y = 2.2;
  g.add(plate);
  for (let x of [-1.38, 1.38]) box(g, 0x604332, x, 0.8, -0.08, 0.13, 3.4, 0.13);
  box(g, 0xeef7ff, 0, 2.57, 0, 3.7, 0.08, 0.21);
  return g;
}
const house = new T.Group();
box(house, 0x626651, 0, 1.5, 0, 7.6, 8, 9);
for (let x = -3.7; x < 3.8; x += 0.23)
  box(house, 0x4e584a, x, 2, 4.51, 0.04, 7, 0.04);
for (let s of [-1, 1]) {
  box(house, 0x50382b, s * 2.1, 6.51, 0, 5.4, 0.36, 10.4, -s * 0.54);
  box(house, 0xe6f1ff, s * 2.1, 6.77, 0, 5.5, 0.36, 10.5, -s * 0.54);
  box(house, 0x53351e, s * 1.4, 1.37, 5.7, 0.19, 3.5, 0.2);
  box(house, 0x53351e, s * 1.1, 3.72, 5.2, 2.76, 0.22, 2.7, -s * 0.53);
  box(house, 0xedf6ff, s * 1.1, 3.94, 5.2, 2.86, 0.28, 2.79, -s * 0.53);
  for (let y of [1.48, 4.55]) {
    box(house, 0x976c42, s * 2.47, y, 4.56, 1.56, 1.8, 0.13);
    box(house, 0x273d4c, s * 2.47, y, 4.65, 1.27, 1.54, 0.09);
    box(house, 0xdfd8ca, s * 2.47, y, 4.72, 1.27, 0.055, 0.05);
  }
}
for (let i = 0; i < 13; i++)
  box(house, 0x626651, 0, 5.57 + i * 0.17, 0, 7.5 - i * 0.56, 0.18, 9);
box(house, 0x453324, 0, 1.2, 4.6, 1.7, 2.6, 0.2);
box(house, 0x333735, 2, 7, -1, 0.76, 2, 0.77);
let accessRoute;
const homes = batch(house, 120);
export function neighborhood(r) {
  accessRoute = r;
  homes.count = 0;
  for (let [cx, cz, angle, n, w, l] of plots) {
    let yaw = angle + Math.PI;
    for (let j = 0; j < n; j++) {
      let offset = ((j - (n - 1) * 0.5) * l) / n;
      let x = cx + Math.cos(yaw) * offset,
        z = cz - Math.sin(yaw) * offset;
      place(homes, x, H(x, z), z, yaw, l / n / 7.65);
    }
  }
}
export function markers(r) {
  const g = new T.Group();
  const sticks = new T.Group();
  box(sticks, 0x254061, 0, 0.32, 0, 0.05, 2.4, 0.05);
  box(sticks, 0xf45a27, 0, 1.35, 0, 0.09, 0.39, 0.09);
  box(sticks, 0xffffff, 0, 1.38, 0, 0.1, 0.068, 0.1);
  let poles = batch(sticks, 1000);
  for (let d = r.star ? r.merge : 12; d < r.len; d += 44) {
    let p = r.at(d),
      v = r.dir(d),
      w = r.width(d);
    for (let s of [-1, 1]) {
      let x = p.x + v.z * w * s,
        z = p.z - v.x * w * s;
      place(poles, x, H(x, z), z);
    }
  }
  for (let d of r.star ? [10, r.walk - 5, r.merge - 5] : [24]) {
    let p = r.at(d),
      v = r.dir(d),
      s = sign(
        r.star
          ? d < 20
            ? "Mountain Star"
            : d < 200
              ? "Ski-out"
              : "Lower Merlin’s"
          : r.name,
        ["", "#008458", "#0061b8", "#171f2a", "#111923", "#ea6816"][r.d],
      );
    let x = p.x - v.z * Math.min(5, r.width(d)),
      z = p.z + v.x * Math.min(5, r.width(d));
    s.position.set(x, H(x, z), z);
    s.rotation.y = Math.atan2(-v.x, -v.z);
    g.add(s);
  }
  scene.add(g);
  return () => {
    for (let obj of [poles, g]) {
      scene.remove(obj);
      obj.traverse((m) => {
        m.geometry?.dispose();
        m.material?.map?.dispose();
        m.material?.dispose();
      });
      obj.dispose?.();
    }
  };
}
