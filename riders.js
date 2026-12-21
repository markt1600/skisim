import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { V, scene, clamp, mobile, canvas } from "./mountain";
// Nearby articulated figures share meshes. Sewn panels, boot clips and
// bindings are batched by joint so they follow the rider under load.
const ink = 0x142031,
  black = 0x11151d,
  trim = 0x657381,
  silver = 0xb8c4cc,
  white = 0xe9f1eb;
const up = V(0, 1, 0),
  pi = Math.PI,
  TAU = 2 * pi;
const gear = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.51,
  side: T.DoubleSide,
});
const fabric = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.89,
  side: T.DoubleSide,
});
fabric.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    "#include <color_fragment>",
    `
 #include <color_fragment>
 float weave=fract(sin(dot(floor(vViewPosition.xy*430.),vec2(17.49,72.61)))*21913.);
 diffuseColor.rgb*=1.+.059*(weave-.5)*(1.-smoothstep(1.,9.,length(vViewPosition)));
 `,
  );
};
function part() {
  const parts = [];
  function add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute("uv");
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const a = new Float32Array(g.attributes.position.count * 3),
      c = new T.Color(color);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    parts.push(g);
  }
  function oval(c, x, y, z, w, h, d, ...rot) {
    add(new T.SphereGeometry(1, 16, 10).scale(w, h, d), c, x, y, z, ...rot);
  }
  function box(c, x, y, z, w, h, d, ...rot) {
    add(new T.BoxGeometry(w, h, d), c, x, y, z, ...rot);
  }
  function rod(c, x, y, z, r, h, ...rot) {
    add(new T.CylinderGeometry(r, r, h, 10), c, x, y, z, ...rot);
  }
  // Elliptical cross sections with alternating folds at articulated joints.
  function shell(rows, color, fold = 0.024) {
    const vertices = [],
      colors = [],
      ix = [],
      n = 24;
    rows.forEach(([y, w, d, z = 0, shade = 1], j) => {
      for (let i = 0; i < n; i++) {
        const t = (TAU * i) / n,
          k = j * n + i,
          l = j * n + ((i + 1) % n);
        const ripple =
          Math.cos(5 * t + j * 0.68) + 0.6 * Math.sin(8 * t - j * 0.37);
        const r = 1 + fold * ripple;
        vertices.push(
          w * r * Math.sin(t),
          y + fold * 0.25 * Math.sin(t * 3 + j),
          z + d * r * Math.cos(t),
        );
        const c = new T.Color(
          typeof color === "function" ? color(j, t) : color,
        );
        c.multiplyScalar(shade * (0.96 + 0.035 * ripple));
        colors.push(c.r, c.g, c.b);
        if (j) ix.push(k - n, l - n, k, k, l - n, l);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
  }
  return { oval, box, rod, shell, add, finish: () => mergeGeometries(parts) };
}
function jacket(pack) {
  const g = part();
  g.shell(
    [
      [-0.09, 0.03, 0.04],
      [-0.08, 0.204, 0.153, 0, 0.55],
      [-0.046, 0.211, 0.15, 0, 0.84],
      [0.006, 0.202, 0.144],
      [0.049, 0.211, 0.157, 0.006, 0.77],
      [0.08, 0.205, 0.149, 0, 0.94],
      [0.115, 0.192, 0.136, 0, 0.79],
      [0.15, 0.201, 0.14],
      [0.24, 0.205, 0.152, -0.01],
      [0.3, 0.214, 0.16, -0.012, 0.96],
      [0.39, 0.232, 0.156, -0.009],
      [0.451, 0.235, 0.143, 0, 0.87],
      [0.507, 0.187, 0.131],
      [0.538, 0.123, 0.108],
      [0.56, 0.056, 0.07],
    ],
    (j, t) =>
      j === 1 || j === 11 || (j > 11 && Math.abs(Math.sin(t)) > 0.7)
        ? 0x6c7e90
        : 0xffffff,
  );
  g.oval(0xa3b2c5, 0, 0.461, 0.111, 0.192, 0.108, 0.115);
  g.oval(0x333b49, 0, 0.545, 0.01, 0.148, 0.071, 0.135);
  g.box(ink, 0, 0.222, -0.165, 0.011, 0.559, 0.011);
  for (const s of [-1, 1]) {
    g.box(
      0x8591a0,
      0.135 * s,
      0.119,
      -0.119,
      0.009,
      0.14,
      0.011,
      0,
      0,
      s * 0.38,
    );
    if (pack)
      g.oval(
        0x292e3c,
        s * 0.146,
        0.322,
        -0.11,
        0.034,
        0.217,
        0.04,
        0,
        0,
        -s * 0.17,
      );
  }
  return g.finish();
}
function backpack() {
  const g = part();
  g.oval(ink, 0, 0.247, 0.18, 0.166, 0.252, 0.099);
  g.oval(0x374855, 0, 0.244, 0.225, 0.144, 0.205, 0.073);
  g.box(trim, 0, 0.196, 0.296, 0.15, 0.009, 0.008);
  g.box(0xe2ac53, 0, 0.365, 0.28, 0.048, 0.019, 0.006);
  for (const s of [-1, 1]) {
    g.box(
      black,
      s * 0.104,
      0.242,
      0.276,
      0.018,
      0.274,
      0.016,
      -0.06,
      0,
      -s * 0.06,
    );
    g.box(trim, s * 0.104, 0.18, 0.282, 0.026, 0.03, 0.015);
  }
  return g.finish();
}
function head(light) {
  const g = part(),
    c = light ? white : 0x252e37;
  g.oval(black, 0, 0.008, 0, 0.098, 0.138, 0.104);
  g.oval(0x262e39, 0, -0.032, -0.051, 0.094, 0.071, 0.078);
  g.oval(c, 0, 0.086, 0.002, 0.128, 0.116, 0.149);
  g.oval(c, 0, 0.098, -0.091, 0.128, 0.024, 0.099);
  g.oval(black, 0, 0.048, -0.087, 0.133, 0.071, 0.079);
  for (const s of [-1, 1]) {
    g.oval(black, s * 0.112, 0.013, 0.002, 0.024, 0.071, 0.052);
    g.box(ink, s * 0.12, 0.052, 0.01, 0.013, 0.044, 0.153, 0.1);
    g.box(0x9097a2, s * 0.127, 0.051, -0.004, 0.004, 0.012, 0.047, 0.1);
    for (let j = 0; j < 3; j++)
      g.oval(
        black,
        s * (0.03 + 0.027 * j),
        0.198 - j * 0.008,
        0.027,
        0.007,
        0.005,
        0.044,
      );
  }
  g.box(ink, 0, 0.062, 0.14, 0.105, 0.035, 0.009);
  g.box(trim, 0, 0.066, 0.149, 0.022, 0.047, 0.009);
  return g.finish();
}
const lens = new T.SphereGeometry(1, 28, 16)
  .scale(0.123, 0.052, 0.058)
  .translate(0, 0.051, -0.119);
const glass = new T.MeshStandardMaterial({
  color: 0x4695bd,
  metalness: 0.39,
  roughness: 0.13,
});
glass.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
 vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
 float horizon=.055+sin(ray.x*14.)*.045+sin(ray.z*33.)*.021;
 outgoingLight=mix(vec3(.014,.035,.078),vec3(.64,.91,1.),smoothstep(horizon-.03,horizon+.02,ray.y));
 outgoingLight=mix(outgoingLight,vec3(.018,.19,.38),smoothstep(.06,.82,ray.y));
 outgoingLight+=vec3(.84,.33,.04)*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
 #include <opaque_fragment>`,
  );
};
function section(r, coat = false, boot = false) {
  const g = part();
  const radii = boot
    ? [0.74, 0.9, 0.94, 1.16, 1, 0.98, 1.05, 1, 1, 0.65]
    : [0.68, 0.94, 1, 0.95, 0.98, 1, 0.97, 1.03, 0.95, 0.63];
  g.shell(
    radii.map((v, j) => [
      j / 9,
      v * r,
      v * r * 0.97,
      0,
      j === 3 || j === 6 ? 0.72 : 1,
    ]),
    (j) =>
      coat ? (j < 2 ? 0x657585 : 0xffffff) : j === 1 ? 0x273441 : 0x202b39,
    0.043,
  );
  return g.finish();
}
function glove() {
  const g = part();
  g.oval(black, 0, 0, 0, 0.059, 0.073, 0.078);
  g.oval(trim, 0, 0.044, 0.01, 0.05, 0.031, 0.058);
  g.oval(black, 0.048, 0, -0.025, 0.022, 0.035, 0.046);
  return g.finish();
}
function pole() {
  const g = part();
  g.rod(0x8697a2, 0, 0.51, 0, 0.008, 1);
  g.rod(ink, 0, 0.96, 0, 0.017, 0.148);
  g.rod(black, 0, 0.06, 0, 0.045, 0.012);
  g.rod(ink, 0, 0.105, 0, 0.012, 0.095);
  return g.finish();
}
function equipment(board, s) {
  const g = part(),
    v = [],
    idx = [],
    n = 64;
  for (let i = 0; i <= n; i++) {
    const t = (2 * i) / n - 1,
      u = Math.abs(t),
      z = t * (board ? 0.81 : 0.91);
    const w =
      (board ? 0.139 + 0.018 * u * u : 0.05 + 0.015 * u * u) *
      Math.sqrt(Math.min(1, (1 - u) * 12 + 0.006));
    const y =
      0.028 + Math.max(0, u - 0.74) ** 2 * (board ? 1.48 : t < 0 ? 1.88 : 0.53);
    for (const [x, h] of [
      [-w, 0],
      [w, 0],
      [w, 0.024],
      [-w, 0.024],
    ])
      v.push(x, y + h, z);
    if (i)
      for (let j = 0; j < 4; j++) {
        const k = i * 4 + j,
          l = i * 4 + ((j + 1) % 4);
        idx.push(k - 4, k, l, l, l - 4, k - 4);
      }
  }
  const base = new T.BufferGeometry();
  base.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  base.setIndex(idx);
  base.computeVertexNormals();
  g.add(base, board ? 0x175463 : ink);
  for (const a of [-1, 1]) {
    g.box(
      board ? 0xeda534 : 0xec462b,
      0,
      0.054,
      a * (board ? 0.51 : 0.58),
      board ? 0.26 : 0.104,
      0.005,
      0.091,
    );
    g.box(
      white,
      0,
      0.055,
      a * (board ? 0.445 : 0.515),
      board ? 0.26 : 0.107,
      0.004,
      0.014,
    );
  }
  for (const side of board ? [-1, 1] : [s]) {
    const z = board ? 0.265 * side : 0,
      yaw = board ? 1.35 * side * -1 : 0;
    g.box(black, 0, 0.075, z, board ? 0.23 : 0.107, 0.043, board ? 0.15 : 0.4);
    g.oval(ink, 0, 0.135, z, 0.071, 0.077, 0.162, 0, yaw);
    g.oval(0x323e4b, 0, 0.212, z, 0.075, 0.122, 0.084);
    for (let i = 0; i < 3; i++)
      g.box(
        i === 2 ? 0xeaa53a : silver,
        0,
        0.147 + i * 0.043,
        z,
        0.154,
        0.013,
        0.122,
        0,
        yaw,
      );
    if (!board)
      for (const a of [-1, 1])
        g.box(trim, 0, 0.114, 0.175 * a, 0.115, 0.075, 0.055);
  }
  return g.finish();
}
const jackets = [jacket(false), jacket(true)],
  helmets = [head(false), head(true)],
  bag = backpack(),
  mitten = glove(),
  poleGeo = pole(),
  thigh = section(0.112),
  shin = section(0.091, false, true),
  sleeve = section(0.083, true),
  cuff = section(0.071, true),
  skis = [equipment(false, -1), equipment(false, 1)],
  deck = equipment(true, 1);
function mesh(parent, g, mat = gear) {
  const m = new T.Mesh(g, mat);
  parent.add(m);
  return m;
}
function span(m, start, end, overlap = 0) {
  const v = end.clone().sub(start);
  m.position.copy(start).addScaledVector(v, -overlap);
  m.scale.y = v.length() * (1 + 2 * overlap);
  m.quaternion.setFromUnitVectors(up, v.normalize());
}
function make() {
  const root = new T.Group(),
    coat = fabric.clone();
  coat.onBeforeCompile = fabric.onBeforeCompile;
  const body = mesh(root, jackets[0], coat),
    head = mesh(body, helmets[0]),
    pack = mesh(body, bag);
  mesh(head, lens, glass);
  const board = mesh(root, deck);
  const sides = [-1, 1].map((s, i) => ({
    s,
    ski: mesh(root, skis[i]),
    leg: mesh(root, shin, fabric),
    pant: mesh(root, thigh, fabric),
    upper: mesh(root, sleeve, coat),
    lower: mesh(root, cuff, coat),
    hand: mesh(root, mitten),
    pole: mesh(root, poleGeo),
  }));
  scene.add(root);
  return { root, body, head, pack, coat, board, sides };
}
const pool = [];
let count = 0;
export function resetClose() {
  count = 0;
  for (const r of pool) r.root.visible = false;
}
export function closeRider(p, feet, yaw, pitch, lean, size, fall) {
  if (count >= (mobile ? 3 : 7)) return false;
  const rig = pool[count] ?? (pool[count] = make());
  count++;
  const { root, body, head, pack, coat, board, sides } = rig;
  const snowboard = p.board,
    stance = p.stance,
    turn = Math.sin(p.a),
    swing = Math.cos(p.a),
    pressure = Math.abs(lean),
    style = p.variant;
  const learning = p.skill.name === "novice" ? 1 - fall : 0;
  const wedge = p.wedge * (1 - fall);
  const tuck = clamp((p.pace - 8) * 0.09) * (1 - fall),
    twist = snowboard ? stance * (1.07 + 0.16 * turn) : lean * 0.45;
  root.visible = true;
  root.position.copy(feet);
  root.rotation.set(pitch, yaw, p.side * fall * 1.48, "YXZ");
  root.scale.setScalar(size);
  coat.color.copy(p.color);
  head.geometry = helmets[style % 2];
  pack.visible = style % 3 === 0;
  body.geometry = jackets[+pack.visible];
  const hip = V(
    lean * (snowboard ? 0.54 : 0.42),
    0.84 -
      0.2 * pressure -
      0.065 * tuck -
      (snowboard ? 0.084 : 0) -
      0.12 * fall,
    0.055 + 0.077 * tuck,
  );
  body.position.copy(hip);
  body.rotation.set(
    -0.19 - 0.25 * tuck - 0.16 * fall - pitch * 0.43,
    twist,
    -lean * (snowboard ? 0.69 : 0.44),
    "YXZ",
  );
  head.position.set(0, 0.614, -0.067);
  head.rotation.set(
    -body.rotation.x * 0.75,
    -twist * 0.78 - swing * 0.18,
    lean * 0.18,
  );
  board.visible = snowboard;
  board.rotation.z = -lean * 0.86;
  board.position.y = pressure * 0.108;
  for (const { s, ski, leg, pant, upper, lower, hand, pole } of sides) {
    ski.visible = pole.visible = !snowboard;
    const foot = V(
      snowboard ? 0 : s * (0.164 + wedge * 0.38 + fall * 0.18),
      0.215,
      snowboard ? s * 0.265 : s * lean * 0.11,
    );
    ski.position.set(foot.x, 0, foot.z);
    ski.rotation.set(
      0.018 * s * turn,
      s * (0.018 + wedge + fall * 0.46),
      -lean * 0.88,
    );
    const knee = foot
      .clone()
      .lerp(hip, 0.49)
      .add(
        V(
          snowboard ? -0.16 * stance : 0.115 * lean - s * wedge * 0.28,
          0.031,
          snowboard ? s * 0.103 : -0.17 - 0.086 * tuck,
        ),
      );
    span(leg, foot, knee, 0.14);
    span(
      pant,
      knee,
      hip.clone().add(V(s * 0.113, 0.016, 0).applyQuaternion(body.quaternion)),
      0.12,
    );
    const joint = (x, y, z) =>
      V(x, y, z).applyQuaternion(body.quaternion).add(hip);
    const shoulder = joint(0.202 * s, 0.422, -0.01),
      plant = clamp(-s * swing * p.side) * (1 - tuck) * (1 - learning);
    const elbow = joint(
      s * ((snowboard ? 0.42 : 0.32) + learning * 0.06) + s * 0.1 * fall,
      0.219 + 0.067 * s * turn,
      -0.02 + 0.061 * s * swing,
    );
    const wrist = joint(
      s * ((snowboard ? 0.59 : 0.39) + learning * 0.14) + s * 0.12 * fall,
      0.112 +
        0.21 * learning +
        0.17 * tuck -
        0.095 * plant +
        (snowboard ? 0.13 * s * turn : 0),
      snowboard ? -0.12 : -0.296 - 0.12 * plant,
    );
    span(upper, elbow, shoulder, 0.19);
    span(lower, wrist, elbow, 0.135);
    hand.position.copy(wrist);
    if (!snowboard) {
      const drop = Math.min(wrist.y - 0.025, 0.69 + plant * 0.44);
      const tip = wrist
        .clone()
        .add(
          V(0.18 * s, -drop, Math.sqrt(Math.max(0.012, 1.31 - drop * drop))),
        );
      span(pole, tip, wrist);
    }
  }
  return true;
}
export function closePose() {
  return pool.find((r) => r.root.visible)?.root.rotation.z;
}
