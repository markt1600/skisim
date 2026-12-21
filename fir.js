import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { scene, mobile } from "./mountain";

// A branch atlas has dense twigs at the stem, thinner tips at the edge,
// and alternating snow loads. The geometry curves down under that load.
const atlas = await new T.TextureLoader().loadAsync("/boughs.png");
atlas.colorSpace = T.SRGBColorSpace;
atlas.anisotropy = 4;
// Crown start, lower spread, taper, pendant branch load and snow row bias.
const profiles = [
  [0.135, 1, 0.67, 0.32, 0],
  [0.145, 0.91, 0.75, 0.38, 0.62],
  [0.12, 1.1, 0.62, 0.29, 0.24],
  [0.28, 0.72, 0.54, 0.49, 0.16],
  [0.09, 1.17, 0.9, 0.21, 0.78],
  [0.33, 1.04, 0.55, 0.19, -0.18],
];
function conifer(seed, index) {
  const [bottom, spread, taper, sag, snow] = profiles[index];
  const rand = T.MathUtils.seededRandom;
  rand(seed);
  const positions = [],
    uv = [],
    colors = [],
    indices = [];
  let phase = rand() * 6;
  for (let i = 0; i < 142; i++) {
    let t = i / 142,
      y = bottom + (0.983 - bottom) * t,
      angle = phase + i * 2.4 + rand() * 0.55;
    let len =
      (0.17 + 0.056 * rand()) *
        spread *
        (1 - t) ** taper *
        (0.6 + 0.4 * rand()) +
      0.006;
    let droop = sag + 0.53 * rand() - t * 0.33,
      twist = (rand() - 0.5) * 0.79;
    let row = Math.min(3, Math.floor(Math.max(0, rand() * 3.4 + snow))),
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
          let w = (index === 3 ? 0.14 : 0.18) * len * s,
            dy = plane ? w * 0.93 : -Math.abs(w) * 0.3,
            side = plane ? w * 0.2 : w;
          positions.push(
            x * len * u +
              side * z +
              (index === 3 ? 0.048 : index === 5 ? -0.027 : 0) * y * y,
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
const crowns = [723, 911, 467, 423, 887, 756].map(conifer);
// Bifurcating bare stems around the lower forest margins. Merge each
// skeleton once so a grove costs the same draw count as one tree.
function alder(seed, distant = false) {
  const geometry = [];
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const up = new T.Vector3(0, 1, 0);
  function branch(a, b, r, tip) {
    const dir = b.clone().sub(a);
    const piece = new T.CylinderGeometry(
      tip,
      r,
      dir.length(),
      distant ? 3 : 5,
      1,
      true,
    );
    piece.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    );
    const mid = a.clone().lerp(b, 0.5);
    piece.translate(mid.x, mid.y, mid.z);
    geometry.push(piece);
  }
  const lean = 0.09 * noise() - 0.045;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.4 + noise(),
      length = 0.69 + noise() * 0.33;
    const base = new T.Vector3(0, -0.06, 0),
      top = new T.Vector3(
        lean + 0.14 * Math.cos(a),
        length,
        0.115 * Math.sin(a),
      );
    branch(base, top, 0.013, 0.001);
    for (let k = 0; k < 10; k++) {
      const phase = a + k * 2.399,
        origin = base.clone().lerp(top, 0.31 + k * 0.061);
      const vector = new T.Vector3(
        0.15 * Math.cos(phase),
        0.17 + noise() * 0.15,
        0.15 * Math.sin(phase),
      ).multiplyScalar(1 - 0.056 * k);
      if (!distant || !(k % 3))
        branch(origin, origin.clone().add(vector), 0.0048, 0.00075);
      for (let s of [-1, 1]) {
        const point = origin.clone().addScaledVector(vector, 0.48 + s * 0.13);
        if (!distant)
          branch(
            point,
            point
              .clone()
              .add(
                new T.Vector3(
                  0.048 * s * Math.sin(phase),
                  0.071 + noise() * 0.046,
                  -0.06 * s * Math.cos(phase),
                ),
              ),
            0.0019,
            0.00048,
          );
      }
    }
  }
  const group = new T.InstancedMesh(
    mergeGeometries(geometry),
    new T.MeshLambertMaterial({ color: 0x988574 }),
    distant ? 1800 : 180,
  );
  group.frustumCulled = false;
  group.count = 0;
  scene.add(group);
  return group;
}
const thickets = [alder(772), alder(831), alder(772, true), alder(831, true)];
export function deciduous(x, y, z, size, yaw, variant, dist, place) {
  const m = thickets[(variant % 2) + (dist > (mobile ? 53 : 95) ? 2 : 0)];
  if (m.count >= m.instanceMatrix.count) return false;
  place(m, x, y, z, yaw, size);
  return true;
}
const stem = new T.InstancedMesh(
  new T.CylinderGeometry(0.002, 0.014, 0.94, 7).translate(0, 0.47, 0),
  new T.MeshLambertMaterial({ color: 0x514338 }),
  2400,
);
stem.frustumCulled = false;
stem.count = 0;
scene.add(stem);
export function resetFirs() {
  for (let m of [...crowns, ...thickets, stem]) m.count = 0;
}
export function nearFir(x, y, z, size, yaw, variant, dist, place) {
  if (dist > (mobile ? 36 : 74)) return false;
  if (crowns[variant].count >= 800 || stem.count >= 2400) return false;
  place(crowns[variant], x, y - 0.088 * size, z, yaw, size);
  place(stem, x, y - 0.088 * size, z, yaw, size);
  return true;
}
