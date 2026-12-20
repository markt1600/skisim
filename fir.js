import * as T from "three";
import { scene, canvas, mobile } from "./mountain";

// A branch atlas has dense twigs at the stem, thinner tips at the edge,
// and alternating snow loads. The geometry curves down under that load.
function needles() {
  const c = canvas(1024, 1024),
    rng = T.MathUtils.seededRandom;
  rng(48181);
  const line = (x, y, a, b, width, color) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(a, b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  };
  c.lineCap = "round";
  for (let n = 0; n < 4; n++) {
    let mid = 128 + 256 * n;
    line(0, mid, 979, mid, 9, "#312e26");
    for (let j = 0; j < 134; j++) {
      const sign = j % 2 ? 1 : -1,
        u = j / 134;
      let x = u * 942,
        y = mid + Math.sin(u * 16) * 5;
      let width = (0.35 + rng() * 0.65) * (1 - u ** 2) * 103;
      let reach = (0.35 + rng() * 0.65) * (1 - u * 0.65) * 154;
      let snow = rng() < [0.12, 0.45, 0.76, 0.96][n],
        shade = 0.45 + rng() * 0.5;
      for (let k = 0; k < 30; k++) {
        let t = k / 30,
          a = x + t * reach,
          b = y + sign * width * Math.sin(t * 1.4),
          l = (1 - t * 0.6) * (0.3 + rng()) * 28;
        const dark = ["#0e2221", "#0e2b27", "#203c31", "#162e2f", "#315343"][
          Math.floor(rng() * 5)
        ];
        line(a, b, a + l, b + sign * l * 0.48, 5, dark);
        for (let h = 0; h < 5; h++)
          line(a, b, a + rng() * 28, b + (rng() - 0.5) * 26, 1.7, dark);
        if (snow && rng() > 0.11) {
          let load = 3 + 9 * rng() * (1 - t * 0.42);
          const s = Math.floor(158 + shade * 76 + rng() * 16);
          line(a, b, a + l * 0.78, b + sign * l * 0.32, load + 5, "#71879d");
          line(
            a,
            b - 2,
            a + l * 0.75,
            b + sign * l * 0.32 - 3,
            load,
            "rgb(" + (s - 16) + "," + (s - 5) + "," + s + ")",
          );
        }
      }
    }
  }
  let map = new T.CanvasTexture(c.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
const atlas = needles();
function conifer(seed) {
  const rand = T.MathUtils.seededRandom;
  rand(seed);
  const positions = [],
    uv = [],
    colors = [],
    indices = [];
  let phase = rand() * 6;
  for (let i = 0; i < 142; i++) {
    let t = i / 142,
      y = 0.135 + 0.848 * t,
      angle = phase + i * 2.4 + rand() * 0.55;
    let len =
      (0.17 + 0.056 * rand()) * (1 - t) ** 0.67 * (0.6 + 0.4 * rand()) + 0.006;
    let droop = 0.32 + 0.53 * rand() - t * 0.33,
      twist = (rand() - 0.5) * 0.79;
    let row = Math.floor(rand() * 3.95),
      brightness = 0.45 + 0.6 * t + 0.35 * rand();
    // Two intersecting, bowed surfaces give volume from above and below.
    for (let plane = 0; plane < 2; plane++) {
      let start = positions.length / 3;
      for (let j = 0; j <= 4; j++) {
        let u = j / 4,
          theta = angle + twist * u,
          x = Math.cos(theta),
          z = Math.sin(theta);
        for (let s of [-1, 1]) {
          let w = 0.235 * len * s,
            dy = plane ? w * 0.93 : -Math.abs(w) * 0.3,
            side = plane ? w * 0.2 : w;
          positions.push(
            x * len * u + side * z,
            y - len * (droop * u + 0.13 * Math.sin(3.9 * u)) + dy,
            z * len * u - side * x,
          );
          uv.push(u, 1 - (row + 0.5 + 0.494 * s) / 4);
          let a =
            brightness *
            (0.42 + 0.58 * u) *
            (0.93 - 0.16 * x + 0.12 * z) *
            (plane ? 0.87 : 1);
          colors.push(a * 0.93, a, a * 1.06);
        }
        if (j) {
          let k = start + j * 2;
          indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
        }
      }
    }
  }
  let g = new T.BufferGeometry();
  for (let [name, a, n] of [
    ["position", positions, 3],
    ["color", colors, 3],
    ["uv", uv, 2],
  ])
    g.setAttribute(name, new T.Float32BufferAttribute(a, n));
  g.setIndex(indices);
  let m = new T.InstancedMesh(
    g,
    new T.MeshBasicMaterial({
      map: atlas,
      vertexColors: true,
      alphaTest: 0.32,
      side: T.DoubleSide,
    }),
    800,
  );
  m.frustumCulled = false;
  m.count = 0;
  scene.add(m);
  return m;
}
const crowns = [conifer(723), conifer(911), conifer(467)];
const stem = new T.InstancedMesh(
  new T.CylinderGeometry(0.002, 0.014, 0.94, 7).translate(0, 0.47, 0),
  new T.MeshLambertMaterial({ color: 0x514338 }),
  2400,
);
stem.frustumCulled = false;
stem.count = 0;
scene.add(stem);
export function resetFirs() {
  for (let m of [...crowns, stem]) m.count = 0;
}
export function nearFir(x, y, z, size, yaw, variant, dist, place) {
  if (dist > (mobile ? 36 : 74)) return false;
  place(crowns[variant], x, y - 0.088 * size, z, yaw, size);
  place(stem, x, y - 0.088 * size, z, yaw, size);
  return true;
}
