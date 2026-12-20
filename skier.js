import { obstacle } from "./collisions.js";
import * as T from "three";
import { scene, camera, V, H, clamp, canvas, snowRelief } from "./mountain";
import { contact } from "./contact";
import { box } from "./objects";
let rider = new T.Group(),
  body = new T.Group(),
  tips = new T.Group(),
  frame = new T.Group();
scene.add(rider);
rider.add(body);
scene.add(tips, frame);
const dark = 0x101b2c,
  orange = 0xff4515,
  ice = 0xe0f5ff;
function ski(g, s) {
  let a = new T.Group();
  g.add(a);
  let xyz = [],
    colors = [],
    idx = [];
  for (let i = 0; i <= 200; i++) {
    let z = 0.9 - i * 0.0095,
      w = (0.049 + 0.026 * z * z) * Math.sqrt(clamp((z + 1) * 12)),
      y = Math.max(0, -z - 0.71) ** 2 * 1.72;
    for (let side of [-1, 1]) {
      xyz.push(w * side, y, z);
      let stripe = z + 0.018 * side * s;
      let col = new T.Color(
        stripe < -0.94
          ? dark
          : stripe < -0.885
            ? orange
            : stripe < -0.87
              ? ice
              : stripe < -0.84
                ? orange
                : dark,
      );
      colors.push(col.r, col.g, col.b);
    }
    let j = i * 2;
    if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1);
  }
  let geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  let m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.32,
    }),
  );
  const flex = { value: 0 };
  a.userData.flex = flex;
  m.material.onBeforeCompile = (shader) => {
    shader.uniforms.bend = flex;
    shader.vertexShader =
      "uniform float bend;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n transformed.y+=bend*position.z*position.z;",
      );
  };
  a.add(m);

  box(a, orange, 0, 0.004, -0.39, 0.094, 0.005, 0.29);
  box(a, dark, 0, 0.008, -0.39, 0.023, 0.003, 0.29);
  box(a, 0x9faabb, 0, 0.036, -0.19, 0.105, 0.08, 0.15);
  a.position.x = s * 0.247;
  a.rotation.y = -s * 0.037;
  return a;
}
function limb(g, a, b, r, c) {
  let v = b.clone().sub(a),
    m = new T.Mesh(
      new T.CapsuleGeometry(r, Math.max(0.01, v.length() - r), 6, 12),
      new T.MeshStandardMaterial({ color: c }),
    );
  m.position.copy(a).lerp(b, 0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
  g.add(m);
  return m;
}
const legs = [],
  arms = [],
  blades = [];
function span(m, a, b) {
  const v = b.clone().sub(a);
  m.position.copy(a).lerp(b, 0.5);
  m.scale.y = v.length() / m.userData.rest;
  m.quaternion.setFromUnitVectors(V(0, 1, 0), v.normalize());
}
for (let s of [-1, 1]) {
  blades.push(ski(rider, s));
  ski(tips, s);
  box(rider, dark, s * 0.19, 0.14, 0, 0.155, 0.24, 0.31);
  const shin = limb(
    rider,
    V(0.19 * s, 0.2, 0),
    V(0.19 * s, 0.54, -0.2),
    0.106,
    dark,
  );
  const thigh = limb(
    rider,
    V(0.19 * s, 0.54, -0.2),
    V(0.114 * s, 0.87, 0.05),
    0.125,
    dark,
  );
  shin.userData.rest = 0.395;
  thigh.userData.rest = 0.42;
  legs.push({ shin, thigh, s });
  box(rider, 0x495666, 0.23 * s, 0.11, 0.11, 0.13, 0.094, 0.07);
  box(rider, 0xec6337, 0.23 * s, 0.15, 0.116, 0.125, 0.023, 0.078);
  limb(
    body,
    V(0.19 * s, 1.34, -0.08),
    V(0.145 * s, 1.12, 0.139),
    0.032,
    0x222932,
  );
  const upper = limb(body, V(), V(0, 0.34, 0), 0.096, orange),
    lower = limb(body, V(), V(0, 0.33, 0), 0.078, orange);
  const glove = limb(body, V(), V(0, 0.092, 0), 0.077, dark),
    pole = limb(body, V(), V(0, 1.24, 0), 0.013, dark);
  upper.userData.rest = 0.34;
  lower.userData.rest = 0.33;
  pole.userData.rest = 1.24;
  arms.push({
    upper,
    lower,
    glove,
    pole,
    basket: box(body, dark, 0, 0, 0, 0.11, 0.018, 0.11),
    s,
  });
  box(frame, dark, s * 1.13, 0, -1.32, 0.086, 3, 0.1);
}
limb(body, V(0, 0.89, 0.05), V(0, 1.32, -0.15), 0.224, orange).scale.x = 1.19;
limb(body, V(0, 1.31, 0.03), V(0, 1.05, 0.144), 0.155, dark);
box(body, 0x394451, 0, 1.18, 0.26, 0.231, 0.263, 0.124);
box(body, 0x101b28, 0, 1.12, 0.327, 0.23, 0.098, 0.018);
box(body, 0xe1e3da, 0, 1.25, 0.329, 0.175, 0.016, 0.012);
limb(body, V(0, 1.445, -0.113), V(0, 1.44, -0.14), 0.178, 0xae3219).scale.y =
  0.52;
limb(body, V(0, 1.49, -0.226), V(0, 1.62, -0.226), 0.157, dark);
box(body, 0x098fe1, 0, 1.55, -0.34, 0.28, 0.09, 0.1);
box(frame, dark, 0, -0.61, -1.19, 3, 0.083, 0.065);
box(frame, 0xb02619, 0, -0.91, -1.19, 3, 0.52, 0.07);
let inside = new T.Group();
frame.add(inside);
for (let side of [-1, 1]) {
  box(inside, dark, side * 1.13, 0, 1.32, 0.086, 3, 0.1);
  box(inside, dark, side * 1.13, -0.61, 0, 0.085, 0.08, 2.6);
  box(inside, 0x94211f, side * 1.13, -1, 0, 0.08, 0.73, 2.6);
  box(inside, dark, side * 0.93, -0.85, 0.2, 0.45, 0.19, 2);
}
box(inside, 0xa22b22, 0, -0.94, 1.32, 2.3, 0.72, 0.09);
box(inside, dark, 0, -1.27, 0, 2.35, 0.12, 2.68);
box(inside, 0x384754, 0, 1.1, 0, 2.35, 0.12, 2.68);
const flakes = new T.BufferGeometry(),
  spray = new T.BufferAttribute(new Float32Array(240 * 3), 3);
flakes.setAttribute("position", spray);
const flake = canvas(64),
  soft = flake.createRadialGradient(32, 32, 0, 32, 32, 32);
soft.addColorStop(0, "#fff");
soft.addColorStop(0.35, "#ffffffa0");
soft.addColorStop(1, "#ffffff00");
flake.fillStyle = soft;
flake.fillRect(0, 0, 64, 64);
const mist = new T.Points(
  flakes,
  new T.PointsMaterial({
    map: new T.CanvasTexture(flake.canvas),
    size: 0.077,
    color: 0xf4faff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  }),
);
mist.frustumCulled = false;
scene.add(mist);
const dots = Array.from({ length: 240 }, () => ({ life: 0 }));
let cursor = 0,
  emitted = 0,
  lastSpray = 0;
let lastYaw = 0,
  pitch = 0;
export function view({
  pos,
  dir,
  dt,
  lean,
  motion,
  t,
  speed,
  lookX,
  lookY,
  fall,
  chase,
  ride,
  walk,
  reset,
}) {
  let angle = Math.atan2(-dir.x, -dir.z),
    delta = angle - lastYaw;
  lastYaw +=
    Math.atan2(Math.sin(delta), Math.cos(delta)) *
    (reset ? 1 : 1 - Math.exp(-dt * 6));
  let slope = Math.atan2(H(pos.x + dir.x * 12, pos.z + dir.z * 12) - pos.y, 12);
  pitch +=
    ((ride ? -0.17 : clamp(slope * 0.67 - 0.105, -0.65, -0.04)) - pitch) *
    (reset ? 1 : 1 - Math.exp(-dt * 4));
  const pressure = clamp(motion.load - 1, -0.58, 1);
  const release = clamp(Math.abs(motion.rollRate) * 0.24);
  let bob = walk
    ? Math.sin(t * 11) * 0.049
    : contact.height * 0.54 +
      contact.chatter -
      contact.compression * 0.11 -
      pressure * 0.085 +
      release * 0.041 -
      motion.tuck * 0.1;
  rider.visible = chase && !ride && !walk;
  tips.visible = !chase && !ride && !walk;
  frame.visible = !!ride && !chase;
  frame.children[3].visible = inside.visible = !!ride?.gondola;
  // Each particle keeps its launch velocity in world space through a turn.
  const elapsed = reset ? 0 : clamp(t - lastSpray, 0, 0.12);
  lastSpray = t;
  const plume = clamp(
    (speed / 18) *
      (0.09 +
        contact.depth * 0.64 +
        contact.slide * 0.86 +
        Math.abs(lean) * 0.36) +
      motion.landing * 0.5,
  );
  if (reset) for (const dot of dots) dot.life = 0;
  if (!ride && !walk && speed > 2 && motion.air < 0.03) {
    emitted += elapsed * plume * 620;
    while (emitted >= 1) {
      emitted--;
      const a = dots[cursor++ % dots.length],
        s = Math.random() < 0.5 + 0.39 * lean ? -1 : 1;
      const lateral = s * (0.35 + Math.random() * 3.6 * plume),
        trail = 0.28 + Math.random() * 0.5;
      a.x = pos.x - dir.x * trail - dir.z * s * 0.23;
      a.z = pos.z - dir.z * trail + dir.x * s * 0.23;
      a.y = H(a.x, a.z) + snowRelief(a.x, a.z) + 0.06;
      a.vx = dir.x * speed * 0.22 - dir.z * lateral;
      a.vz = dir.z * speed * 0.22 + dir.x * lateral;
      a.vy = 0.54 + Math.random() * 3.1 * plume;
      a.life = 0.2 + Math.random() * 0.45;
    }
  }
  let live = 0;
  for (const a of dots)
    if ((a.life -= elapsed) > 0) {
      a.x += a.vx * elapsed;
      a.z += a.vz * elapsed;
      a.y += a.vy * elapsed - 4.905 * elapsed * elapsed;
      a.vy -= 9.81 * elapsed;
      if (a.y < H(a.x, a.z) - 0.08) {
        a.life = 0;
        continue;
      }
      spray.setXYZ(live++, a.x, a.y, a.z);
    }
  mist.visible = live > 0 && !ride;
  flakes.setDrawRange(0, live);
  mist.material.opacity = 0.47;
  mist.material.size = 0.093 + contact.depth * 0.068;
  spray.needsUpdate = true;
  for (let i = 0; i < 2; i++) frame.children[i].visible = !!ride?.gondola;
  rider.position.copy(pos);
  rider.position.y += 0.045 + contact.height + motion.air + fall * 0.17;
  rider.rotation.set(
    contact.pitch,
    angle - motion.slip,
    contact.roll + fall * 1.47,
    "YXZ",
  );

  body.position.y = -0.105 * contact.compression - 0.05 * pressure;
  body.rotation.x = -0.14 * motion.tuck - 0.18 * fall - 0.11 * motion.landing;

  if (rider.visible) {
    const pulse = Math.sin(motion.travel * 0.43);
    body.position.x = lean * 0.135;
    body.rotation.y = motion.slip * 0.56 + lean * 0.18 + fall * 0.42;
    for (const { upper, lower, pole, glove, basket, s } of arms) {
      const plant = clamp(-s * motion.rollRate * 0.38) * (1 - motion.tuck);
      const swing = s * pulse * 0.045 * (1 - motion.tuck);
      const shoulder = V(0.215 * s, 1.3, -0.12);
      const elbow = V(
        (0.36 + 0.065 * plant + 0.095 * fall) * s,
        1.045 + motion.tuck * 0.11,
        -0.065 + swing - 0.12 * plant,
      );
      const hand = V(
        (0.425 - 0.17 * motion.tuck + 0.17 * fall) * s,
        0.94 + motion.tuck * 0.23 - 0.14 * plant,
        -0.37 + swing - 0.17 * plant + fall * (0.27 + s * 0.25),
      );
      const tip = hand
        .clone()
        .add(
          V(
            0.235 * s,
            -0.83 + motion.tuck * 0.4 - 0.18 * plant,
            1 - plant * 0.77,
          ).setLength(1.23),
        );
      tip.y = Math.max(tip.y, 0.04 - body.position.y + s * lean * 0.09);
      span(upper, shoulder, elbow);
      span(lower, elbow, hand);
      span(pole, hand, tip);
      glove.position.copy(hand);
      basket.position.copy(tip).lerp(hand, 0.045);
    }
    body.rotation.z = -lean * 0.21 - contact.roll * 0.32;
    body.updateMatrix();
    for (const { shin, thigh, s } of legs) {
      const boot = V(0.234 * s, 0.19, 0);
      const knee = V(
        (0.188 + 0.095 * fall) * s + lean * 0.182,
        0.52 - 0.068 * contact.compression + 0.038 * s * lean,
        -0.18 -
          0.12 * contact.compression -
          0.076 * motion.tuck -
          0.14 * fall -
          0.075 * clamp(motion.air * 3),
      );
      const hip = V(0.112 * s, 0.86, 0.045).applyMatrix4(body.matrix);
      span(shin, boot, knee);
      span(thigh, knee, hip);
    }
  }
  let back = chase ? (ride ? 10 : 4.4) : 0;
  camera.position.copy(pos).addScaledVector(dir, -back);
  if (!ride && !walk)
    camera.position.addScaledVector(
      V(-dir.z, 0, dir.x),
      lean * (chase ? 0.24 : 0.31),
    );
  if (!ride) {
    const obstruction = obstacle(pos, camera.position, 0.12);
    if (obstruction)
      camera.position.lerp(pos, 1 - Math.max(0, obstruction.t - 0.03));
  }
  if (!ride) camera.position.y += motion.air - motion.landing * 0.075;
  camera.position.y += ride
    ? chase
      ? 3
      : ride.peak
        ? -3.5
        : -2.3
    : chase
      ? 2.65
      : 1.58 + bob - fall * 1.22;
  if (chase && !ride)
    camera.position.y = Math.max(
      camera.position.y,
      H(camera.position.x, camera.position.z) + 1.35,
    );
  camera.rotation.set(
    pitch + (chase ? -0.155 : 0) - fall * (chase ? 0.04 : 0.23),
    lastYaw,
    lean * 0.124 + fall * (chase ? 0.06 : 1.2) + contact.chatter * 0.34,
    "YXZ",
  );
  tips.position
    .copy(camera.position)
    .add(
      V(
        -lean * 0.08,
        -0.86 + contact.compression * 0.058,
        -0.21,
      ).applyQuaternion(camera.quaternion),
    );
  tips.quaternion.copy(camera.quaternion);
  tips.rotateY(-motion.slip * 0.69);
  tips.rotateX(
    0.095 +
      clamp((contact.pitch - slope) * 0.24, -0.095, 0.095) +
      contact.chatter,
  );
  for (let i = 0; i < 2; i++) {
    let ski = tips.children[i],
      side = i ? 1 : -1;
    ski.position.y =
      side * (contact.roll * 0.053 + contact.chatter) - 0.026 * contact.depth;
    ski.position.x = side * (0.247 + 0.046 * contact.brake);
    const pressure = 1 - side * motion.balance * 0.63;
    const pitchDelta =
      (i ? contact.rightPitch : contact.leftPitch) - contact.pitch;
    ski.rotation.z = -lean * 0.43 * pressure + contact.roll * 0.34;
    ski.rotation.x = clamp(pitchDelta, -0.12, 0.12) * 0.45;
    blades[i].rotation.x = ski.rotation.x;
    blades[i].rotation.z = -lean * 0.53 * pressure;
    blades[i].rotation.y = side * (0.155 * contact.brake - 0.037 + fall * 0.38);
    blades[i].userData.flex.value = ski.userData.flex.value =
      motion.flex * 0.032 * pressure + contact.chatter;
    ski.rotation.y = side * (0.21 * contact.brake - 0.037);
  }
  tips.rotateY(-lean * 0.072 - motion.slip * 0.57);
  frame.position.copy(camera.position);
  frame.rotation.set(0, lastYaw, 0, "YXZ");
  camera.rotation.y += lookX;
  camera.rotation.x += lookY;
}
