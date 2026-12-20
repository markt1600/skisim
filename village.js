import { world } from "./collisions.js";
import * as T from "three";
import { scene, canvas, H, roofs } from "./mountain";
export const homes = await (await fetch("/homes.json")).json();
const buildings = await (await fetch("/buildings.json")).json();
// Sparse two-metre occupancy map. The DSM includes both roofs and trees.
const occupied = new Set();
for (const [, , p] of buildings) {
  const x = Math.floor(Math.min(...p.map((q) => q[0])) / 2) - 2;
  const z = Math.floor(Math.min(...p.map((q) => q[1])) / 2) - 2;
  const w = Math.ceil(Math.max(...p.map((q) => q[0])) / 2) - x + 3;
  const h = Math.ceil(Math.max(...p.map((q) => q[1])) / 2) - z + 3;
  const c = canvas(w, h);
  c.beginPath();
  for (const [a, b] of p) c.lineTo(a / 2 - x, b / 2 - z);
  c.closePath();
  c.fill();
  c.lineWidth = 2.15;
  c.stroke();
  const pixels = c.getImageData(0, 0, w, h).data;
  for (let i = 0; i < w * h; i++)
    if (pixels[i * 4 + 3] > 48)
      occupied.add(x + (i % w) + 16384 * (z + Math.floor(i / w)));
}
export const insideBuilding = (x, z) =>
  occupied.has(Math.floor(x / 2) + 16384 * Math.floor(z / 2));
const measured = await (await fetch("/roof-meshes.json")).json();
const fascia = [],
  claddingUV = [],
  cornice = [];
function fittedRoof(data, x, y, z) {
  const [, vertices, faces, edges] = data;
  const point = (i) => [
    x + vertices[3 * i] / 10,
    y + vertices[3 * i + 1] / 10 + 0.25,
    z + vertices[3 * i + 2] / 10,
  ];
  for (const i of faces) tops.push(...point(i));
  for (let k = 0; k < edges.length; k += 2) {
    const a = point(edges[k]),
      b = point(edges[k + 1]);
    const c = [a[0], a[1] - 0.22, a[2]],
      d = [b[0], b[1] - 0.22, b[2]];
    const low = [a[0], y - 0.04, a[2]],
      high = [b[0], y - 0.04, b[2]];
    fascia.push(...low, ...high, ...d, ...low, ...d, ...c);
    const u = Math.hypot(a[0] - b[0], a[2] - b[2]) / 2.5;
    claddingUV.push(
      0,
      0,
      u,
      0,
      u,
      (d[1] - y) / 3,
      0,
      0,
      u,
      (d[1] - y) / 3,
      0,
      (c[1] - y) / 3,
    );
    cornice.push(...c, ...d, ...b, ...c, ...b, ...a);
  }
}
// Projecting balconies, stone piers and snow caps are estimated from exteriors.
// Encode the dimensions in local facade coordinates, then batch by building.
const lodgings = {
  "Woodrun Lodge": [0, 0x55545a, 0x7193a3, 1.31, 1],
  "The Aspens": [1, 0x58382b, 0x443731, 1.54, 2],
  "Coast Blackcomb Suites": [3, 0x6a5143, 0x523d36, 1.05, 2],
  "First Tracks Lodge": [2, 0x633e28, 0x443432, 1.64, 2],
  "The Legends": [1, 0x82492c, 0x46332d, 1.43, 1],
  "Greystone Lodge": [3, 0x66564b, 0x423d37, 1.18, 2],
  "Glacier Lodge": [0, 0x503a32, 0x383435, 1.22, 2],
};
const unit = new T.BoxGeometry(),
  timberMaterial = new T.MeshStandardMaterial({ roughness: 0.81 });
function lodgeDetails(p, alt, y, stories, config) {
  const [, wood, rail, depth, stride] = config;
  const sign =
    Math.sign(T.ShapeUtils.area(p.map((q) => new T.Vector2(...q)))) || 1;
  const pieces = [],
    dummy = new T.Object3D();
  for (let i = 0; i < p.length; i++) {
    const [x, z] = p[i],
      [u, v] = p[(i + 1) % p.length],
      len = Math.hypot(u - x, v - z);
    if (len < 3.35) continue;
    const dx = (u - x) / len,
      dz = (v - z) / len;
    const part = (a, b, c, w, h, l, color) => {
      dummy.position.set(
        x + dx * a + sign * dz * c,
        b,
        z + dz * a - sign * dx * c,
      );
      dummy.rotation.y = -Math.atan2(dz, dx);
      dummy.scale.set(w, h, l);
      dummy.updateMatrix();
      pieces.push([dummy.matrix.clone(), color]);
    };
    const n = Math.max(1, Math.round(len / 3.8)),
      bay = len / n;
    part(len / 2, y - 0.1, 0.28, len, 0.24, 0.65, wood);
    part(len / 2, y + 0.065, 0.31, len + 0.08, 0.11, 0.72, 0xe0eaf6);
    for (let j = 0; j < n; j += stride) {
      const count = Math.min(stride, n - j),
        a = bay * (j + count * 0.5),
        w = bay * count - 0.38;
      if (i % 3 === 0)
        part(
          j * bay + 0.12,
          alt + (y - alt) * 0.45,
          0.22,
          0.5,
          (y - alt) * 1.1,
          0.52,
          0x857d71,
        );
      for (let floor = 1; floor < stories; floor++) {
        const b = alt + 0.6 + (floor * (y - alt - 0.6)) / stories;
        part(a, b, 0.5 * depth, w, 0.19, depth, wood);
        part(
          a,
          b + 0.119,
          0.5 * depth,
          w + 0.04,
          0.055,
          depth + 0.04,
          0xd5dfed,
        );
        part(a, b + 1.03, depth - 0.05, w, 0.085, 0.095, rail);
        part(a, b + 1.09, depth - 0.05, w, 0.039, 0.11, 0xf2f7ff);
        for (const side of [-1, 1]) {
          part(
            a + side * (w / 2 - 0.05),
            b + 1.03,
            depth / 2,
            0.09,
            0.09,
            depth,
            rail,
          );
          part(
            a + side * (w / 2 - 0.05),
            b + 0.56,
            depth - 0.05,
            0.105,
            1.03,
            0.105,
            wood,
          );
        }
        if (config[2] === 0x7193a3)
          part(a, b + 0.6, depth - 0.06, w - 0.15, 0.78, 0.04, rail);
        else
          for (let k = 1; k < Math.ceil(w / 0.33); k++)
            part(
              a - w / 2 + (k * w) / Math.ceil(w / 0.33),
              b + 0.57,
              depth - 0.05,
              0.034,
              0.88,
              0.035,
              rail,
            );
      }
    }
  }
  if (!pieces.length) return;
  const detail = new T.InstancedMesh(unit, timberMaterial, pieces.length);
  pieces.forEach(([matrix, color], i) => {
    detail.setMatrixAt(i, matrix);
    detail.setColorAt(i, new T.Color(color));
  });
  detail.computeBoundingSphere();
  const lod = new T.LOD();
  lod.position.copy(detail.boundingSphere.center);
  detail.position.copy(lod.position).multiplyScalar(-1);
  lod.addLevel(detail, 0);
  lod.addLevel(new T.Group(), 275);
  scene.add(lod);
}

const facades = [];
for (let style = 0; style < 4; style++) {
  const wall = canvas(256);
  wall.fillStyle = ["#a49a8b", "#786557", "#705445", "#94938b"][style];
  wall.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 8) {
    wall.fillStyle = "#16181933";
    wall.fillRect(i, 0, 1, 256);
  }
  wall.fillStyle = "#60483c";
  wall.fillRect(18, 36, 220, 175);
  const reflections = wall.createLinearGradient(0, 42, 0, 202);
  reflections.addColorStop(0, "#7293a7");
  reflections.addColorStop(0.52, "#405868");
  reflections.addColorStop(0.56, "#364852");
  reflections.addColorStop(1, "#1b2a35");
  wall.fillStyle = reflections;
  wall.fillRect(26, 42, 204, 160);
  wall.fillStyle = "#bfcbd0";
  wall.fillRect(122, 38, 9, 170);
  wall.fillRect(20, 96, 210, 7);
  wall.fillStyle = "#443b35";
  wall.fillRect(0, 231, 256, 25);
  wall.fillStyle = "white";
  wall.fillRect(0, 224, 256, 7);
  const tex = new T.CanvasTexture(wall.canvas);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.colorSpace = T.SRGBColorSpace;
  facades.push({ tex, positions: [], uv: [] });
}
const stone = canvas(512);
stone.fillStyle = "#585858";
stone.fillRect(0, 0, 512, 512);
let seed = 59;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
for (let j = 0; j < 16; j++) {
  let i = -rand() * 74;
  while (i < 512) {
    const w = 42 + rand() * 60,
      c = 105 + rand() * 49;
    stone.fillStyle = "rgb(" + c + "," + (c - 3) + "," + (c - 9) + ")";
    stone.beginPath();
    stone.roundRect(i, j * 32, w - 2, 30, 4 + rand() * 5);
    stone.fill();
    i += w;
  }
}
const masonry = new T.CanvasTexture(stone.canvas);
masonry.wrapS = masonry.wrapT = T.RepeatWrapping;
masonry.colorSpace = T.SRGBColorSpace;
let tops = [],
  baseWall = [],
  baseUV = [];

for (let [id, [level, type, p, name = ""]] of buildings.entries()) {
  if (p.length < 3) continue;
  let x = 0,
    z = 0;
  for (let q of p) {
    x += q[0] / p.length;
    z += q[1] / p.length;
  }
  if (name.includes("Peak to Peak Gondola Station")) {
    roofs.push([x, z, H(x, z) + 14, p]);
    continue;
  }
  const lodge = name === "Roundhouse Lodge" || name === "Rendezvous";
  const { positions, uv } =
    facades[
      lodgings[name]
        ? lodgings[name][0]
        : name === "Coast Blackcomb Suites"
          ? 3
          : lodge
            ? 2
            : Math.abs(Math.round(x + z)) % 4
    ];
  if (homes.some((b) => Math.hypot(b[6] - x, b[7] - z) < 1)) continue;
  let alt = H(x, z),
    stories = Math.min(
      10,
      lodge
        ? 2
        : /First Tracks Lodge|The Legends|The Aspens|Woodrun Lodge|Coast Blackcomb Suites/.test(
              name,
            )
          ? 5
          : Number(level) ||
            (/hotel|apartment/.test(type) ? 5 : alt > 1200 ? 1 : 2),
    ),
    y = alt + 3.3 * stories;
  const data = measured[id];
  if (data) {
    y = alt + data[0];
    stories = Math.max(1, Math.round((data[0] - 0.6) / 3.18));
    fittedRoof(data, x, y, z);
  }
  if (lodgings[name]) lodgeDetails(p, alt, y, stories, lodgings[name]);
  roofs.push([x, z, y, p]);
  for (let i = 0; i < p.length; i++) {
    let [a, b] = p[i],
      [c, d] = p[(i + 1) % p.length],
      n = Math.max(1, Math.round(Math.hypot(a - c, b - d) / 3.8));
    positions.push(
      a,
      alt + 0.6,
      b,
      c,
      alt + 0.6,
      d,
      c,
      y,
      d,
      a,
      alt + 0.6,
      b,
      c,
      y,
      d,
      a,
      y,
      b,
    );
    uv.push(0, 0, n, 0, n, stories, 0, 0, n, stories, 0, stories);
    baseWall.push(
      a,
      alt - 8,
      b,
      c,
      alt - 8,
      d,
      c,
      alt + 0.6,
      d,
      a,
      alt - 8,
      b,
      c,
      alt + 0.6,
      d,
      a,
      alt + 0.6,
      b,
    );
    baseUV.push(0, 0, n, 0, n, 2, 0, 0, n, 2, 0, 2);
  }
  if (!data)
    for (let tri of T.ShapeUtils.triangulateShape(
      p.map((v) => new T.Vector2(...v)),
      [],
    ))
      for (let i of tri) tops.push(p[i][0], y, p[i][1]);
}
function mesh(data, mat, coords) {
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(data, 3));
  if (coords) g.setAttribute("uv", new T.Float32BufferAttribute(coords, 2));
  g.computeVertexNormals();
  const material = new T.MeshLambertMaterial({ ...mat, side: T.DoubleSide });
  if (coords && mat.map !== masonry && data !== fascia)
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
    #include <map_fragment>
    vec2 pane=fract(vMapUv);
    diffuseColor.rgb*=.68+.32*smoothstep(0.,.29,1.-pane.y);
    if(pane.x>.106&&pane.x<.89&&pane.y>.21&&pane.y<.83&&diffuseColor.b>diffuseColor.r){
     vec3 eye=normalize(vViewPosition);
     vec3 reflected=inverseTransformDirection(reflect(-eye,normalize(vNormal)),viewMatrix);
     float hills=.12+.052*sin(18.*reflected.x)+.027*sin(43.*reflected.z);
     vec3 sky=mix(vec3(.022,.049,.068),vec3(.37,.52,.68),smoothstep(hills-.018,hills+.024,reflected.y));
     vec2 room=floor(vMapUv);
     float shade=fract(sin(dot(room,vec2(17.1,53.21)))*4812.);
     float blind=smoothstep(.34,.37,abs(pane.x-.5+eye.x*.08));
     vec3 inside=mix(vec3(.022,.038,.056),vec3(.52,.31,.14),step(.83,shade));
     diffuseColor.rgb=mix(inside,vec3(.21,.18,.14),blind);
     diffuseColor.rgb=mix(diffuseColor.rgb,sky,.42+.35*pow(1.-abs(dot(eye,normalize(vNormal))),3.));
    }`,
      );
    };
  scene.add(new T.Mesh(g, material));
}
for (let { positions, uv, tex } of facades) mesh(positions, { map: tex }, uv);
mesh(tops, { color: 0xe0edff });
const siding = canvas(256);
for (let i = 0; i < 16; i++) {
  const tone = Math.round(96 + rand() * 30);
  siding.fillStyle =
    "rgb(" + tone + "," + (tone - 24) + "," + (tone - 41) + ")";
  siding.fillRect(i * 16, 0, 16, 256);
  siding.fillStyle = "#372d26";
  siding.fillRect(i * 16, 0, 2, 256);
  for (let k = 0; k < 17; k++) {
    siding.fillStyle = k % 2 ? "#ffcf9217" : "#261f1a21";
    siding.fillRect(
      i * 16 + 2 + rand() * 13,
      rand() * 256,
      1,
      12 + rand() * 97,
    );
  }
}
const cedar = new T.CanvasTexture(siding.canvas);
cedar.wrapS = cedar.wrapT = T.RepeatWrapping;
cedar.colorSpace = T.SRGBColorSpace;
mesh(fascia, { map: cedar }, claddingUV);
mesh(cornice, { color: 0xdbe6f2 });
mesh(baseWall, { map: masonry }, baseUV);
// Entrance bays aligned with the long mapped frontage. Their roof
// heights and the setback of the timber posts are visual estimates.
function entrance(x, z, yaw, roundhouse) {
  const g = new T.Group();
  const beam = (color, a, y, b, w, h, d, r = 0) => {
    const obj = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color }),
    );
    obj.rotation.z = r;
    obj.position.set(a, y, b);
    g.add(obj);
  };
  const timber = roundhouse ? 0x764325 : 0x903d2a;
  for (const s of [-1, 1]) {
    beam(timber, 5.9 * s, 4, 4.45, 0.54, 12, 0.54);
    beam(timber, 3 * s, 10.79, 1.15, 7.21, 0.48, 8.25, -s * 0.283);
    beam(0xedf4fb, 3 * s, 11.22, 1.15, 7.45, 0.46, 8.6, -s * 0.283);
    beam(timber, s * 4.82, 8.84, 4.45, 0.33, 3.01, 0.42, -s * 0.79);
    if (roundhouse) {
      beam(0x777367, 5.9 * s, 1.24, 4.45, 1.55, 6.7, 1.51);
      for (let i = 0; i < 12; i++)
        beam(
          i % 2 ? 0x8a867d : 0x948e81,
          5.9 * s,
          i * 0.4,
          4.45,
          1.61,
          0.367,
          1.55,
        );
    }
  }
  beam(timber, 0, 9.75, 4.46, 12, 0.48, 0.52);
  beam(0x2f393e, 0, 1.8, 0.39, 9, 4, 0.64);
  for (let j = -3; j <= 3; j++) {
    beam(0x486372, j * 1.14, 1.84, 0.74, 1.04, 3.44, 0.06);
    beam(0xc0b5a3, j * 1.14, 1.86, 0.79, 1.04, 0.057, 0.07);
  }
  if (roundhouse) {
    beam(0x926038, 0, 4.42, 2.7, 13, 0.66, 4.9);
    for (let j = -20; j <= 20; j++)
      beam(timber, j * 0.3, 5.25, 5, 0.09, 1.36, 0.09);
    beam(0x563522, 0, 5.93, 5, 12.36, 0.14, 0.16);
    const clock = new T.Mesh(
      new T.CylinderGeometry(0.88, 0.88, 0.23, 32),
      new T.MeshStandardMaterial({ color: 0xf6e6c9 }),
    );
    clock.rotation.x = Math.PI / 2;
    clock.position.set(0, 9.74, 4.9);
    g.add(clock);
    beam(0x3d3123, 0, 9.97, 5.04, 0.084, 0.55, 0.06);
    beam(0x3d3123, 0.21, 9.73, 5.04, 0.45, 0.08, 0.06);
  }
  const plaque = canvas(1024, 128);
  plaque.fillStyle = "#252e32";
  plaque.fillRect(0, 0, 1024, 128);
  plaque.strokeStyle = "#bca27e";
  plaque.lineWidth = 5;
  plaque.strokeRect(6, 6, 1012, 116);
  plaque.font = "bold 76px Arial";
  plaque.fillStyle = "#fff7dc";
  plaque.textAlign = "center";
  plaque.fillText(roundhouse ? "ROUNDHOUSE LODGE" : "RENDEZVOUS", 512, 91, 947);
  const label = new T.CanvasTexture(plaque.canvas);
  label.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(
    new T.PlaneGeometry(7.6, 0.95),
    new T.MeshStandardMaterial({ map: label }),
  );
  sign.position.set(0, 7.45, 4.77);
  g.add(sign);
  g.position.set(x, H(x, z), z);
  g.rotation.y = yaw;
  g.updateMatrixWorld();
  const point = (x, z) => new T.Vector3(x, 0, z).applyMatrix4(g.matrixWorld);
  world.add("Lodge entrance", [point(-4.5, 0.39), point(4.5, 0.39)], 0.35);
  for (const side of [-1, 1])
    world.add(
      "Lodge column",
      [point(5.9 * side, 4.45)],
      roundhouse ? 0.79 : 0.29,
    );
  scene.add(g);
}
entrance(-261, 1733.1, 0.078, true);
entrance(2979.8, -1244.7, -0.31, false);
