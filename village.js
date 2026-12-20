import * as T from "three";
import { scene, canvas, H, roofs } from "./mountain";
export const homes = await (await fetch("/homes.json")).json();
const buildings = await (await fetch("/buildings.json")).json();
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

for (let [level, type, p, name = ""] of buildings) {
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
      name === "Coast Blackcomb Suites"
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
  if (coords && mat.map !== masonry)
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
    #include <map_fragment>
    vec2 pane=fract(vMapUv);
    if(pane.x>.106&&pane.x<.89&&pane.y>.21&&pane.y<.83&&diffuseColor.b>diffuseColor.r){
     vec3 eye=normalize(vViewPosition);
     vec3 reflected=inverseTransformDirection(reflect(-eye,normalize(vNormal)),viewMatrix);
     float hills=.12+.052*sin(18.*reflected.x)+.027*sin(43.*reflected.z);
     vec3 sky=mix(vec3(.022,.049,.068),vec3(.37,.52,.68),smoothstep(hills-.018,hills+.024,reflected.y));
     diffuseColor.rgb=mix(diffuseColor.rgb,sky,.42+.35*pow(1.-abs(dot(eye,normalize(vNormal))),3.));
    }`,
      );
    };
  scene.add(new T.Mesh(g, material));
}
for (let { positions, uv, tex } of facades) mesh(positions, { map: tex }, uv);
mesh(tops, { color: 0xe0edff });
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
  g.position.set(x, H(x, z), z);
  g.rotation.y = yaw;
  scene.add(g);
}
entrance(-261, 1733.1, 0.078, true);
entrance(2979.8, -1244.7, -0.31, false);
