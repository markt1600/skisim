import * as T from "three";
import { H, scene, V, clamp, roofs } from "./mountain";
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
  p.y = H(p.x, p.z);
  return p;
}
function rail(g, r, start, end, side, count) {
  let prev;
  for (let d = start; d <= end; d += 2.6) {
    const q = onSide(r, d, side);
    post(g, q.clone().add(V(0, -0.44, 0)), V(0, 1.61, 0), 0.072, 0x655039);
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
        beam.quaternion.setFromUnitVectors(V(0, 0, 1), v.normalize());
      }
    prev = q;
  }
}
function boulder(g, p, size) {
  const stone = new T.DodecahedronGeometry(size, 1);
  const xyz = stone.attributes.position;
  for (let i = 0; i < xyz.count; i++) {
    let x = xyz.getX(i),
      y = xyz.getY(i),
      z = xyz.getZ(i);
    const k = 1 + Math.sin(x * 13 + y * 4) * 0.09 + Math.sin(z * 6) * 0.14;
    xyz.setXYZ(i, x * k, y * 0.75 * k, z * 0.87 * k);
  }
  stone.computeVertexNormals();
  const rock = new T.Mesh(
    stone,
    new T.MeshStandardMaterial({ color: 0x534d46 }),
  );
  rock.position.copy(p);
  g.add(rock);
  const ice = new T.Mesh(
    stone.clone(),
    new T.MeshStandardMaterial({ color: 0xe1ecfc }),
  );
  ice.position.copy(p);
  ice.position.y += size * 0.35;
  ice.scale.set(1.02, 0.67, 1.02);
  g.add(ice);
}
export function landmarks(routes, star) {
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
  // The 8:20 view along the path shows one timber rail on the downhill
  // side and a bank with scattered exposed rock opposite it.
  rail(g, star, star.walk + 19, star.merge - 9, 1.64, 1);
  for (let i = 0; i < 35; i++) {
    let p = onSide(star, star.walk + 16 + rand() * 68, -2.36 - rand() * 1.4);
    p.y += 0.22;
    boulder(g, p, 0.26 + rand() * 0.86);
  }
  // The second access video shows bare pale trunks in front of the
  // suites near the red hydrant. Keep the narrow trail unobstructed.
  for (let i = 0; i < 14; i++) {
    const p = onSide(
      star,
      star.walk + 3 + rand() * 33,
      (i % 2 ? 1 : -1) * (3.7 + rand() * 3),
    );
    const rise = 7 + rand() * 6;
    const axis = V(rand() - 0.5, rise, rand() - 0.5);
    post(g, p, axis, 0.077 + rand() * 0.082, 0xa29c8f);
    for (let j = 0; j < 6; j++) {
      const q = p.clone().addScaledVector(axis, 0.36 + rand() * 0.52);
      const v = V(rand() * 2.8 - 1.4, 1.2 + rand() * 1.3, rand() * 2.8 - 1.4);
      post(g, q, v, 0.026, 0x746d62);
      post(g, q.addScaledVector(v, 0.62), V(-v.z, 0.8, v.x), 0.013, 0x59544d);
    }
  }
  let h = onSide(star, star.walk + 6, -1.81);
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
  let geos = [];
  g.updateMatrixWorld();
  for (let child of g.children) {
    let geo = child.geometry.clone().applyMatrix4(child.matrixWorld);
    if (geo.index) geo = geo.toNonIndexed();
    const color = new Float32Array(geo.attributes.position.count * 3);
    for (let j = 0; j < color.length; j += 3)
      child.material.color.toArray(color, j);
    geo.setAttribute("color", new T.BufferAttribute(color, 3));
    geos.push(geo);
  }
  scene.add(
    new T.Mesh(
      mergeGeometries(geos),
      new T.MeshStandardMaterial({ vertexColors: true }),
    ),
  );
}
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
