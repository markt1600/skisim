import { world } from "./collisions.js";
import * as T from "three";
import { H, routeHeight, scene, V, clamp, roofs, cliff } from "./mountain";
import { box, bake } from "./objects";
const rand = T.MathUtils.seededRandom;
function post(group, p, v, width, color) {
  let a = new T.Mesh(
    new T.CylinderGeometry(width * 0.88, width, v.length(), 9),
    new T.MeshStandardMaterial({ color }),
  );
  a.position.copy(p).addScaledVector(v, 0.5);
  a.quaternion.setFromUnitVectors(V(0, 1, 0), v.clone().normalize());
  group.add(a);
}
function onSide(r, d, w) {
  const p = r.at(d),
    v = r.dir(d);
  p.x -= v.z * w;
  p.z += v.x * w;
  p.y = routeHeight(p.x, p.z, r);
  return p;
}
function rail(g, r, start, end, side, count, flare = 0) {
  let prev;
  for (let d = start; d <= end; d += 2.6) {
    const q = onSide(r, d, side + (prev ? 0 : flare));
    post(g, q.clone().add(V(0, -0.44, 0)), V(0, 1.61, 0), 0.072, 0x655039);
    post(g, q.clone().add(V(0, 1.17, 0)), V(0, 0.032, 0), 0.074, 0xe1eafa);
    for (let k = 0; k < count; k++)
      if (prev) {
        let v = q.clone().sub(prev),
          a = prev.clone().lerp(q, 0.5);
        let beam = box(
          g,
          0x937655,
          a.x,
          a.y + 1 - k * 0.38,
          a.z,
          0.085,
          0.123,
          v.length() + 0.04,
        );
        const length = v.length();
        beam.quaternion.setFromUnitVectors(V(0, 0, 1), v.normalize());
        if (k === 0) {
          const snow = box(
            g,
            0xe8f0fe,
            a.x,
            a.y + 1.078,
            a.z,
            0.095,
            0.032,
            length - 0.088,
          );
          snow.quaternion.copy(beam.quaternion);
          const pin = q
            .clone()
            .add(V(0, 1, 0))
            .addScaledVector(v, -0.135);
          const across = V(-v.z, 0, v.x).normalize();
          post(
            g,
            pin.addScaledVector(across, -0.055),
            across.multiplyScalar(0.11),
            0.019,
            0x403b37,
          );
        }
      }
    if (prev) world.add("Fence", [prev, q], 0.085);
    prev = q;
  }
}
function boulder(g, p, size) {
  world.add("Rock", [p.clone()], size * 0.86);
  // Fractured outcrops and snow share one surface. Shape the same vertex
  // identically on adjoining triangles so the silhouette stays watertight.
  const raw = new T.DodecahedronGeometry(1, size > 1.5 ? 4 : 2);
  // Share normals across UV seams so snow follows ledges across faces.
  raw.deleteAttribute("uv");
  raw.deleteAttribute("normal");
  const stone = mergeVertices(raw);
  const xyz = stone.attributes.position;
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i),
      y = xyz.getY(i),
      z = xyz.getZ(i);
    const breakage =
      0.095 * Math.sin(6 * x + 2 * z + p.x) +
      0.064 * Math.sin(8 * z - 4 * y + p.z);
    const ledge = 0.074 * Math.sin(10 * y + 2 * x - z + p.x);
    const k = 1 + breakage + ledge;
    xyz.setXYZ(
      i,
      (x * k + y * 0.14) * size,
      (y * (0.83 + breakage) + 0.13 * x - 0.08 * z) * size,
      z * k * 0.88 * size,
    );
  }
  stone.computeVertexNormals();
  const rock = new T.Mesh(stone, rockFinish);
  rock.position.copy(p);
  g.add(rock);
}
const rockFinish = new T.MeshStandardMaterial({ roughness: 0.94 });
rockFinish.onBeforeCompile = (shader) => {
  shader.uniforms.faceTex = { value: cliff };
  shader.vertexShader =
    "varying vec3 outcrop,facet;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n outcrop=position;facet=normal;",
    );
  shader.fragmentShader =
    "uniform sampler2D faceTex;varying vec3 outcrop,facet;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
    vec3 weights=pow(abs(facet),vec3(4.));
    weights/=max(.001,dot(weights,vec3(1.)));
    vec3 q=outcrop/vec3(7.,5.,7.);
    vec3 mineral=texture2D(faceTex,q.zy).rgb*weights.x+
      texture2D(faceTex,q.xz).rgb*weights.y+texture2D(faceTex,q.xy).rgb*weights.z;
    float cracks=dot(mineral,vec3(.3,.57,.13));
    float frost=smoothstep(.36,.68,normalize(facet).y+clamp((cracks-.19)*1.65,-.29,.29));
    vec3 granite=mineral*vec3(.43,.49,.56)+vec3(.016,.022,.031);
    vec3 snow=vec3(.68,.78,.92)*(.86+.14*facet.y+.12*cracks);
    diffuseColor.rgb=mix(granite,snow,frost);
  `,
    );
};
// Short play-area approaches are inferred. Put the structures beside
// the line so an estimated location cannot obstruct the auto guide.
function playArea(r, castle) {
  const group = new T.Group(),
    p = onSide(r, Math.min(r.len * 0.59, 17), castle ? 5.3 : -5.5);
  const dir = r.dir(7);
  const wall = (...a) => box(group, ...a);
  const wood = 0x795137,
    trim = 0x462e1e,
    white = 0xe9f1f8;
  if (castle) {
    const stone = 0xd6d2c9;
    for (const side of [-1, 1]) {
      wall(stone, side * 2.12, 0.95, 0, 1.8, 4.6, 4.2);
      wall(0x48444a, side * 2.12, 3.22, 0, 1.94, 0.11, 4.36);
      wall(white, side * 2.12, 3.31, 0, 1.96, 0.17, 4.39);
      for (let j = 0; j < 3; j++) {
        wall(stone, side * (1.4 + j * 0.71), 3.62, 1.88, 0.48, 0.69, 0.55);
        wall(0x45414a, side * (1.4 + j * 0.71), 3.92, 1.88, 0.54, 0.105, 0.6);
        wall(white, side * (1.4 + j * 0.71), 4, 1.88, 0.55, 0.118, 0.61);
      }
      for (let j = 0; j < 10; j++)
        for (let k = 0; k < 3; k++)
          wall(
            [0xd2cfc8, 0xcac8c3, 0xd9d5cc][(j + k) % 3],
            side * (1.53 + k * 0.59),
            0.12 + j * 0.311,
            2.12,
            0.566,
            0.284,
            0.09,
          );
    }
    // Jyu8knzlcwc shows the grated walkway, enclosed green slide and blue landing pad.
    for (let i = 0; i < 23; i++) {
      wall(0x847044, 0, 3.39, -1.98 + i * 0.18, 1.19, 0.052, 0.106);
    }
    for (const side of [-1, 1]) {
      wall(stone, side * 0.72, 3.72, 0, 0.18, 0.84, 4.14);
      for (let i = 0; i < 4; i++) {
        wall(stone, side * 0.72, 4.28, 1.6 - i * 1.07, 0.19, 0.38, 0.59);
        wall(0x45414a, side * 0.72, 4.5, 1.6 - i * 1.07, 0.23, 0.08, 0.63);
      }
    }
    const slide = new T.CatmullRomCurve3([
      V(2.75, 2.9, 0.9),
      V(3.75, 2.52, 1.1),
      V(4.5, 1.93, 1.9),
      V(4.66, 1.56, 3.3),
      V(4.65, 1.49, 4.15),
    ]);
    group.add(
      new T.Mesh(
        new T.TubeGeometry(slide, 32, 0.53, 24, false),
        new T.MeshStandardMaterial({ color: 0x18533d }),
      ),
    );
    for (const t of [0.17, 0.46, 0.75, 0.99]) {
      const ring = new T.Mesh(
        new T.TorusGeometry(0.542, 0.032, 7, 24),
        new T.MeshStandardMaterial({ color: 0x296049 }),
      );
      ring.position.copy(slide.getPointAt(t));
      ring.quaternion.setFromUnitVectors(V(0, 0, 1), slide.getTangentAt(t));
      group.add(ring);
    }
    const tunnel = new T.Mesh(
      new T.CircleGeometry(0.519, 24),
      new T.MeshStandardMaterial({ color: 0x061713 }),
    );
    tunnel.position.copy(slide.getPointAt(0.96));
    group.add(tunnel);
    wall(0x254a77, 4.65, 0.845, 4.86, 1.67, 0.31, 2.06);
    wall(stone, 0, 3.05, 0, 2.5, 0.42, 4.2);
    wall(white, 0, 3.29, 0, 2.51, 0.15, 4.26);
    for (let i = 0; i < 16; i++) {
      const theta = ((i + 0.5) * Math.PI) / 16;
      wall(
        0x746c63,
        1.29 * Math.cos(theta),
        1.48 + 1.29 * Math.sin(theta),
        2.2,
        0.306,
        0.249,
        0.3,
        theta,
      );
    }
    // Vault continues to the rear opening.
    for (let i = 0; i < 16; i++) {
      const theta = ((i + 0.5) * Math.PI) / 16;
      wall(
        0x655f55,
        1.3 * Math.cos(theta),
        1.48 + 1.3 * Math.sin(theta),
        0,
        0.35,
        0.28,
        4.18,
        theta,
      );
    }
  } else {
    wall(wood, 0, 0.44, 0, 5.3, 0.24, 6.4);
    for (let k = -3; k <= 3; k++) {
      for (let s of [-1, 1]) {
        wall(wood, s * 2.38, 1.35, k, 0.19, 4.7, 0.2);
        wall(trim, s * 1.4, 3.94, k, 3.16, 0.18, 0.16, -s * 0.38);
      }
    }
    for (let s of [-1, 1]) {
      wall(trim, s * 1.45, 4.08, 0, 3.19, 0.17, 7, -s * 0.38);
      wall(white, s * 1.45, 4.24, 0, 3.25, 0.22, 7.1, -s * 0.38);
      wall(wood, s * 2.38, 1.58, 0, 0.22, 0.15, 6.54);
      for (let z = -3; z <= 3; z += 0.18)
        wall(wood, s * 2.38, 1.01, z, 0.075, 1.02, 0.08);
      wall(wood, s * 1.2, 1.31, 4.5, 0.14, 0.14, 3.6);
      for (let j = 0; j < 7; j++)
        wall(trim, s * 1.2, 0.58, 3 + j * 0.51, 0.11, 1.58, 0.11);
    }
    for (let j = 0; j < 18; j++)
      wall(wood, 0, 0.43 - j * 0.024, 3.25 + j * 0.17, 2.47, 0.11, 0.159);
  }
  const model = new T.Mesh(
    bake(group),
    new T.MeshStandardMaterial({ vertexColors: true }),
  );
  if (!castle) {
    const front = onSide(r, Math.min(r.len * 0.59, 17) - 6, -5.5);
    p.y = Math.max(p.y, front.y - 0.15);
    model.rotation.x =
      Math.atan2(
        H(p.x + dir.x * 3, p.z + dir.z * 3) -
          H(p.x - dir.x * 3, p.z - dir.z * 3),
        6,
      ) * 0.53;
    model.rotation.order = "YXZ";
  }
  model.position.copy(p);
  model.rotation.y = Math.atan2(-dir.x, -dir.z) + (castle ? -0.26 : 0.26);
  scene.add(model);
  const footprint = [
    [-3, -3],
    [-3, 3],
    [3, 3],
    [3, -3],
  ].map(([a, b]) => [p.x - dir.z * a + dir.x * b, p.z + dir.x * a + dir.z * b]);
  if (castle) {
    model.updateMatrixWorld();
    for (const side of [-1, 1])
      world.add(
        "Castle wall",
        [
          [1.22, -2.1],
          [3, -2.1],
          [3, 2.1],
          [1.22, 2.1],
        ].map(([x, z]) => V(x * side, 0, z).applyMatrix4(model.matrixWorld)),
      );
  } else
    world.add(
      "Tree Fort",
      footprint.map(([x, z]) => ({ x, z })),
    );
  roofs.push([p.x, p.z, p.y + 3.8, footprint, "custom"]);
}

// Painted Cliff Turnaround stop 102476 and the lodge portico visible at
// HBIdKSzf-Vk 00:11. Dimensions and sign lettering are reconstructed.
// G3DauznGXa4 05:16. A parked vehicle is a snapshot of that walk.
function serviceVan(g, r) {
  const d = 39,
    offset = 2.16;
  const base = onSide(r, d, offset),
    dir = r.dir(d),
    across = V(-dir.z, 0, dir.x);
  const slope = (onSide(r, d + 2, offset).y - onSide(r, d - 2, offset).y) / 4;
  const yaw = Math.atan2(-dir.x, -dir.z);
  const at = (x, y, z) =>
    base
      .clone()
      .addScaledVector(dir, -z)
      .addScaledVector(across, x)
      .add(V(0, y - slope * z, 0));
  function part(c, x, y, z, w, h, l) {
    const p = at(x, y, z);
    box(g, c, p.x, p.y, p.z, w, h, l).rotation.set(
      Math.atan(slope),
      yaw,
      0,
      "YXZ",
    );
  }
  const enamel = 0xd9dee2,
    glass = 0x182534,
    trim = 0x26272a;
  part(trim, 0, 0.43, 0, 1.92, 0.29, 4.95);
  part(enamel, 0, 0.88, 0, 1.91, 0.79, 4.77);
  part(enamel, 0, 1.57, 0.39, 1.84, 0.91, 3.97);
  part(glass, 0, 1.58, -1.61, 1.75, 0.61, 0.052);
  part(0x9ba3aa, 0, 2.045, 0.38, 1.71, 0.07, 3.81);
  part(trim, 0, 1.14, 2.391, 0.018, 1.68, 0.027);
  for (const s of [-1, 1]) {
    for (const z of [-1.52, 1.52]) {
      const p = at(0.83 * s, 0.35, z);
      post(g, p, across.clone().multiplyScalar(0.19 * s), 0.355, 0x191a1b);
      post(
        g,
        at(1.017 * s, 0.35, z),
        across.clone().multiplyScalar(0.019 * s),
        0.184,
        0x636869,
      );
    }
    part(0xa01313, s * 0.85, 0.94, 2.404, 0.148, 0.51, 0.049);
    part(glass, s * 0.436, 1.578, 2.389, 0.77, 0.59, 0.044);
    part(glass, s * 0.929, 1.59, 1.03, 0.046, 0.604, 2.42);
    part(glass, s * 0.929, 1.59, -0.918, 0.046, 0.604, 1.097);
    part(trim, s * 0.959, 0.79, 0.1, 0.032, 0.057, 4.49);
    part(trim, s * 1.05, 1.45, -1.35, 0.21, 0.23, 0.12);
    for (let i = 0; i < 4; i++)
      part(0x3172a0, s * 0.967, 1.071, 0.12 + i * 0.55, 0.026, 0.147, 0.147);
  }
  part(0xdcd9c5, 0, 0.84, 2.42, 0.41, 0.184, 0.025);
  world.add("Parked van", [at(0, 0, -1.55), at(0, 0, 1.55)], 0.98);
}
function residentialAccess(g, r) {
  const up = V(0, 1, 0);
  let last;
  for (let i = 0; i < 5; i++) {
    const d = r.turn - 29 + i * 5.25;
    const q = onSide(r, d, -r.width(d) - 0.7);
    post(g, q.clone().add(V(0, -0.35, 0)), V(0, 1.74, 0), 0.036, 0xf26c22);
    world.add("Boundary pole", [q], 0.05);
    const top = q.clone().add(V(0, 1.04, 0));
    if (last) {
      const mid = top
        .clone()
        .lerp(last, 0.5)
        .add(V(0, -0.13, 0));
      for (const p of [last, top])
        post(g, p, mid.clone().sub(p), 0.015, 0xed5415);
    }
    last = top;
  }
  for (const [d, offset, kind] of [
    [r.turn + 10, 1, "access"],
    [r.cut - 9, 1, "junction"],
    [r.cut + 18, -1, "blaze"],
    [r.cut + 34, 1, "blaze"],
  ]) {
    const foot = onSide(r, d, offset * (r.width(d) + 0.47));
    const normal = r
      .at(d - 6)
      .sub(foot)
      .setY(0)
      .normalize();
    const angle = Math.atan2(normal.x, normal.z);
    post(g, foot.clone().add(V(0, -0.56, 0)), V(0, 10, 0), 0.217, 0x544337);
    world.add("Tree", [foot], 0.24);
    const face = foot.clone().addScaledVector(normal, 0.216);
    const plate = (color, y, w, h) =>
      (box(g, color, face.x, face.y + y, face.z, w, h, 0.038).rotation.y =
        angle);
    if (kind === "blaze") {
      plate(0xff4926, 1.54, 0.238, 0.184);
      continue;
    }
    if (kind === "junction") {
      plate(0xf6af23, 1.81, 0.33, 0.37);
      plate(0x1452a4, 1.46, 0.68, 0.19);
      continue;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 512;
    const c = canvas.getContext("2d");
    c.fillStyle = "#eceae1";
    c.fillRect(0, 0, 320, 512);
    c.fillStyle = "#18529d";
    c.fillRect(4, 4, 312, 119);
    c.fillStyle = "white";
    c.font = "bold 39px Arial";
    c.textAlign = "center";
    c.fillText("RESIDENTIAL", 160, 54, 294);
    c.fillText("ACCESS", 160, 103);
    // Preserve the six-row layout without inventing destination names.
    c.fillStyle = "#838784";
    for (let i = 0; i < 6; i++) {
      c.fillRect(22, 151 + 45 * i, 107 + ((i * 43) % 95), 11);
      c.fillRect(273, 151 + 45 * i, 19, 11);
    }
    c.fillRect(13, 428, 294, 4);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const board = new T.Mesh(
      new T.PlaneGeometry(0.46, 0.736),
      new T.MeshStandardMaterial({ map }),
    );
    board.name = "Residential Access";
    board.position.copy(face).add(V(0, 1.7, 0));
    board.rotation.y = angle;
    scene.add(board);
    const stake = onSide(r, d - 2.3, r.width(d - 2.3) + 0.25);
    post(g, stake.clone().add(V(0, -0.25, 0)), V(0, 1.72, 0), 0.079, 0xf67826);
    world.add("Trail marker", [stake], 0.09);
  }
  const a = onSide(r, r.cut + 43, -2.12),
    b = onSide(r, r.cut + 47, -2.69);
  const axis = b.sub(a);
  a.y += 0.25;
  post(g, a, axis, 0.224, 0x5c4531);
  post(g, a, axis.clone().normalize().multiplyScalar(-0.019), 0.189, 0xc39869);
  post(g, a.clone().addScaledVector(up, 0.156), axis, 0.136, 0xe0edfa);
  world.add("Log", [a, a.clone().add(axis)], 0.23);
}
function paintedCliff(g) {
  const panel = (p, yaw, w, h, bg, lines) => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);
    ctx.textAlign = "center";
    for (const [text, y, size, color] of lines) {
      ctx.fillStyle = color;
      ctx.font = "bold " + size + "px Arial";
      ctx.fillText(text, 256, y, 460);
    }
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({ map: texture, side: T.DoubleSide }),
    );
    mesh.position.copy(p);
    mesh.rotation.y = yaw;
    scene.add(mesh);
  };
  const stop = V(174.2, H(174.2, -3250.9), -3250.9);
  const front = V(-0.97, 0, 0.24),
    across = V(0.24, 0, 0.97);
  const point = (x, y, z) =>
    stop
      .clone()
      .addScaledVector(across, x)
      .addScaledVector(front, z)
      .add(V(0, y, 0));
  for (const x of [-1.7, 1.7])
    for (const z of [-1.7, 0]) {
      const q = point(x, -0.35, z);
      post(g, q, V(0, 3.03, 0), 0.115, 0x815236);
      world.add("Shelter post", [q], 0.13);
    }
  const yaw = Math.atan2(front.x, front.z);
  for (const [y, w, h, d, c] of [
    [2.6, 4.2, 0.21, 2.45, 0x4c4137],
    [2.76, 4.28, 0.15, 2.54, 0xe5f1fa],
    [0.52, 3.3, 0.12, 0.56, 0x71472c],
  ]) {
    const a = point(0, y, -0.94);
    box(g, c, a.x, a.y, a.z, w, h, d).rotation.y = yaw;
  }
  const pole = point(-1.99, 0, 0.08);
  post(g, pole, V(0, 2.71, 0), 0.037, 0x737978);
  world.add("Bus stop", [pole], 0.055);
  panel(
    pole
      .clone()
      .addScaledVector(front, 0.06)
      .add(V(0, 2.25, 0)),
    yaw,
    0.51,
    0.74,
    "#f2f4eb",
    [
      ["BUS", 131, 117, "#18597b"],
      ["Painted Cliff", 230, 73, "#192e3b"],
      ["Turnaround", 306, 73, "#192e3b"],
      ["102476", 446, 73, "#18597b"],
    ],
  );
  const base = V(169, H(169, -3226.6), -3226.6),
    angle = -2.36;
  const at = (x, y, z) =>
    V(x, y, z)
      .applyAxisAngle(V(0, 1, 0), angle)
      .add(base);
  for (const x of [-3.25, 3.25])
    for (const z of [0, -4.6]) {
      const q = at(x, -1, z);
      post(g, q, V(0, 5, 0), 0.24, 0x76452c);
      world.add("Portico post", [q], 0.24);
    }
  for (const s of [-1, 1]) {
    const eave = at(s * 4, 3.42, 0.08),
      beam = at(0, 7.45, 0.08).sub(eave);
    post(g, eave, beam, 0.19, 0x73412d);
    for (const [dy, color] of [
      [0, 0x34434c],
      [0.19, 0xe2eef6],
    ]) {
      const p = at(s * 2, 5.56 + dy, -2.5);
      box(g, color, p.x, p.y, p.z, 5.94, 0.18, 6.1).rotation.set(
        0,
        angle,
        -s * 0.785,
        "YXZ",
      );
    }
  }
  post(
    g,
    at(-3.28, 4.12, 0),
    at(3.28, 4.12, 0).sub(at(-3.28, 4.12, 0)),
    0.19,
    0x73412d,
  );
  panel(at(0, 4.48, 0.27), angle, 1.98, 1.79, "#1c3039", [
    ["▲", 181, 148, "#9cbc56"],
    ["BLACKCOMB", 300, 64, "white"],
    ["SPRINGS", 373, 64, "white"],
    ["S U I T E S", 440, 39, "white"],
  ]);
}
export function landmarks(routes, star) {
  playArea(
    routes.find((r) => r.name === "Magic Castle"),
    true,
  );
  playArea(
    routes.find((r) => r.name === "Tree Fort"),
    false,
  );
  // Horstman Hut, OSM way 173161228. Heading and dimensions estimated.
  const alpine = new T.Group();
  for (let i = 0; i < 23; i++) {
    box(
      alpine,
      i % 2 ? 0x693d2c : 0x774732,
      0,
      -2.28 + i * 0.26,
      0,
      12.4,
      0.262,
      13.6,
    );
  }
  for (const s of [-1, 1]) {
    box(alpine, 0x3c3030, s * 3.45, 4.52, 0, 7.45, 0.42, 16, -s * 0.29);
    box(alpine, 0xeef5ff, s * 3.45, 4.86, 0, 7.52, 0.37, 16.14, -s * 0.29);
    box(alpine, 0x442f25, s * 5.84, 1.58, 7.56, 0.32, 4.51, 0.33);
    box(alpine, 0x4b342c, s * 3.5, 3.48, 7.47, 7.15, 0.25, 0.25);
    for (let j = -2; j <= 2; j++) {
      box(alpine, 0xb58e68, s * 6.23, 2.14, j * 2.35, 0.13, 1.73, 2.22);
      box(alpine, 0x243746, s * 6.31, 2.14, j * 2.35, 0.07, 1.55, 2.05);
    }
  }
  for (let j = 0; j < 10; j++)
    box(alpine, 0x704332, 0, 3.58 + j * 0.186, 0, 12.36 - j * 1.22, 0.2, 13.55);
  box(alpine, 0x292929, 0, 1.38, 6.87, 3.1, 2.87, 0.18);
  for (let i = 0; i < 7; i++) {
    for (let k of [-1, 1])
      box(
        alpine,
        i % 2 ? 0xe15627 : 0x245789,
        3 + i * 0.27 + k * 0.055,
        0.89,
        9,
        0.087,
        1.79,
        0.064,
        0.06 * i - 0.15,
      );
  }
  const hut = V(4185.8, H(4185.8, -762.5), -762.5);
  alpine.position.copy(hut);
  alpine.rotation.y = 1.01;
  scene.add(alpine);
  roofs.push([
    hut.x,
    hut.z,
    hut.y + 4.7,
    [
      [-6, -7],
      [6, -7],
      [6, 7],
      [-6, 7],
    ].map(([a, b]) => [
      hut.x + a * 0.532 + b * 0.847,
      hut.z + b * 0.532 - a * 0.847,
    ]),
  ]);

  rand(493);
  const g = new T.Group();
  paintedCliff(g);
  serviceVan(g, star);
  residentialAccess(
    g,
    routes.find((r) => r.home),
  );
  for (const [d, side] of [
    [94, -0.71],
    [105, 0.88],
    [117, -0.4],
    [128, 0.34],
  ]) {
    const p = onSide(star, d, side);
    const normal = V(
      H(p.x - 0.3, p.z) - H(p.x + 0.3, p.z),
      0.6,
      H(p.x, p.z - 0.3) - H(p.x, p.z + 0.3),
    ).normalize();
    for (const [radius, height, color] of [
      [0.338, 0.023, 0x403e39],
      [0.304, 0.028, 0x666359],
      [0.259, 0.032, 0x494843],
    ]) {
      const lid = new T.Mesh(
        new T.CylinderGeometry(radius, radius, 0.022, 28),
        new T.MeshStandardMaterial({ color }),
      );
      lid.position.copy(p).addScaledVector(normal, height);
      lid.quaternion.setFromUnitVectors(V(0, 1, 0), normal);
      g.add(lid);
    }
  }
  // Timber light standards at both sides of the driveway in G3DauznGXa4
  // (06:27–06:46). The Painted Cliff turnaround is beyond the second one.
  for (const [d, side] of [
    [96, -3.32],
    [115, 3.45],
  ]) {
    const q = onSide(star, d, side),
      v = star.dir(d);
    const yaw = Math.atan2(-v.x, -v.z);
    const wood = (x, y, w, h, t, color = 0x885632) => {
      const a = q.clone().addScaledVector(V(-v.z, 0, v.x), x);
      const beam = box(g, color, a.x, q.y + y, a.z, w, h, t);
      beam.rotation.y = yaw;
    };
    for (const x of [-0.29, 0.29]) wood(x, 1.4, 0.157, 2.8, 0.19);
    wood(0, 2.53, 1.22, 0.205, 0.3);
    wood(0, 1.29, 0.54, 0.1, 0.21);
    wood(0, 1.94, 0.32, 0.54, 0.27, 0x252824);
    wood(0, 1.95, 0.235, 0.33, 0.29, 0xe4dfc2);
    wood(0, 2.24, 0.43, 0.09, 0.36, 0x2c2828);
    world.add("Timber post", [q], 0.39);
  }
  // HBIdKSzf-Vk 00:18 and G3DauznGXa4 07:50. The board spans a bay
  // facing into the footpath, with the arrow pointing along the fence.
  const gate = star.entry;
  rail(g, star, gate, gate + 18.3, 1.68, 2, 1.28);
  const left = onSide(star, gate, 2.96),
    right = onSide(star, gate + 2.6, 1.68);
  const entry = left.clone().lerp(right, 0.5);
  const railAxis = right.clone().sub(left).setY(0).normalize();
  const yaw = Math.atan2(railAxis.z, -railAxis.x);
  entry.addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), 0.117);
  const label = document.createElement("canvas");
  label.width = 512;
  label.height = 168;
  const ink = label.getContext("2d");
  const wash = ink.createLinearGradient(0, 0, 512, 0);
  wash.addColorStop(0, "#44784d");
  wash.addColorStop(1, "#779b42");
  ink.fillStyle = wash;
  ink.fillRect(0, 0, 512, 168);
  ink.fillStyle = "#f8fff8";
  ink.font = "bold 68px Arial";
  ink.fillText("Mountain", 133, 72, 350);
  ink.fillText("Access", 133, 144, 280);
  ink.beginPath();
  for (const [x, y] of [
    [19, 84],
    [69, 56],
    [69, 74],
    [109, 74],
    [109, 94],
    [69, 94],
    [69, 112],
  ])
    ink.lineTo(x, y);
  ink.fill();
  const panel = new T.CanvasTexture(label);
  panel.colorSpace = T.SRGBColorSpace;
  panel.anisotropy = 4;
  const face = new T.Mesh(
    new T.PlaneGeometry(1.34, 0.44),
    new T.MeshStandardMaterial({ map: panel, roughness: 0.78 }),
  );
  face.name = "Mountain Access";
  face.rotation.y = yaw;
  face.position.copy(entry).add(V(0, 0.76, 0));
  scene.add(face);
  const back = box(
    g,
    0x456649,
    entry.x,
    entry.y + 0.76,
    entry.z,
    1.35,
    0.45,
    0.048,
  );
  back.rotation.y = yaw;
  back.position.addScaledVector(V(Math.sin(yaw), 0, Math.cos(yaw)), -0.028);
  const cap = box(
    g,
    0xe6f1fa,
    back.position.x,
    entry.y + 1.0,
    back.position.z,
    1.37,
    0.027,
    0.085,
  );
  cap.rotation.y = yaw;
  // G3DauznGXa4 08:11–08:34. Stacked rails flank the rock cut,
  // break between the trunks and turn back at the last post.
  rail(g, star, gate + 18.2, star.merge - 29, 1.64, 2);
  rail(g, star, star.merge - 22, star.merge - 6, 1.64, 2);
  const end = onSide(star, star.merge - 6.4, 1.64);
  const across = onSide(star, star.merge - 6.4, 4.3).sub(end);
  world.add("Fence", [end, end.clone().add(across)], 0.08);
  for (const y of [0.62, 1])
    post(g, end.clone().add(V(0, y, 0)), across, 0.069, 0x765338);
  for (const [d, side] of [
    [25, -1],
    [22, 1],
    [19, 1],
    [17, -1],
    [14, -1],
    [12, 1],
    [9, 1],
    [6, -1],
    [5, 1],
    [4, 1],
  ]) {
    const foot = onSide(star, star.merge - d, side * (1.96 + (d % 4) * 0.46));
    const lean = V(side * 0.31, 11 + (d % 5), 0.18);
    world.add("Tree", [foot.clone()], 0.18);
    post(g, foot, lean, 0.14 + (d % 3) * 0.032, d % 3 ? 0x584638 : 0x928577);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + d;
      const base = foot.clone().addScaledVector(lean, 0.31 + k * 0.073);
      const limb = V(Math.cos(a) * 1.65, 0.34, Math.sin(a) * 1.65);
      post(g, base, limb, 0.043, 0x574131);
      for (let j = 0; j < 5; j++) {
        const tuft = base.clone().addScaledVector(limb, 0.32 + j * 0.14);
        post(
          g,
          tuft,
          V(Math.sin(a) * 0.38 * (j % 2 ? 1 : -1), -0.46, Math.cos(a) * 0.26),
          0.18,
          0x233c30,
        );
      }
    }
  }
  for (let i = 0; i < 35; i++) {
    let p = onSide(star, star.walk + 12 + rand() * 51, -2.36 - rand() * 1.4);
    p.y += 0.22;
    boulder(g, p, 0.26 + rand() * 0.86);
  }
  // The second access video shows bare pale trunks in front of the
  // suites near the red hydrant. Keep the narrow trail unobstructed.
  for (let i = 0; i < 14; i++) {
    const p = onSide(
      star,
      gate + 3 + rand() * 33,
      (i % 2 ? 1 : -1) * (3.7 + rand() * 3),
    );
    const rise = 7 + rand() * 6;
    const axis = V(rand() - 0.5, rise, rand() - 0.5);
    world.add("Tree", [p.clone()], 0.14);
    post(g, p, axis, 0.077 + rand() * 0.082, 0xa29c8f);
    for (let j = 0; j < 6; j++) {
      const q = p.clone().addScaledVector(axis, 0.36 + rand() * 0.52);
      const v = V(rand() * 2.8 - 1.4, 1.2 + rand() * 1.3, rand() * 2.8 - 1.4);
      post(g, q, v, 0.026, 0x746d62);
      post(g, q.addScaledVector(v, 0.62), V(-v.z, 0.8, v.x), 0.013, 0x59544d);
    }
  }
  let h = onSide(star, gate + 8.4, -1.68);
  world.add("Hydrant", [h.clone()], 0.18);
  post(g, h, V(0, 1.13, 0), 0.141, 0xc9271f);
  post(g, h.clone().add(V(-0.24, 0.76, 0)), V(0.48, 0, 0), 0.078, 0xb81812);
  post(g, h, V(0, 2.17, 0), 0.017, 0xb52911);
  box(g, 0xec3716, h.x, h.y + 2.06, h.z, 0.19, 0.164, 0.09);
  // A snow fence high on the Peak to Creek ridge, and broken rock around
  // The Saddle. The footage establishes form and side, not surveyed locations.
  const peak = routes.find((r) => r.name === "Peak to Creek Upper");
  rail(g, peak, 75, 140, -peak.width(90) - 1.5, 3);
  const saddle = routes.find((r) => r.name === "The Saddle");
  for (let i = 0; i < 88; i++) {
    let d = 28 + rand() * 255,
      w = saddle.width(d) + 8 + rand() * 24;
    let p = onSide(saddle, d, -w);
    boulder(g, p, 1.25 + rand() * 4.4);
  }
  // Merge by colour once to avoid hundreds of draw calls per frame.
  let geos = [],
    outcrops = [];
  g.updateMatrixWorld();
  for (let child of g.children) {
    let geo = child.geometry.clone().applyMatrix4(child.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    if (child.material === rockFinish) {
      outcrops.push(geo);
      continue;
    }
    const color = new Float32Array(geo.attributes.position.count * 3);
    for (let j = 0; j < color.length; j += 3)
      child.material.color.toArray(color, j);
    geo.setAttribute("color", new T.BufferAttribute(color, 3));
    geos.push(geo);
  }
  if (outcrops.length)
    scene.add(new T.Mesh(mergeGeometries(outcrops), rockFinish));
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.97,
  });
  finish.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 worldPoint;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n worldPoint=position;",
      );
    s.fragmentShader =
      "varying vec3 worldPoint;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `
    #include <color_fragment>
    vec3 p=worldPoint;
    float fibre=sin(492.*p.y+sin(p.z*1.63)*2.+sin(p.x*5.))+sin(121.*p.y+sin(p.x*2.+p.z)*1.8);
    float weather=sin(p.z*9.+p.x*11.)*sin(p.y*34.);
    float fade=1.-smoothstep(4.,19.,length(p-cameraPosition));
    if(diffuseColor.r>diffuseColor.b*1.15)diffuseColor.rgb*=1.+fade*(.087*fibre+.135*weather);
    else diffuseColor.rgb*=1.+fade*(.016*weather+.011*fibre);
    `,
      );
  };
  scene.add(new T.Mesh(mergeGeometries(geos), finish));
}
import {
  mergeGeometries,
  mergeVertices,
} from "three/addons/utils/BufferGeometryUtils.js";
