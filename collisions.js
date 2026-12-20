// Horizontal swept discs in metres. Check the whole physics step, including
// thin obstacles and skiers moving in the opposite direction.
export function contactTime(a, b, c, d, r) {
  const x = a.x - c.x,
    z = a.z - c.z,
    u = b.x - a.x - (d.x - c.x),
    v = b.z - a.z - (d.z - c.z);
  const h = x * x + z * z - r * r,
    dot = x * u + z * v,
    len = u * u + v * v;
  if (h <= 0) return 0;
  if (dot >= 0 || len === 0) return Infinity;
  const disc = dot * dot - len * h;
  if (disc < 0) return Infinity;
  const t = h / (-dot + Math.sqrt(disc));
  return t <= 1 ? t : Infinity;
}
function segmentTime(a, b, c, d, r) {
  const u = d.x - c.x,
    v = d.z - c.z,
    L = Math.hypot(u, v);
  let t = contactTime(a, b, c, c, r);
  if (!L) return t;
  t = Math.min(t, contactTime(a, b, d, d, r));
  const x = a.x - c.x,
    z = a.z - c.z,
    dx = b.x - a.x,
    dz = b.z - a.z;
  const side = (x * v - z * u) / L,
    rate = (dx * v - dz * u) / L;
  const f = Math.abs(side) <= r ? 0 : (Math.sign(side) * r - side) / rate;
  if (f >= 0 && f <= 1 && f < t) {
    const along = ((x + dx * f) * u + (z + dz * f) * v) / L;
    if (along >= 0 && along <= L) t = f;
  }
  return t;
}
function inside(p, points) {
  let yes = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j];
    if (
      a.z > p.z !== b.z > p.z &&
      p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x
    )
      yes = !yes;
  }
  return yes;
}
const cell = (x) => Math.floor(x / 12);
export class Grid {
  cells = new Map();
  clear() {
    this.cells.clear();
  }
  add(kind, points, radius = 0) {
    const xs = points.map((p) => p.x),
      zs = points.map((p) => p.z);
    const obj = { kind, points, radius };
    for (
      let i = cell(Math.min(...xs) - radius);
      i <= cell(Math.max(...xs) + radius);
      i++
    )
      for (
        let j = cell(Math.min(...zs) - radius);
        j <= cell(Math.max(...zs) + radius);
        j++
      ) {
        const key = i * 65536 + j;
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(obj);
      }
  }
  hit(a, b = a, r = 0.43) {
    let best = null;
    for (
      let i = cell(Math.min(a.x, b.x) - r);
      i <= cell(Math.max(a.x, b.x) + r);
      i++
    )
      for (
        let j = cell(Math.min(a.z, b.z) - r);
        j <= cell(Math.max(a.z, b.z) + r);
        j++
      ) {
        const list = this.cells.get(i * 65536 + j);
        if (!list) continue;
        for (const obj of list) {
          const p = obj.points,
            w = r + obj.radius;
          let t = p.length > 2 && inside(a, p) ? 0 : Infinity;
          for (let k = 0; k < (p.length === 2 ? 1 : p.length) && t > 0; k++)
            t = Math.min(t, segmentTime(a, b, p[k], p[(k + 1) % p.length], w));
          if (t <= 1 && (!best || t < best.t)) best = { kind: obj.kind, t };
          if (t === 0) return best;
        }
      }
    return best;
  }
}
export const world = new Grid(),
  course = new Grid(),
  trunks = new Grid();
export function obstacle(a, b = a, r = 0.43) {
  let best = null;
  for (const grid of [world, course, trunks]) {
    const h = grid.hit(a, b, r);
    if (h && (!best || h.t < best.t)) best = h;
  }
  return best;
}
