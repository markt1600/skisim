import { course, trunks, world } from "./collisions.js";
import { features, disposeFeature } from "./features";
import { nearFir, resetFirs, deciduous } from "./fir";
import { homes as plots, insideBuilding } from "./village";
import * as T from "three";
import {
  mobile,
  onRoad,
  canopyAt,
  roofs,
  scene,
  H,
  V,
  canvas,
  clamp,
  gap,
  density,
  shadows,
} from "./mountain";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
export function box(parent, color, x, y, z, w, h, d, angle = 0) {
  let m = new T.Mesh(
    new T.BoxGeometry(w, h, d),
    new T.MeshStandardMaterial({ color }),
  );
  m.position.set(x, y, z);
  m.rotation.z = angle;
  parent.add(m);
  return m;
}
export function bake(g) {
  let geometries = [];
  g.updateMatrixWorld();
  g.traverse((m) => {
    if (!m.isMesh) return;
    let a = m.geometry.clone().applyMatrix4(m.matrixWorld),
      n = a.attributes.position.count;
    let c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) m.material.color.toArray(c, i * 3);
    a.setAttribute("color", new T.BufferAttribute(c, 3));
    geometries.push(a);
  });
  return mergeGeometries(geometries);
}
export function batch(g, n) {
  let m = new T.InstancedMesh(
    bake(g),
    new T.MeshStandardMaterial({ vertexColors: true }),
    n,
  );
  m.frustumCulled = false;
  m.count = 0;
  scene.add(m);
  return m;
}
export const dummy = new T.Object3D();
export function place(m, x, y, z, a = 0, s = 1) {
  dummy.position.set(x, y, z);
  dummy.rotation.set(0, a, 0);
  dummy.scale.setScalar(s);
  dummy.updateMatrix();
  m.setMatrixAt(m.count++, dummy.matrix);
  m.instanceMatrix.needsUpdate = true;
}
// Alpha-cut conifers for the middle distance, with separate three-
// dimensional trunks and branch geometry close to the camera.
const atlas = await new T.TextureLoader().loadAsync("/conifers.png");
atlas.colorSpace = T.SRGBColorSpace;
atlas.anisotropy = 4;
let forests = Array.from({ length: 6 }, (_, i) => {
  let g = new T.PlaneGeometry(
    [0.339, 0.31, 0.37, 0.25, 0.395, 0.33][i],
    1,
  ).translate(0, 0.5, 0);
  const [left, right] = [
    [0, 0.316],
    [0.318, 0.663],
    [0.664, 1],
  ][i % 3];
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++)
    uv.setX(k, left + (right - left) * uv.getX(k));
  let m = new T.InstancedMesh(
    mergeGeometries([g, g.clone().rotateY(Math.PI / 2)]),
    new T.MeshBasicMaterial({
      map: atlas,
      color: [0xc5daf1, 0xb7cce0, 0xd9e6ee, 0x9fb9b6, 0xf5f9ff, 0xb3c8c9][i],
      alphaTest: 0.31,
      side: T.DoubleSide,
    }),
    14000,
  );
  m.frustumCulled = false;
  scene.add(m);
  return m;
});
export const corridors = [];
// Only adjust inferred vegetation close to the route. Keep mapped gaps,
// measured canopy heights, lift corridors and skiable widths intact.
const canopyEvidence = await (await fetch("/canopy-evidence.json")).json();
let tx = 99999,
  tz = 99999,
  trees = [];
const hash = (i, j) => {
  let a = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return a - Math.floor(a);
};
export function refresh() {
  tx = 99999;
}
export function forest(x, z, r) {
  if (Math.hypot(x - tx, z - tz) < (mobile ? 20 : 30)) return;
  tx = x;
  tz = z;
  trees = [];
  trunks.clear();
  // Expressway has distinct lines on both mountains. The source pair is Blackcomb's.
  const cover =
    r.name === "Expressway" && r.m === "Whistler"
      ? undefined
      : canopyEvidence[r.name]?.[0];
  resetFirs();
  for (const [a, b, height, style] of gardens)
    nearFir(a, H(a, b), b, height, b, style, Math.hypot(x - a, z - b), place);
  forests.forEach((m) => (m.count = 0));
  for (let i = Math.floor(x / 5) - 82; i <= Math.floor(x / 5) + 82; i++)
    for (let j = Math.floor(z / 5) - 82; j <= Math.floor(z / 5) + 82; j++) {
      let a = i * 5 + hash(i, j) * 5,
        b = j * 5 + hash(j, i) * 5,
        dist = Math.hypot(a - x, b - z);
      if (dist > (mobile ? 255 : 405)) continue;
      let h = H(a, b),
        rnd = hash(i + 7, j),
        d = gap(a, b);
      const edge =
        (r.style?.trees ||
          r.shape === "trees" ||
          r.shape === "glade" ||
          r.shape === "narrow" ||
          r.shape === "bench") &&
        dist < 150 &&
        d < 25
          ? r.surface(a, b)
          : null;
      const atEdge =
        edge &&
        edge[2] > 0 &&
        Math.abs(edge[0]) < 18 &&
        Math.abs(edge[1] - clamp(edge[1], 0, r.len)) < 2;
      const glade =
        atEdge &&
        (r.style?.trees || r.shape === "trees" || r.shape === "glade");
      const woodedBank =
        atEdge &&
        !glade &&
        Math.abs(edge[0]) > edge[2] + 1.5 &&
        density(a, b) > 0.38;
      let probability = glade ? (r.style.sparse ? 0.49 : 0.83) : density(a, b);
      if (cover !== undefined && probability > 0 && h < 1980 && d < 42) {
        const lateral = edge || r.surface(a, b);
        const weight = clamp((34 - Math.abs(lateral[0])) / 13);
        if (weight && canopyAt(a, b) <= 6) {
          const bias =
            cover > 0.53
              ? (cover - 0.4) * 0.52
              : -0.26 * clamp((h - 1580) / 200);
          probability *= 1 + weight * bias;
        }
      }
      if (
        h > 1980 ||
        rnd > Math.min(1, probability) * clamp((1980 - h) / 210) ||
        (!glade && !woodedBank && d < 6 + hash(j + 42, i) * 5) ||
        insideBuilding(a, b)
      )
        continue;
      if (
        corridors.some((l) => {
          let dx = a - l.a.x,
            dz = b - l.a.z;
          if (Math.abs(dx * l.v.z - dz * l.v.x) > 8) return false;
          let u = dx * l.v.x + dz * l.v.z;
          return (
            u > -9 && u < l.len + 9 && (!l.peak || u < 700 || u > l.len - 450)
          );
        })
      )
        continue;
      if (
        a > 145 &&
        a < 164 &&
        b > -3249 &&
        b < -3222 &&
        accessRoute &&
        Math.abs(accessRoute.surface(a, b)[0]) < 8.5
      )
        continue;
      if (a > 118 && a < 181 && b > -3275 && b < -3220) {
        if (
          onRoad(a, b) ||
          onRoad(a + 2, b) ||
          onRoad(a - 2, b) ||
          onRoad(a, b + 2) ||
          onRoad(a, b - 2)
        )
          continue;
        if (a < 145 && b > -3241 && b < -3224 && a > 124) continue;
      }
      if (
        (Math.abs(a - 180) < 180 &&
          Math.abs(b + 3270) < 160 &&
          (onRoad(a, b) ||
            plots.some(
              ([x, z, y, n, w, l]) =>
                Math.abs((a - x) * Math.cos(y) - (b - z) * Math.sin(y)) <
                  l / 2 + 2 &&
                Math.abs((a - x) * Math.sin(y) + (b - z) * Math.cos(y)) < 7,
            ))) ||
        (r.home ? r.clear(a, b, 4.2) : r.clear?.(a, b)) ||
        ((a - 150) ** 2 + (b + 3250) ** 2 < 31000 && accessRoute?.clear(a, b))
      )
        continue;
      let size = (9 + hash(j, i - 19) * 19) * clamp((2080 - h) / 325, 0.24, 1);
      if (glade) size *= 0.57 + 0.32 * hash(i - 8, j);
      const height = canopyAt(a, b);
      if (height > 6) size = clamp(height, 7, 33);
      const stand = hash(Math.floor(i / 7), Math.floor(j / 7));
      const variation = hash(i, j + 3);
      const variant =
        h > 1680 && variation < 0.41
          ? 4
          : stand < 0.26 && variation < 0.54
            ? 3
            : Math.floor(variation * 6);
      const yaw = hash(i - 3, j) * 3;
      const bare = h < 1420 && d > 8 && hash(i + 47, j) < 0.036 + 0.103 * stand;
      if (bare) size = Math.min(size, 6 + 9 * variation);
      const drawn = bare
        ? deciduous(a, h, b, size, yaw, variant, dist, place)
        : nearFir(a, h, b, size, yaw, variant, dist, place);
      if (!drawn) place(forests[variant], a, h - 1.6, b, yaw, size);
      if (dist < 200) {
        trees.push([a, b, size]);
        trunks.add("Tree", [{ x: a, z: b }], clamp(size * 0.017, 0.16, 0.49));
      }
    }
  shadows(x, z, trees);
}
export function sign(name, color, rating) {
  let c = canvas(1024, 192);
  c.fillStyle = "white";
  c.fillRect(0, 0, 1024, 192);
  c.fillStyle = color;
  c.fillRect(7, 7, 1010, 178);
  c.fillStyle = "white";
  c.font = "bold 85px Arial";
  c.fillRect(23, 24, 144, 144);
  c.fillStyle = color;
  c.font = "bold 108px Arial";
  c.textAlign = "center";
  c.fillText(["", "●", "■", "◆", "◆◆", "▲"][rating], 95, 131, 130);
  c.textAlign = "left";
  c.fillStyle = "white";
  c.font = "bold 80px Arial";
  c.fillText(name, 187, 126, 683);
  c.fillText("↑", 910, 120);
  let tex = new T.CanvasTexture(c.canvas);
  tex.colorSpace = T.SRGBColorSpace;
  let g = new T.Group(),
    plate = new T.Mesh(
      new T.PlaneGeometry(3.6, 0.675),
      new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
    );
  plate.position.y = 2.2;
  g.add(plate);
  for (let x of [-1.38, 1.38]) box(g, 0x604332, x, 0.8, -0.08, 0.13, 3.4, 0.13);
  box(g, 0xeef7ff, 0, 2.57, 0, 3.7, 0.08, 0.21);
  return g;
}
// Vertical board and batten, square clerestories and braced cedar
// porticos from the Mountain Star exterior photographs.
function townhouse(variant) {
  const g = new T.Group(),
    part = (...args) => box(g, ...args);
  const siding = [0x87856c, 0x777a67, 0x93917a][variant],
    cedar = 0x916034,
    trim = 0x704223,
    snow = 0xe4eff9;
  part(siding, 0, 1.45, 0, 7.61, 8.2, 9);
  for (let i = 0; i < 28; i++) {
    const width = 7.61 - i * 0.271;
    part(siding, 0, 5.5 + i * 0.099, 0, width, 0.11, 9);
  }
  for (let s of [-1, 1]) {
    for (let i = 0; i < 44; i++) {
      let x = (i - 21.5) * 0.173,
        h = 8.03 - Math.abs(x) * 0.78;
      part(
        i % 4 === 0 ? 0x716e56 : 0x797866,
        x,
        (h - 2.2) / 2,
        s * 4.52,
        0.034,
        h + 2.2,
        0.045,
      );
    }
    for (let i = 0; i < 48; i++)
      part(0x73725e, s * 3.819, 1.84, (i - 23.5) * 0.187, 0.045, 7.45, 0.037);
    part(trim, s * 3.76, 2.47, 4.56, 0.15, 6.3, 0.15);
    part(0x555246, s * 3.83, -0.43, 0, 0.11, 1.56, 9);
  }
  function gable(x, y, z, w, depth) {
    const rise = w * 0.76,
      angle = Math.atan(0.76),
      span = Math.hypot(w, rise);
    for (const side of [-1, 1]) {
      const a = -side * angle,
        mid = x + side * w * 0.5;
      part(0x433428, mid, y + rise * 0.5, z, span + 0.08, 0.25, depth, a);
      part(
        snow,
        mid,
        y + rise * 0.5 + 0.235,
        z,
        span + 0.11,
        0.28,
        depth + 0.07,
        a,
      );
      const f = z + depth * 0.5;
      part(cedar, mid, y + rise * 0.5 - 0.04, f, span + 0.04, 0.185, 0.16, a);
      part(
        trim,
        x + side * w * 0.29,
        y + rise * 0.38,
        f - 0.1,
        w * 0.52,
        0.13,
        0.16,
        -a * 0.62,
      );
      part(
        cedar,
        x + side * w * 0.76,
        y + rise * 0.11,
        f - 0.18,
        0.16,
        0.17,
        0.38,
      );
    }
    part(cedar, x, y + rise * 0.68, z + depth * 0.5, 0.14, rise * 0.73, 0.19);
    part(
      trim,
      x,
      y + rise * 0.35,
      z + depth * 0.5 - 0.11,
      w * 1.25,
      0.155,
      0.2,
    );
  }
  gable(0, 5.33, 0, 4.03, 10.27);
  const door = variant === 1 ? -0.82 : 0.66;
  gable(door, 2.49, 5.53, variant === 2 ? 1.98 : 1.68, 2.8);
  part(0x413726, door, 1.28, 4.6, 1.67, 2.66, 0.24);
  for (let i = 0; i < 10; i++)
    part(
      i % 2 ? 0x905328 : 0x85512e,
      door + (i - 4.5) * 0.124,
      1.22,
      4.75,
      0.12,
      2.41,
      0.067,
    );
  part(0xd3ba82, door + 0.48, 1.13, 4.84, 0.05, 0.27, 0.08);
  for (let s of [-1, 1]) {
    let x = door + s * 1.22;
    part(cedar, x, 1.24, 6.48, 0.21, 3.18, 0.23);
    part(trim, x - s * 0.24, 2.43, 6.49, 0.135, 0.91, 0.17, -s * 0.71);
    part(0x524f47, x, 0.17, 6.48, 0.39, 0.74, 0.39);
  }
  for (let j = 0; j < 3; j++)
    part(0x6f655a, door, -0.09 * j, 5.48 + j * 0.37, 2.71, 0.18, 2.36);
  part(0x2e2520, door - 0.91, 1.88, 4.69, 0.24, 0.45, 0.21);
  part(0xffd68e, door - 0.91, 1.88, 4.81, 0.18, 0.31, 0.1);
  function pane(x, y, z, w, h, rot = 0) {
    const frame = new T.Group();
    const add = (col, u, v, d, a, b, c) => box(frame, col, u, v, d, a, b, c);
    add(trim, 0, 0, 0, w + 0.24, h + 0.24, 0.15);
    add(0xc9bdae, 0, 0, 0.073, w + 0.058, h + 0.058, 0.08);
    for (let i of [-1, 1])
      for (let j of [-1, 1])
        add(
          j > 0 ? 0x4b687e : 0x213441,
          i * w * 0.25,
          j * h * 0.25,
          0.121,
          w * 0.5 - 0.048,
          h * 0.5 - 0.048,
          0.035,
        );
    add(snow, 0, -h * 0.5 - 0.054, 0.115, w + 0.31, 0.078, 0.25);
    frame.position.set(x, y, z);
    frame.rotation.y = rot;
    g.add(frame);
  }
  pane(-Math.sign(door) * 2.39, 1.64, 4.61, 1.56, 1.8);
  pane(
    -door * 0.35,
    6.05,
    4.61,
    variant === 1 ? 1.32 : 0.68,
    variant === 1 ? 1.16 : 0.68,
  );
  for (let s of [-1, 1]) {
    pane(s * 2.75, 4.26, 4.59, 0.69, 0.82);
    for (let y of [1.6, 4.23])
      for (let z of [-2.69, 2.45])
        pane(s * 3.88, y, z, 1.56, 1.42, (s * Math.PI) / 2);
  }
  part(0x655e52, 1.74, 7.49, -1.51, 0.82, 2.41, 0.84);
  part(0x373738, 1.74, 8.71, -1.51, 1.02, 0.16, 1.02);
  part(snow, 1.74, 8.84, -1.51, 1.06, 0.12, 1.06);
  const houses = batch(g, 120);
  // Grain and pane illumination vary by the actual section transform,
  // even where neighboring townhouses share the same gable geometry.
  houses.material.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 sidingPoint;varying float unitSeed;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      sidingPoint=position;
      unitSeed=fract(sin(dot(instanceMatrix[3].xz,vec2(.73,.61)))*367.1);
    `,
      );
    s.fragmentShader =
      "varying vec3 sidingPoint;varying float unitSeed;\n" +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      vec3 base=diffuseColor.rgb;
      float u=sidingPoint.x+sidingPoint.z+unitSeed*31.;
      float grain=sin(131.*u+sin(4.*sidingPoint.y+u*3.)*1.9);
      float plank=fract(sin(floor(u*5.8)*18.3)*288.);
      float nearWall=1.-smoothstep(8.,36.,length(vViewPosition));
      if(base.b>base.r*1.55){
        float room=fract(sin(unitSeed*49.+floor(sidingPoint.y/3.)*2.1+floor(sidingPoint.x*.5))*135.);
        diffuseColor.rgb=mix(base,vec3(.69,.34,.12),.79*step(.74,room));
      }else if(base.r<.66){
        diffuseColor.rgb*=.91+.18*unitSeed+nearWall*(.052*grain+.1*(plank-.5));
      }
    `,
      );
  };
  return houses;
}
let accessRoute;
const gardens = [];
const homeRidges = await (await fetch("/home-ridges.json")).json();
const homes = [0, 1, 2].map(townhouse);
for (const h of homes) {
  h.frustumCulled = true;
}

export function neighborhood(r, home) {
  accessRoute = r;
  gardens.length = 0;
  for (let i = 0; i < 60; i++) {
    const d = home.turn + 9 + i * 3.04;
    if (d > home.cabins + 2) break;
    const q = home.at(d),
      v = home.dir(d),
      off = (i % 2 ? 1 : -1) * (home.width(d) + 2.9 + hash(i, 38) * 2.5);
    const x = q.x - v.z * off,
      z = q.z + v.x * off;
    if (home.clear(x, z, 2.85) || insideBuilding(x, z) || onRoad(x, z))
      continue;
    gardens.push([x, z, 9 + hash(i, 56) * 8, i % 3]);
    world.add("Tree", [{ x, z }], 0.21);
  }
  // Leave the ploughed road clear, then close the canopy beside the narrow cut.
  for (let i = 0; i < 42; i++) {
    const d = r.entry + 2 + i * 2.08,
      side = i % 3 === 1 ? -1 : 1;
    const q = r.at(d),
      v = r.dir(d),
      offset = side * (3.45 + hash(i, 36) * 1.68);
    const x = q.x - v.z * offset,
      z = q.z + v.x * offset;
    if (onRoad(x, z) || insideBuilding(x, z) || r.clear(x, z)) continue;
    if (side < 0 && d < r.walk + 13) continue;
    const height = 10 + hash(i, 23) * 9;
    gardens.push([x, z, height, i % 3]);
    world.add("Tree", [{ x, z }], 0.21);
  }
  for (const h of homes) {
    h.count = 0;
    h.boundingSphere = null;
  }
  for (let [row, [cx, cz, angle, n, w, l]] of plots.entries()) {
    let yaw = angle + Math.PI;
    for (let j = 0; j < n; j++) {
      let offset = ((j - (n - 1) * 0.5) * l) / n;
      let x = cx + Math.cos(yaw) * offset,
        z = cz - Math.sin(yaw) * offset;
      const h = homes[(j + Math.floor(Math.abs(cx))) % 3];
      const [ridge, depth] = homeRidges[row][j];
      let half = depth * 0.5;
      // Protect the walk and ski corridor where a mapped outline overhangs it.
      for (const side of [-1, 1])
        for (const along of [-0.44, 0, 0.44]) {
          const a = x + ((along * l) / n) * Math.cos(yaw),
            b = z - ((along * l) / n) * Math.sin(yaw);
          while (
            half > 4.5 &&
            r.clear(
              a + Math.sin(yaw) * half * side,
              b + Math.cos(yaw) * half * side,
            )
          )
            half -= 0.25;
        }
      const base = H(x + Math.sin(yaw) * half, z + Math.cos(yaw) * half);
      const sy = clamp((H(x, z) + ridge - base) / 8.4, 0.9, 1.34);
      dummy.position.set(x, base + 0.23, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(l / n / 7.65, sy, half / 4.5);
      dummy.updateMatrix();
      h.setMatrixAt(h.count++, dummy.matrix);
      const door = h === homes[1] ? -0.82 : 0.66;
      for (const side of [-1, 1])
        world.add(
          "Porch post",
          [V(door + side * 1.22, 0, 6.48).applyMatrix4(dummy.matrix)],
          0.2,
        );
      h.instanceMatrix.needsUpdate = true;
      roofs.push([
        x,
        z,
        base + 7.3 * sy,
        [
          [-1, -1],
          [-1, 1],
          [1, 1],
          [1, -1],
        ].map(([a, b]) => [
          x + ((a * l) / n) * 0.51 * Math.cos(yaw) + b * half * Math.sin(yaw),
          z - ((a * l) / n) * 0.51 * Math.sin(yaw) + b * half * Math.cos(yaw),
        ]),
      ]);
      for (let k = 0; k < 3; k++) {
        const dx = ((3.18 + k * 0.33) * l) / n / 7.65,
          dz = half + 0.94 + k * 0.48;
        const a = x + Math.cos(yaw) * dx + Math.sin(yaw) * dz,
          b = z - Math.sin(yaw) * dx + Math.cos(yaw) * dz;
        if (!home.clear(a, b) && Math.abs(r.surface(a, b)[0]) > 3.1) {
          world.add("Tree", [{ x: a, z: b }], 0.13);
          gardens.push([
            a,
            b,
            k === 0 ? 2.6 + hash(j, cx) * 2.5 : 1.1 + hash(k, x),
            k,
          ]);
        }
      }
    }
  }
}
export function markers(r) {
  const g = new T.Group();
  features(g, r);
  const sticks = new T.Group();
  box(sticks, 0x254061, 0, 0.32, 0, 0.05, 2.4, 0.05);
  box(sticks, 0xf45a27, 0, 1.35, 0, 0.09, 0.39, 0.09);
  box(sticks, 0xffffff, 0, 1.38, 0, 0.1, 0.068, 0.1);
  let poles = batch(sticks, 1000);
  // Sparse boundary markers instead of paired gates on forest trails.
  for (
    let d = r.home
      ? r.len
      : r.star
        ? r.merge
        : r.style.type === "play"
          ? r.len
          : 12;
    d < r.len;
    d += r.style.trees ? 205 : r.style.exposed ? 53 : 88
  ) {
    let p = r.at(d),
      v = r.dir(d),
      w = r.width(d);
    for (let s of [-1, 1]) {
      if (!r.style.exposed && s !== (hash(d, 73) > 0.5 ? 1 : -1)) continue;
      let x = p.x + v.z * w * s,
        z = p.z - v.x * w * s;
      place(poles, x, H(x, z), z);
    }
  }
  for (let d of r.star || r.home || r.len < 60 || r.style.trees ? [] : [24]) {
    let p = r.at(d),
      v = r.dir(d),
      s = sign(
        r.star
          ? d < 20
            ? "Mountain Star"
            : d < 200
              ? "Ski-out"
              : "Lower Merlin’s"
          : r.name,
        ["", "#008458", "#0061b8", "#171f2a", "#111923", "#ea6816"][r.d],
        r.d,
      );
    let x = p.x - v.z * Math.min(r.star ? 5 : 10, r.width(d) * 0.82),
      z = p.z + v.x * Math.min(r.star ? 5 : 10, r.width(d) * 0.82);
    s.position.set(x, H(x, z), z);
    s.rotation.y = Math.atan2(-v.x, -v.z);
    for (const side of [-1, 1])
      course.add(
        "Signpost",
        [{ x: x - side * v.z * 1.38, z: z + side * v.x * 1.38 }],
        0.08,
      );
    g.add(s);
  }
  scene.add(g);
  return () => {
    course.clear();
    for (let obj of [poles, g]) {
      scene.remove(obj);
      obj.traverse((m) => {
        m.geometry?.dispose();
        disposeFeature(m);
        m.material?.dispose();
      });
      obj.dispose?.();
    }
  };
}
