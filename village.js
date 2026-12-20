import * as T from "three";
import { scene, canvas, H } from "./mountain";
export const homes = await (await fetch("/homes.json")).json();
const buildings = await (await fetch("/buildings.json")).json();
const wall = canvas(256);
wall.fillStyle = "#a49a8b";
wall.fillRect(0, 0, 256, 256);
for (let i = 0; i < 256; i += 8) {
  wall.fillStyle = "#16181933";
  wall.fillRect(i, 0, 1, 256);
}
wall.fillStyle = "#60483c";
wall.fillRect(18, 36, 220, 175);
wall.fillStyle = "#334957";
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
let positions = [],
  uv = [],
  tops = [];
for (let [level, type, p] of buildings) {
  if (p.length < 3) continue;
  let x = 0,
    z = 0;
  for (let q of p) {
    x += q[0] / p.length;
    z += q[1] / p.length;
  }
  if (homes.some((b) => Math.hypot(b[6] - x, b[7] - z) < 1)) continue;
  let alt = H(x, z),
    stories = Math.min(
      10,
      Number(level) || (/hotel|apartment/.test(type) ? 5 : alt > 1200 ? 1 : 2),
    ),
    y = alt + 3.3 * stories;
  for (let i = 0; i < p.length; i++) {
    let [a, b] = p[i],
      [c, d] = p[(i + 1) % p.length],
      n = Math.max(1, Math.round(Math.hypot(a - c, b - d) / 3.8));
    positions.push(
      a,
      alt - 6,
      b,
      c,
      alt - 6,
      d,
      c,
      y,
      d,
      a,
      alt - 6,
      b,
      c,
      y,
      d,
      a,
      y,
      b,
    );
    uv.push(0, -2, n, -2, n, stories, 0, -2, n, stories, 0, stories);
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
  scene.add(
    new T.Mesh(g, new T.MeshLambertMaterial({ ...mat, side: T.DoubleSide })),
  );
}
mesh(positions, { map: tex }, uv);
mesh(tops, { color: 0xe0edff });
