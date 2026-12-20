import { nearFir, resetFirs } from "./fir";
import { homes as plots } from "./village";
import * as T from "three";
import {
  mobile,
  canopyAt,
  roofs,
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
  if (Math.hypot(x - tx, z - tz) < (mobile ? 20 : 30)) return;
  tx = x;
  tz = z;
  trees = [];
  resetFirs();
  for (const [a, b, height, style] of gardens)
    nearFir(a, H(a, b), b, height, b, style, Math.hypot(x - a, z - b), place);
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
      let size = (9 + hash(j, i - 19) * 19) * clamp((2080 - h) / 325, 0.24, 1);
      const height = canopyAt(a, b);
      if (height > 6) size = clamp(height, 7, 33);
      const variant = Math.floor(hash(i, j + 3) * 3);
      if (!nearFir(a, h, b, size, hash(i - 3, j) * 3, variant, dist, place))
        place(forests[variant], a, h - 1.6, b, hash(i - 3, j) * 3, size);
      if (dist < 200) trees.push([a, b, size]);
    }
  shadows(x, z, trees);
}
export function collision(x, z) {
  return trees.some(
    ([a, b]) => Math.abs(x - a) < 0.83 && Math.abs(z - b) < 0.83,
  );
}
export function sign(name, color, rating) {
  let c = canvas(1024, 192);
  c.fillStyle = "white";
  c.fillRect(0, 0, 1024, 192);
  c.fillStyle = color;
  c.fillRect(7, 7, 1010, 178);
  c.fillStyle = "white";
  c.font = "bold 85px Arial";
  c.fillRect(23, 24, 144, 144);
  c.fillStyle = color;
  c.font = "bold 108px Arial";
  c.textAlign = "center";
  c.fillText(["", "●", "■", "◆", "◆◆", "▲"][rating], 95, 131, 130);
  c.textAlign = "left";
  c.fillStyle = "white";
  c.font = "bold 80px Arial";
  c.fillText(name, 187, 126, 683);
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
// Vertical board and batten, square clerestories and braced cedar
// porticos from the Mountain Star exterior photographs.
function townhouse(variant) {
  const g = new T.Group(),
    part = (...args) => box(g, ...args);
  const siding = [0x87856c, 0x777a67, 0x93917a][variant],
    cedar = 0x916034,
    trim = 0x704223,
    snow = 0xe4eff9;
  part(siding, 0, 1.45, 0, 7.61, 8.2, 9);
  for (let i = 0; i < 28; i++) {
    const width = 7.61 - i * 0.271;
    part(siding, 0, 5.5 + i * 0.099, 0, width, 0.11, 9);
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 44; i++) {
      let x = (i - 21.5) * 0.173,
        h = 8.03 - Math.abs(x) * 0.78;
      part(
        i % 4 === 0 ? 0x716e56 : 0x797866,
        x,
        (h - 2.2) / 2,
        s * 4.52,
        0.034,
        h + 2.2,
        0.045,
      );
    }
    for (let i = 0; i < 48; i++)
      part(0x73725e, s * 3.819, 1.84, (i - 23.5) * 0.187, 0.045, 7.45, 0.037);
    part(trim, s * 3.76, 2.47, 4.56, 0.15, 6.3, 0.15);
    part(0x555246, s * 3.83, -0.43, 0, 0.11, 1.56, 9);
  }
  function gable(x, y, z, w, depth) {
    const rise = w * 0.76,
      angle = Math.atan(0.76),
      span = Math.hypot(w, rise);
    for (const side of [-1, 1]) {
      const a = -side * angle,
        mid = x + side * w * 0.5;
      part(0x433428, mid, y + rise * 0.5, z, span + 0.08, 0.25, depth, a);
      part(
        snow,
        mid,
        y + rise * 0.5 + 0.235,
        z,
        span + 0.11,
        0.28,
        depth + 0.07,
        a,
      );
      const f = z + depth * 0.5;
      part(cedar, mid, y + rise * 0.5 - 0.04, f, span + 0.04, 0.185, 0.16, a);
      part(
        trim,
        x + side * w * 0.29,
        y + rise * 0.38,
        f - 0.1,
        w * 0.52,
        0.13,
        0.16,
        -a * 0.62,
      );
      part(
        cedar,
        x + side * w * 0.76,
        y + rise * 0.11,
        f - 0.18,
        0.16,
        0.17,
        0.38,
      );
    }
    part(cedar, x, y + rise * 0.68, z + depth * 0.5, 0.14, rise * 0.73, 0.19);
    part(
      trim,
      x,
      y + rise * 0.35,
      z + depth * 0.5 - 0.11,
      w * 1.25,
      0.155,
      0.2,
    );
  }
  gable(0, 5.33, 0, 4.03, 10.27);
  const door = variant === 1 ? -0.82 : 0.66;
  gable(door, 2.49, 5.53, variant === 2 ? 1.98 : 1.68, 2.8);
  part(0x413726, door, 1.28, 4.6, 1.67, 2.66, 0.24);
  for (let i = 0; i < 10; i++)
    part(
      i % 2 ? 0x905328 : 0x85512e,
      door + (i - 4.5) * 0.124,
      1.22,
      4.75,
      0.12,
      2.41,
      0.067,
    );
  part(0xd3ba82, door + 0.48, 1.13, 4.84, 0.05, 0.27, 0.08);
  for (let s of [-1, 1]) {
    let x = door + s * 1.22;
    part(cedar, x, 1.24, 6.48, 0.21, 3.18, 0.23);
    part(trim, x - s * 0.24, 2.43, 6.49, 0.135, 0.91, 0.17, -s * 0.71);
    part(0x524f47, x, 0.17, 6.48, 0.39, 0.74, 0.39);
  }
  for (let j = 0; j < 3; j++)
    part(0x6f655a, door, -0.09 * j, 5.48 + j * 0.37, 2.71, 0.18, 2.36);
  part(0x2e2520, door - 0.91, 1.88, 4.69, 0.24, 0.45, 0.21);
  part(0xffd68e, door - 0.91, 1.88, 4.81, 0.18, 0.31, 0.1);
  function pane(x, y, z, w, h, rot = 0) {
    const frame = new T.Group();
    const add = (col, u, v, d, a, b, c) => box(frame, col, u, v, d, a, b, c);
    add(trim, 0, 0, 0, w + 0.24, h + 0.24, 0.15);
    add(0xc9bdae, 0, 0, 0.073, w + 0.058, h + 0.058, 0.08);
    for (let i of [-1, 1])
      for (let j of [-1, 1])
        add(
          j > 0 ? 0x4b687e : 0x213441,
          i * w * 0.25,
          j * h * 0.25,
          0.121,
          w * 0.5 - 0.048,
          h * 0.5 - 0.048,
          0.035,
        );
    add(snow, 0, -h * 0.5 - 0.054, 0.115, w + 0.31, 0.078, 0.25);
    frame.position.set(x, y, z);
    frame.rotation.y = rot;
    g.add(frame);
  }
  pane(-Math.sign(door) * 2.39, 1.64, 4.61, 1.56, 1.8);
  pane(
    -door * 0.35,
    6.05,
    4.61,
    variant === 1 ? 1.32 : 0.68,
    variant === 1 ? 1.16 : 0.68,
  );
  for (let s of [-1, 1]) {
    pane(s * 2.75, 4.26, 4.59, 0.69, 0.82);
    for (let y of [1.6, 4.23])
      for (let z of [-2.69, 2.45])
        pane(s * 3.88, y, z, 1.56, 1.42, (s * Math.PI) / 2);
  }
  part(0x655e52, 1.74, 7.49, -1.51, 0.82, 2.41, 0.84);
  part(0x373738, 1.74, 8.71, -1.51, 1.02, 0.16, 1.02);
  part(snow, 1.74, 8.84, -1.51, 1.06, 0.12, 1.06);
  return batch(g, 120);
}
let accessRoute;
const gardens = [];
const homes = [0, 1, 2].map(townhouse);
for (const h of homes) {
  h.frustumCulled = true;
}

export function neighborhood(r) {
  accessRoute = r;
  gardens.length = 0;
  for (const h of homes) {
    h.count = 0;
    h.boundingSphere = null;
  }
  for (let [cx, cz, angle, n, w, l] of plots) {
    let yaw = angle + Math.PI;
    for (let j = 0; j < n; j++) {
      let offset = ((j - (n - 1) * 0.5) * l) / n;
      let x = cx + Math.cos(yaw) * offset,
        z = cz - Math.sin(yaw) * offset;
      const h = homes[(j + Math.floor(Math.abs(cx))) % 3];
      const base = H(x + Math.sin(yaw) * 5, z + Math.cos(yaw) * 5);
      place(h, x, base + 0.23, z, yaw, l / n / 7.65);
      roofs.push([
        x,
        z,
        base + 6.66,
        [
          [-1, -1],
          [-1, 1],
          [1, 1],
          [1, -1],
        ].map(([a, b]) => [
          x + ((a * l) / n) * 0.51 * Math.cos(yaw) + b * 5 * Math.sin(yaw),
          z - ((a * l) / n) * 0.51 * Math.sin(yaw) + b * 5 * Math.cos(yaw),
        ]),
      ]);
      for (let k = 0; k < 3; k++) {
        const dx = ((3.18 + k * 0.33) * l) / n / 7.65,
          dz = 5.4 + k * 0.48;
        const a = x + Math.cos(yaw) * dx + Math.sin(yaw) * dz,
          b = z - Math.sin(yaw) * dx + Math.cos(yaw) * dz;
        if (Math.abs(r.surface(a, b)[0]) > 3.1)
          gardens.push([
            a,
            b,
            k === 0 ? 2.6 + hash(j, cx) * 2.5 : 1.1 + hash(k, x),
            k,
          ]);
      }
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
  for (let d of r.star ? [] : [24]) {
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
        r.d,
      );
    let x = p.x - v.z * Math.min(r.star ? 5 : 10, r.width(d) * 0.82),
      z = p.z + v.x * Math.min(r.star ? 5 : 10, r.width(d) * 0.82);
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
