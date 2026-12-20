import * as T from "three";
import { scene, mobile } from "./mountain";

// A branch atlas has dense twigs at the stem, thinner tips at the edge,
// and alternating snow loads. The geometry curves down under that load.
const atlas = await new T.TextureLoader().loadAsync("/boughs.png");
atlas.colorSpace = T.SRGBColorSpace;
atlas.anisotropy = 4;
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
    let row = Math.min(
        3,
        Math.floor(
          rand() * 3.4 + (seed === 911 ? 0.62 : seed === 467 ? 0.24 : 0),
        ),
      ),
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
          let w = 0.18 * len * s,
            dy = plane ? w * 0.93 : -Math.abs(w) * 0.3,
            side = plane ? w * 0.2 : w;
          positions.push(
            x * len * u + side * z,
            y - len * (droop * u + 0.13 * Math.sin(3.9 * u)) + dy,
            z * len * u - side * x,
          );
          uv.push(u, 1 - (row + 0.5 + -0.478 * s) / 4);
          let a =
            brightness *
            (0.42 + 0.58 * u) *
            (0.93 - 0.16 * x + 0.12 * z) *
            (plane ? 0.87 : 1);
          colors.push(a * 0.82, a * 0.92, a * 1.08);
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
