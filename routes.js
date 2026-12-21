import { H, V, clamp, mix } from "./mountain";
import { styleFor } from "./terrain-style";
export const runs = await (await fetch("/runs.json")).json();
export function path(r) {
  if (r.at) return r;
  let p = r.p.map(([x, z]) => V(x, 0, z)),
    dist = [0];
  for (let i = 1; i < p.length; i++)
    dist.push(dist.at(-1) + p[i].distanceTo(p[i - 1]));
  let len = (r.len = dist.at(-1));
  if (r.home) {
    r.turn = dist[18];
    r.cut = dist[23];
    r.cabins = dist[27];
    // Half widths inferred from the footage. Taper before both junctions.
    const stations = [
      [0, 12],
      [80, 10],
      [135, 6.4],
      [230, 5.5],
      [320, 8],
      [435, 6.3],
      [r.turn - 14, 5],
      [r.turn, 3.8],
      [r.turn + 25, 3.3],
      [r.cut - 12, 3],
      [r.cut + 4, 1.48],
      [r.cabins - 12, 1.28],
      [r.cabins + 10, 1.92],
      [len + 12, 1.7],
    ];
    r.w = Array.from({ length: Math.ceil(len / 10) + 1 }, (_, i) => {
      const j = stations.findIndex(([s]) => s >= i * 10);
      if (!j) return stations[0][1];
      const [a, u] = stations[j - 1],
        [b, v] = stations[j];
      return mix(u, v, (i * 10 - a) / (b - a));
    });
  }
  function raw(d) {
    d = clamp(d, 0, len);
    let i = 1;
    while (i < dist.length - 1 && dist[i] < d) i++;
    return p[i - 1]
      .clone()
      .lerp(p[i], (d - dist[i - 1]) / (dist[i] - dist[i - 1] || 1));
  }
  r.at = (d) => {
    let u = clamp(d, 0, len),
      a = Math.min(u, len - u, r.star || r.home ? 4 : 9);
    let q = raw(u)
      .multiplyScalar(0.4)
      .addScaledVector(raw(u - a), 0.3)
      .addScaledVector(raw(u + a), 0.3);
    q.y = H(q.x, q.z);
    return q;
  };
  r.dir = (d) =>
    r
      .at(d + 4)
      .sub(r.at(d - 4))
      .setY(0)
      .normalize();
  r.style = styleFor(r);
  // All consumers use one continuous half-width, including the collision
  // clearance, ski tracks, rendering, and Auto aim points.
  function station(data, d, stride, channel) {
    const f = clamp(d / 10, 0, data.length / stride - 1);
    const i = Math.floor(f) * stride + channel;
    return mix(data[i], data[i + stride] ?? data[i], f % 1);
  }
  r.width = (d) =>
    r.star && d < r.merge
      ? d < r.entry - 4
        ? 4
        : d < r.entry + 12
          ? 1.65
          : 1.42 +
            0.18 * Math.sin((d - r.entry) * 0.16) +
            1.55 * clamp((d - r.merge + 12) / 12)
      : station(r.w, d, 1, 0);
  r.sectionAt = (d, k) => station(r.section, d, 2, k) * 0.01;
  const bins = new Map();
  for (let d = 0; d < len; d += 2) {
    let q = r.at(d),
      key = Math.floor(q.x / 20) + Math.floor(q.z / 20) * 10000;
    if (!bins.has(key)) bins.set(key, []);
    const v = r.dir(d);
    bins.get(key).push([q.x, q.z, d, v.x, v.z]);
  }
  r.surface = (x, z, bench = false) => {
    let k = Math.floor(x / 20) + Math.floor(z / 20) * 10000,
      best = 2400,
      point = null;
    if (
      bench &&
      !bins.has(k) &&
      !bins.has(k + 1) &&
      !bins.has(k - 1) &&
      !bins.has(k + 10000) &&
      !bins.has(k - 10000) &&
      !bins.has(k + 10001) &&
      !bins.has(k - 10001) &&
      !bins.has(k + 9999) &&
      !bins.has(k - 9999)
    )
      return null;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        let pts = bins.get(k + a + b * 10000);
        if (pts)
          for (let entry of pts) {
            let [u, v] = entry;
            let ds = (u - x) ** 2 + (v - z) ** 2;
            if (ds < best) {
              best = ds;
              point = entry;
            }
          }
      }
    if (bench && best > 196) return null;
    if (best > 1500) return [50, 0, 0];
    const [px, pz, along, vx, vz] = point,
      u = x - px,
      w = z - pz;
    return [vx * w - vz * u, along + u * vx + w * vz, r.width(along), vx, vz];
  };
  r.clear = (x, z, margin = 0.65) => {
    let k = Math.floor(x / 20) + Math.floor(z / 20) * 10000;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        let pts = bins.get(k + a + b * 10000);
        if (pts)
          for (let [u, v, d] of pts)
            if ((x - u) ** 2 + (z - v) ** 2 < (r.width(d) + margin) ** 2)
              return true;
      }
    return false;
  };
  return r;
}
runs.forEach(path);
export const star = runs[0];
// Access only. Keep the dataset of named runs and its indices intact.
export const skiHome = path({
  name: "Mountain Star · Ski-in",
  m: "Blackcomb",
  d: 2,
  area: "Lower Cruiser to Mountain Star",
  approx: true,
  home: true,
  shape: "bench",
  section: [0, 100],
  p: [
    [601.6, -3000],
    [566.4, -3003.3],
    [518.7, -3007.2],
    [504.6, -3014.3],
    [499.7, -3017.3],
    [496, -3022.1],
    [491.7, -3032.9],
    [465.1, -3122.3],
    [459.2, -3138.1],
    [444, -3168],
    [433, -3198],
    [424, -3250],
    [423, -3338],
    [422, -3375],
    [441, -3423],
    [448, -3470],
    [449, -3480],
    [448, -3485],
    [445, -3486],
    [427, -3468],
    [405, -3430],
    [394, -3404],
    [389, -3392],
    [384, -3387],
    [368, -3386],
    [350, -3383],
    [328, -3381],
    [319, -3380],
    [306, -3369],
    [290, -3357],
    [276, -3346],
    star.p[0],
  ],
});
export const choices = [...runs, skiHome];
export function nearest(q, r) {
  let best = Infinity,
    d = 0;
  for (let i = 0; i <= r.len; i += 4) {
    let a = r.at(i),
      s = (a.x - q.x) ** 2 + (a.z - q.z) ** 2;
    if (s < best) {
      best = s;
      d = i;
    }
  }
  return d;
}
export const distance = (l) =>
  l < 1000 ? Math.round(l) + " m" : (l / 1000).toFixed(1) + " km";
