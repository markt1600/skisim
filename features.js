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
export function features(group, r) {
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
      const active =
        d < r.len &&
        (r.style.type !== "saddle" || d > 150) &&
        p.y > 1550 &&
        rise > 9.6 &&
        (!previous || v.dot(previous) > 0.95);
      if (active) {
        start ??= d;
        peak = Math.max(peak, rise);
      }
      if (start !== null && (!active || d - start >= 80)) {
        if (d - start >= 24)
          outcrop(group, r, side, start, d - 2, Math.min(6.2, peak * 0.31), 5);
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
