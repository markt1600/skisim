import { ability, rideTurn } from "./ability";
import { closeRider, resetClose, closePose } from "./riders";
import { contactTime, obstacle } from "./collisions.js";
import * as T from "three";
import {
  V,
  H,
  clamp,
  mix,
  scene,
  canvas,
  uniforms,
  snowRelief,
  mobile,
} from "./mountain";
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
const board = new T.Group(),
  jacket = torso.clone();
jacket.remove(jacket.children[3], jacket.children[7]);
box(board, 0x163548, 0, 0.044, 0, 0.29, 0.046, 1.46);
for (const s of [-1, 1]) {
  const z = s * 0.27;
  box(board, 0x1d2837, 0, 0.16, z, 0.29, 0.2, 0.135);
  segment(board, V(0, 0.23, z), V(0.19, 0.48, z * 1.18), 0.105, charcoal);
  segment(
    board,
    V(0.19, 0.48, z * 1.18),
    V(-0.07, 0.8, z * 0.53),
    0.128,
    charcoal,
  );
  box(board, 0x266480, 0, 0.077, s * 0.77, 0.275, 0.045, 0.15).rotation.x =
    -s * 0.36;
}
const decks = batch(board, 50),
  riders = batch(jacket, 50);
const base = batch(legs, 50),
  tops = batch(torso, 50),
  dummy = new T.Object3D();
let people = [];
const colors = [
  0xe83414, 0x098c9b, 0xf0b023, 0x265290, 0x812145, 0xe46d11, 0x313c48,
  0x8dbe35,
].map((c) => new T.Color(c));
const shadow = canvas(128, 256);
shadow.filter = "blur(5px)";
shadow.fillStyle = "white";
function silhouette(x, z, w, h, a = 0) {
  shadow.beginPath();
  shadow.ellipse(x, z, w, h, a, 0, Math.PI * 2);
  shadow.fill();
}
silhouette(64, 57, 17, 19);
silhouette(64, 109, 30, 50);
for (const side of [-1, 1]) {
  silhouette(64 + side * 34, 107, 9, 40, -side * 0.27);
  silhouette(64 + side * 15, 176, 13, 55, -side * 0.07);
}
const shade = new T.InstancedMesh(
  new T.PlaneGeometry(1.49, 2.41).rotateX(-Math.PI / 2),
  new T.MeshBasicMaterial({
    color: 0x244263,
    map: new T.CanvasTexture(shadow.canvas),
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
function put(mesh, q, yaw, pitch, angle, size, compression = 1) {
  dummy.position.copy(q);
  dummy.rotation.set(pitch, yaw, angle, "YXZ");
  dummy.scale.set(size, size * compression, size);
  dummy.updateMatrix();
  mesh.setMatrixAt(mesh.count++, dummy.matrix);
}
let mixMode = 0;
export function riderMix(value) {
  mixMode = value;
  for (const person of people)
    person.board = value === 2 || (!value && person.variant % 3 === 1);
}
export function arrival(r) {
  people = [];

  if (r.line || r.len < 100) return;
  const rand = T.MathUtils.seededRandom;
  // Stable encounters on replay, including routes with equal-length names.
  let seed = 1203;
  for (const c of r.m + r.name)
    seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  rand(seed);
  const spacing = r.style?.spacing ?? (r.d > 2 ? 118 : 55);
  for (let s = 44; s < r.len; s += spacing * (0.54 + rand() * 0.95)) {
    let i = people.length;
    const skill = ability(r.d, rand());
    const cruise = skill.speed * (0.86 + rand() * 0.28) * (r.style?.pace ?? 1);
    people.push({
      travel: s,
      variant: i,
      stance: i % 2 ? 1 : -1,
      board: mixMode === 2 || (!mixMode && i % 3 === 1),
      avoid: 0,
      grace: 0,
      drift: V(),
      slide: V(),
      down: 0,
      q: null,
      phase: rand() * 6.28,
      skill,
      cruise,
      pace: cruise,
      heading: 0,
      lean: 0,
      wedge: 0,
      side: i % 2 ? -1 : 1,
      turn: skill.frequency * (0.84 + rand() * 0.32),
      size: 0.91 + rand() * 0.16,
      color: colors[i % colors.length],
      passed: false,
    });
  }
}

// Advance other skiers on the same clock as the player. Never sweep a
// wraparound, a newly visible skier or a scrubbed position across the hill.
export function movePeople(r, from, to, d, dt, enabled, speed, canHit = true) {
  const first = r.star ? r.merge : 0,
    span = r.len - first;
  let hit = null;
  const nearby = [];
  for (const skier of people) {
    if (skier.down > 0) {
      const next = skier.q.clone().addScaledVector(skier.slide, dt);
      if (!obstacle(skier.q, next, 0.39)) {
        skier.drift.addScaledVector(skier.slide, dt);
        skier.q.copy(next);
      }
      skier.slide.multiplyScalar(Math.exp(-dt * 2.8));
      skier.down = Math.max(0, skier.down - dt);
      continue;
    }
    skier.grace = Math.max(0, skier.grace - dt);
    const last = skier.travel % span;
    skier.travel += skier.pace * dt;
    const u = (skier.travel % span) + first;
    const prev = skier.q;
    skier.q = null;
    if (
      !enabled ||
      Math.abs(u - d) > (mobile ? 160 : 245) ||
      u < first + 2 ||
      u >= r.len - 2
    ) {
      skier.passed = false;
      continue;
    }
    const width = r.width(u),
      v = r.dir(u),
      q = r.at(u);
    const grade =
      (H(q.x - v.x * 4, q.z - v.z * 4) - H(q.x + v.x * 4, q.z + v.z * 4)) / 8;
    const arc = rideTurn(skier, u, width, grade, dt);
    let dodge = 0;
    for (const peer of nearby) {
      const delta = (peer.u - u) * Math.sign(skier.pace - peer.pace);
      if (
        peer.side === skier.side &&
        delta > 0 &&
        delta < 7 + skier.skill.reaction * 2.4
      )
        dodge =
          skier.side *
          (skier.pace > peer.pace ? 1 : -1) *
          Math.min(width * 0.18, 1.4);
    }
    skier.avoid = mix(
      skier.avoid,
      dodge,
      1 - Math.exp(-dt * skier.skill.reaction),
    );
    const limit = Math.max(0, width - 0.55);
    const offset = clamp(
        skier.avoid + skier.side * (skier.lane + arc),
      -limit,
      limit,
    );
    q.x -= v.z * offset;
    q.z += v.x * offset;
    const continuous = prev && u - first >= last;
    if (!continuous) skier.drift.setScalar(0);
    q.add(skier.drift.multiplyScalar(Math.exp(-dt * 1.9)));
    if (obstacle(continuous ? prev : q, q, 0.37)) continue;
    skier.prev = continuous ? prev : q.clone();
    nearby.push(skier);
    skier.q = q;
    skier.u = u;
    skier.v = v;

    const distance = Math.hypot(q.x - to.x, q.z - to.z);
    if (distance < 3.7 && !skier.passed && Math.abs(speed - skier.pace) > 2) {
      passing(
        Math.sign((q.z - to.z) * v.x - (q.x - to.x) * v.z),
        Math.abs(speed - skier.pace),
      );
      skier.passed = true;
    }
    if (!canHit || skier.grace > 0) continue;
    const size =
      skier.size * clamp(Math.min(u - first, r.len - u) / 8, 0.12, 1);
    const f = contactTime(
      from,
      to,
      continuous ? prev : q,
      q,
      0.43 + 0.43 * size,
    );
    if (f <= 1 && (!hit || f < hit.t))
      hit = { t: f, kind: "Skier", skier, prev: continuous ? prev : q };
  }
  for (let i = 0; i < nearby.length; i++) {
    const a = nearby[i];
    if (a.grace || a === hit?.skier) continue;
    for (let j = 0; j < i; j++) {
      const b = nearby[j];
      if (b.grace || b === hit?.skier || Math.abs(a.u - b.u) > 3) continue;
      const t = contactTime(a.prev, a.q, b.prev, b.q, 0.39 * (a.size + b.size));
      if (t <= 1) {
        for (const skier of [a, b]) knockDown({ skier, t, prev: skier.prev });
        break;
      }
    }
  }
  return hit;
}
export function knockDown(hit) {
  const s = hit.skier;
  s.q.lerp(hit.prev, 1 - hit.t);
  s.down = 2.1;
  s.grace = 2;
  s.slide.copy(s.v).multiplyScalar(s.pace * 0.39);
  s.slide.x -= s.v.z * s.side * 1.35;
  s.slide.z += s.v.x * s.side * 1.35;
}
export function traffic(r, pos, d, enabled) {
  resetClose();
  shade.material.opacity = 0.39 - 0.31 * uniforms.storm.value;
  decks.count = riders.count = base.count = tops.count = shade.count = 0;
  if (!enabled || r.line) return;
  const first = r.star ? r.merge : 0;
  const visible = people
    .filter((p) => p.q)
    .sort((a, b) => a.q.distanceToSquared(pos) - b.q.distanceToSquared(pos));
  for (const skier of visible) {
    const { u, v, a, q } = skier;
    if (!q) continue;
    const distance = Math.hypot(q.x - pos.x, q.z - pos.z);
    const fall = clamp(Math.min((2.1 - skier.down) * 3.6, skier.down * 2.6));
    q.y = H(q.x, q.z) + 0.05 + (distance < 30 ? snowRelief(q.x, q.z) : 0);
    let yaw = Math.atan2(-v.x, -v.z) + skier.heading;
    let pitch = Math.atan(
      (H(q.x + v.x, q.z + v.z) - H(q.x - v.x, q.z - v.z)) * 0.5,
    );
    let lean = skier.lean;
    let size = skier.size * clamp(Math.min(u - first, r.len - u) / 8, 0.12, 1);
    const roll = skier.side * fall * 1.49;
    const feet = q.clone();
    feet.y += 0.14 * fall;
    if (
      distance > (mobile ? 23 : 44) ||
      !closeRider(skier, feet, yaw, pitch, lean, size, fall)
    ) {
      const bend =
        1 -
        (1 - fall) *
          (0.19 * Math.abs(lean) +
            0.033 * (1 + Math.sin(a * 2)) +
            (skier.board ? 0.045 : 0));
      put(
        skier.board ? decks : base,
        feet,
        yaw,
        pitch,
        roll - lean * (skier.board ? 0.72 : 0.14) * (1 - fall),
        size,
        bend,
      );
      let hip = V(0, 0.8 * size * bend, 0.04)
        .applyQuaternion(dummy.quaternion)
        .add(feet);
      const coat = skier.board ? riders : tops;
      coat.setColorAt(coat.count, skier.color);
      put(
        coat,
        hip,
        yaw + lean * 0.32 + (skier.board ? skier.stance * 1.06 : 0),
        pitch * (0.3 + 0.7 * fall),
        roll - lean * (1 - fall),
        size,
      );
    }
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
    if (shade.count >= 50) break;
  }
  for (let m of [base, tops, decks, riders, shade])
    m.instanceMatrix.needsUpdate = true;
  if (riders.instanceColor) riders.instanceColor.needsUpdate = true;
  if (tops.instanceColor) tops.instanceColor.needsUpdate = true;
}
