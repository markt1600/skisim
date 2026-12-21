import { course } from "./collisions.js";
import * as T from "three";
import { H, cliff } from "./mountain";

// The same world-space material is used along the length of each cliff.
// Mesh positions are estimates from terrain type, not surveyed outlines.
function outcrop(group, r, side, from, to, scale, setback) {
  const pos = [],
    uv = [],
    index = [],
    color = [];
  let previous;
  const count = Math.ceil((to - from) / 0.55);
  for (let i = 0; i <= count; i++) {
    const t = i / count,
      d = from + (to - from) * t,
      axis = r.dir(d),
      p = r.at(d);
    const edge =
      r.width(d) +
      setback +
      Math.sin(d * 0.29) * 0.85 +
      Math.sin(d * 0.092) * 1.4;
    // Anchor the ridge against the measured cross-slope. Fine fractures
    // and the snow lip are visual estimates below the resolution of the DEM.
    const at = (w) => H(p.x - axis.z * side * w, p.z + axis.x * side * w);
    const rise = Math.max(0, at(edge + 13) - at(edge));
    const ledge = Math.max(
      -1,
      Math.min(1, at(edge + 5) - 0.5 * (at(edge) + at(edge + 10))),
    );
    const height =
      (ledge * 0.65 + 0.78 * scale + Math.min(scale * 0.43, rise * 0.63)) *
      (0.83 + 0.12 * Math.sin(d * 0.16) + 0.07 * Math.sin(d * 0.89)) *
      Math.min(1, Math.sin(t * Math.PI) * 4);
    for (let j = 0; j <= 20; j++) {
      const f = j <= 16 ? j / 16 : (20 - j) / 4;
      const layer =
        Math.cos(d * 0.37 + f * 3.4) * 0.51 +
        Math.sin(d * 1.64 + f * 14) * 0.25;
      const offset =
        side *
        (edge +
          0.23 * Math.floor(f * 5) +
          0.28 * Math.sin(d * 0.19 + Math.floor(f * 5)) +
          (j <= 16 ? f * 0.16 : 0.16 + (1 - f) * 0.89) * scale +
          layer -
          0.29 * Math.pow(Math.abs(Math.cos(0.91 * d + f * 1.28)), 18));
      const x = p.x - axis.z * offset,
        z = p.z + axis.x * offset;
      const bedding =
        Math.floor(f * 6) * 0.09 + Math.sin(d * 0.63 + f * 5) * 0.12;
      const y = H(x, z) + height * f - 1.4 * (1 - f) + layer * 0.49 + bedding;
      if (j === 1) {
        if (previous && height > 1.6)
          course.add("Cliff", [previous, { x, z }], 0.28);
        previous = { x, z };
      }
      pos.push(x, y, z);
      uv.push(d / 9 + 0.07 * f, y / 9);
      const a = 0.7 + layer * 0.19 + 0.1 * Math.cos(2 * y);
      color.push(a * 0.57, a * 0.85, a * 1.23);
      const n = i * 21 + j;
      if (i && j) index.push(n - 22, n - 1, n, n - 22, n, n - 21);
    }
  }
  const geo = new T.BufferGeometry();
  for (const [k, v, n] of [
    ["position", pos, 3],
    ["uv", uv, 2],
    ["color", color, 3],
  ])
    geo.setAttribute(k, new T.Float32BufferAttribute(v, n));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    map: cliff,
    vertexColors: true,
    roughness: 0.96,
    side: T.DoubleSide,
  });
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying float exposure;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n exposure=abs(normal.y);",
      );
    s.fragmentShader =
      "varying float exposure;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #include <map_fragment>
 float frost=smoothstep(.48,.77,exposure+diffuseColor.r*.7);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.77,.92),frost);
 `,
      );
  };
  group.add(new T.Mesh(geo, mat));
}
// Signed side, start and end metres, relief and setback. These short
// exposures follow the video checks in CORRIDORS.md. The DEM provides
// the cross-slope but does not resolve the breaks in the rock.
const ledges = new Map([
  [
    "Stephan's Chute",
    [
      [-1, 43, 101, 5.1, 2.3],
      [-1, 103, 160, 7.4, 2.1],
      [1, 76, 129, 7.2, 2.4],
      [1, 131, 171, 6.2, 3.9],
    ],
  ],
  [
    "Rock Alley",
    [
      [1, 13, 85, 5.3, 2.8],
      [1, 109, 168, 4.3, 3.5],
      [1, 212, 289, 4.6, 3.1],
    ],
  ],
  [
    "Blow Hole",
    [
      [1, 82, 136, 6.6, 1.95],
      [1, 141, 166, 3.5, 2.8],
    ],
  ],
  [
    "The Cirque",
    [
      [-1, 58, 115, 5.9, 2.6],
      [1, 92, 168, 4.5, 4.2],
    ],
  ],
  [
    "Monday's",
    [
      [1, 75, 133, 7.4, 2.5],
      [-1, 102, 162, 4.5, 3.6],
    ],
  ],
  [
    "Saudan Couloir",
    [
      [-1, 37, 112, 5.3, 3.1],
      [-1, 134, 203, 4.8, 4.4],
    ],
  ],
  [
    "Harmony Horseshoes",
    [
      [1, 5, 54, 5.9, 2.8],
      [1, 73, 103, 4.3, 4.4],
    ],
  ],
]);
export function features(group, r) {
  if (r.home) {
    outcrop(group, r, 1, r.turn - 195, r.turn - 134, 2.2, 2.8);
    outcrop(group, r, 1, r.turn - 119, r.turn - 48, 1.65, 3.1);
  }
  const faces = ledges.get(r.name);
  if (faces) for (const args of faces) outcrop(group, r, ...args);
  // Andy M, whV06wp6D34 at 1:46–2:06. Offset shoulders frame the roll,
  // then give way to an open pitch. Positions and heights are estimated.
  if (r.style?.type === "saddle") {
    outcrop(group, r, -1, 3, 89, 6.6, 2.8);
    outcrop(group, r, 1, 6, 72, 10.2, 2.6);
    outcrop(group, r, -1, 96, 145, 3.2, 5);
  }
  // H7yVrSIiB9Y at 22s, kP0yGCcicfA at 6s and oQbIoz5rSk8 at 206s.
  // Retain only the short paired gates that the footage shows.
  if (r.name === "Pakalolo" || r.name === "Quasar") {
    const start = r.name === "Pakalolo" ? 8 : 24;
    const length = r.name === "Pakalolo" ? 78 : 54;
    outcrop(group, r, -1, start, start + length, 10.6, 2.1);
    outcrop(group, r, 1, start + 5, start + length * 0.84, 9.7, 2.5);
  }
  if (!r.surface || r.near || r.approx || r.star || r.line) return;
  // Follow the steepest continuous uphill banks beside mapped lines.
  // Break the outcrop where the slope recedes or the route turns sharply.
  for (const side of [-1, 1]) {
    let start = null,
      peak = 0,
      previous;
    for (let d = 0; d <= r.len + 8; d += 8) {
      const p = r.at(d),
        v = r.dir(d),
        w = r.width(d) + 5;
      const sample = (t) => H(p.x - side * v.z * t, p.z + side * v.x * t);
      const rise = sample(w + 16) - sample(w);
      // In rocky passages a lower exposed ledge can frame the run even
      // when the bank does not reach the usual high cliff threshold.
      const confined = (r.shape === "chute" || r.shape === "rock") && w < 13;
      const active =
        d < r.len &&
        !faces?.some(([s, a, b]) => s === side && d > a - 10 && d < b + 10) &&
        (r.style.type !== "saddle" || d > 150) &&
        p.y > 1550 &&
        rise > (confined ? 6.9 : 9.6) &&
        (!previous || v.dot(previous) > 0.95);
      if (active) {
        start ??= d;
        peak = Math.max(peak, rise);
      }
      if (start !== null && (!active || d - start >= 80)) {
        if (d - start >= (confined ? 16 : 24))
          outcrop(
            group,
            r,
            side,
            start,
            d - 2,
            Math.min(6.2, peak * 0.31),
            confined ? 2.8 : 5,
          );
        start = null;
        peak = 0;
      }
      previous = v;
    }
  }
}
export function disposeFeature(m) {
  if (m.material?.map !== cliff) m.material?.map?.dispose();
}
