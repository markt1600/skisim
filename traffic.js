import * as T from "three";
import { V, H, clamp, mix, scene, snowRelief, mobile } from "./mountain";
import { batch, box } from "./objects";
import { passing } from "./sound";

// Shared low-poly equipment and clothing. Each skier has an independent
// choice of line, turn period, pace and upper-body counter rotation.
const legs = new T.Group(),
  torso = new T.Group(),
  charcoal = 0x182336;
function segment(parent, start, end, r, color) {
  let v = end.clone().sub(start);
  let mesh = new T.Mesh(
    new T.CapsuleGeometry(r, Math.max(0.01, v.length() - r), 3, 6),
    new T.MeshBasicMaterial({ color }),
  );
  mesh.position.copy(start).lerp(end, 0.5);
  mesh.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
  parent.add(mesh);
  return mesh;
}
for (let s of [-1, 1]) {
  let x = 0.18 * s;
  box(legs, 0x232938, x, 0.035, 0, 0.106, 0.032, 1.73);
  box(legs, 0x303740, x, 0.15, 0, 0.14, 0.23, 0.29);
  segment(legs, V(x, 0.22, 0), V(x, 0.52, -0.19), 0.098, charcoal);
  segment(legs, V(x, 0.52, -0.19), V(x * 0.71, 0.85, 0.056), 0.124, charcoal);
  segment(
    torso,
    V(0.2 * s, 0.46, -0.12),
    V(0.34 * s, 0.23, -0.025),
    0.086,
    0xffffff,
  );
  segment(
    torso,
    V(0.34 * s, 0.23, -0.025),
    V(0.41 * s, 0.13, -0.33),
    0.071,
    0xe8edf2,
  );
  segment(
    torso,
    V(0.41 * s, 0.13, -0.33),
    V(0.43 * s, 0.105, -0.39),
    0.075,
    0x1c2430,
  );
  segment(
    torso,
    V(0.42 * s, 0.15, -0.36),
    V(0.71 * s, -0.74, 0.48),
    0.014,
    0x323637,
  );
}
segment(torso, V(0, 0, 0.04), V(0, 0.47, -0.12), 0.221, 0xffffff).scale.x =
  1.16;
segment(torso, V(0, 0.64, -0.17), V(0, 0.79, -0.21), 0.158, 0x202330);
box(torso, 0x3a536c, 0, 0.723, -0.22, 0.322, 0.082, 0.207);
const base = batch(legs, 50),
  tops = batch(torso, 50),
  dummy = new T.Object3D();
let people = [],
  time = 0;
const colors = [
  0xe83414, 0x098c9b, 0xf0b023, 0x265290, 0x812145, 0xe46d11, 0x313c48,
  0x8dbe35,
].map((c) => new T.Color(c));
const shade = new T.InstancedMesh(
  new T.PlaneGeometry(0.62, 2.35).rotateX(-Math.PI / 2),
  new T.MeshBasicMaterial({
    color: 0x244263,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
    side: T.DoubleSide,
  }),
  50,
);
shade.count = 0;
shade.frustumCulled = false;
scene.add(shade);
function put(mesh, q, yaw, pitch, angle, size) {
  dummy.position.copy(q);
  dummy.rotation.set(pitch, yaw, angle, "YXZ");
  dummy.scale.setScalar(size);
  dummy.updateMatrix();
  mesh.setMatrixAt(mesh.count++, dummy.matrix);
}
export function arrival(r) {
  people = [];
  time = 0;
  if (r.line || r.len < 100) return;
  const rand = T.MathUtils.seededRandom;
  rand(1203 + r.name.length);
  const spacing = r.style?.spacing ?? (r.d > 2 ? 118 : 55);
  for (let s = 44; s < r.len; s += spacing * (0.54 + rand() * 0.95)) {
    let i = people.length;
    people.push({
      start: s,
      phase: rand() * 6.28,
      pace: (7 + rand() * 8) * (r.style?.pace ?? 1),
      side: i % 2 ? -1 : 1,
      turn: 0.084 + rand() * 0.052,
      size: 0.91 + rand() * 0.16,
      color: colors[i % colors.length],
      passed: false,
    });
  }
}
export function traffic(r, pos, d, dt, enabled, speed) {
  time += dt;
  base.count = tops.count = shade.count = 0;
  if (!enabled || r.line || !people.length) return;
  let first = r.star ? r.merge : 0;
  for (let skier of people) {
    const span = r.len - first;
    if (span <= 0) continue;
    let u = ((skier.start + skier.pace * time) % span) + first;
    if (Math.abs(u - d) > (mobile ? 160 : 245)) {
      skier.passed = false;
      continue;
    }
    if (u < first + 2 || u >= r.len - 2) continue;
    const width = r.width(u),
      a = u * skier.turn + skier.phase;
    let v = r.dir(u),
      q = r.at(u);
    const offset =
      skier.side *
      (Math.min(width * 0.52, 6.5) +
        Math.sin(a) * Math.min(2.45, width * 0.21));
    q.x -= v.z * offset;
    q.z += v.x * offset;
    const distance = Math.hypot(q.x - pos.x, q.z - pos.z);
    if (distance < 5) {
      // Keep a berth around the player's line during overtakes.
      let side = (q.z - pos.z) * v.x - (q.x - pos.x) * v.z;
      let avoid =
        (1 - distance / 5) ** 2 * 2.2 * (Math.sign(side) || skier.side);
      q.x -= v.z * avoid;
      q.z += v.x * avoid;
      if (!skier.passed && distance < 3.7 && Math.abs(speed - skier.pace) > 2) {
        passing(Math.sign(side), Math.abs(speed - skier.pace));
        skier.passed = true;
      }
    }
    q.y = H(q.x, q.z) + 0.05 + (distance < 30 ? snowRelief(q.x, q.z) : 0);
    let yaw = Math.atan2(-v.x, -v.z) - Math.cos(a) * skier.side * 0.245;
    let pitch = Math.atan(
      (H(q.x + v.x, q.z + v.z) - H(q.x - v.x, q.z - v.z)) * 0.5,
    );
    let lean = -Math.sin(a) * skier.side * 0.42;
    let size = skier.size * clamp(Math.min(u - first, r.len - u) / 8, 0.12, 1);
    put(base, q, yaw, pitch, -lean * 0.14, size);
    let hip = V(0, 0.8 * size, 0.04)
      .applyQuaternion(dummy.quaternion)
      .add(q);
    tops.setColorAt(tops.count, skier.color);
    put(tops, hip, yaw + lean * 0.32, pitch * 0.3, -lean, size);
    let mid = V(q.x + 0.81, q.y, q.z - 0.66);
    mid.y =
      H(mid.x, mid.z) + 0.046 + (distance < 30 ? snowRelief(mid.x, mid.z) : 0);
    put(
      shade,
      mid,
      -0.884,
      Math.atan(
        (H(mid.x + 0.8, mid.z - 0.66) - H(mid.x - 0.8, mid.z + 0.66)) * 0.48,
      ),
      0,
      size,
    );
    if (base.count >= 50) break;
  }
  for (let m of [base, tops, shade]) m.instanceMatrix.needsUpdate = true;
  if (tops.instanceColor) tops.instanceColor.needsUpdate = true;
}
