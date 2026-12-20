import * as T from "three";
import { V, H } from "./mountain";

// The same world-space material is used along the length of each cliff.
// Mesh positions are estimates from terrain type, not surveyed outlines.
const cliff = await new T.TextureLoader().loadAsync("/cliff.jpg");
cliff.wrapS = cliff.wrapT = T.RepeatWrapping;
cliff.colorSpace = T.SRGBColorSpace;
cliff.anisotropy = 4;
function outcrop(group, r, side, from, to, scale, setback) {
  const pos = [],
    uv = [],
    index = [],
    color = [];
  const count = Math.ceil((to - from) / 1.65);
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
    const height =
      scale *
      (0.72 + 0.18 * Math.sin(d * 0.36) + 0.1 * Math.sin(d * 0.89)) *
      Math.min(1, Math.sin(t * Math.PI) * 4);
    for (let j = 0; j <= 12; j++) {
      const f = j <= 8 ? j / 8 : (12 - j) / 4;
      const layer =
        Math.cos(d * 0.37 + f * 3.4) * 0.51 +
        Math.sin(d * 1.64 + f * 14) * 0.25;
      const offset =
        side *
        (edge + (j <= 8 ? f * 0.37 : 0.37 + (1 - f) * 0.89) * scale + layer);
      const x = p.x - axis.z * offset,
        z = p.z + axis.x * offset;
      const y = H(x, z) + height * f - 1.4 * (1 - f) + layer * 0.49;
      pos.push(x, y, z);
      uv.push(d / 9 + 0.07 * f, y / 9);
      const a = 0.7 + layer * 0.19 + 0.1 * Math.cos(2 * y);
      color.push(a * 0.57, a * 0.85, a * 1.23);
      const n = i * 13 + j;
      if (i && j) index.push(n - 14, n - 1, n, n - 14, n, n - 13);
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
  if (
    r.name === "Pakalolo" ||
    r.name === "Saudan Couloir" ||
    r.name === "Quasar"
  ) {
    outcrop(group, r, -1, r.len * 0.05, r.len * 0.52, 12, 3.6);
    outcrop(group, r, 1, r.len * 0.1, r.len * 0.63, 9, 4.3);
  }
  if (
    r.name === "Lakeside Bowl" ||
    r.name === "The Saddle" ||
    r.name === "Secret Bowl"
  )
    outcrop(group, r, -1, 8, r.len * 0.49, 21, 10);
  if (r.name === "Sunset Boulevard")
    outcrop(group, r, 1, 0.28 * r.len, 0.34 * r.len, 4.6, 3);
}
export function disposeFeature(m) {
  if (m.material?.map !== cliff) m.material?.map?.dispose();
}
