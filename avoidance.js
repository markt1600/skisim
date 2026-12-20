import { world, course, obstacle } from "./collisions.js";
import { H, clamp } from "./mountain.js";

function lateral(r, d, s) {
  const p = r.at(d),
    v = r.dir(d);
  p.x -= v.z * s;
  p.z += v.x * s;
  p.y = H(p.x, p.z);
  return p;
}
function blocked(p, radius) {
  return world.hit(p, p, radius) || course.hit(p, p, radius);
}
// Reserve a continuous line beside fixed hazards. Choose one side for the
// whole crossing so the skier doesn't change sides halfway past a tower.
export function planLine(r) {
  const n = Math.ceil(r.len),
    lane = new Float32Array(n + 1),
    weight = new Float32Array(n + 1);
  let first = -1,
    start = 0;
  // Some source lines begin inside a top-station footprint.
  if (world.hit(r.at(0))) {
    while (start < n && world.hit(r.at(start), r.at(start), 1.25)) start++;
  }
  for (let i = 0; i <= n + 1; i++) {
    if (
      i >= start &&
      i <= n &&
      blocked(r.at(i), Math.min(5.8, r.width(i) * 0.45 + 1))
    ) {
      if (first < 0) first = i;
      continue;
    }
    if (first < 0) continue;
    const end = i - 1;
    let shift = 0;
    search: for (let k = 0; k <= 26; k++)
      for (const side of [1, -1]) {
        let ok = true;
        for (let j = first; j <= end; j++) {
          if (blocked(lateral(r, j, k * 0.5 * side), 0.98)) {
            ok = false;
            break;
          }
        }
        if (ok) {
          shift = k * 0.5 * side;
          break search;
        }
      }
    const ramp = Math.ceil(10 + Math.abs(shift) * 2);
    for (let j = Math.max(0, first - ramp); j <= Math.min(n, end + ramp); j++) {
      const f = 1 - Math.max(first - j, j - end, 0) / ramp;
      const w = f * f * (3 - 2 * f);
      if (w > weight[j]) {
        weight[j] = w;
        lane[j] = shift;
      }
    }
    first = -1;
  }
  return { lane, weight, start };
}
export function guide(r, d, p, plan) {
  if (!plan) return;
  const i = Math.floor(d),
    f = d - i;
  const at = (a) => a[i] + ((a[i + 1] ?? a[i]) - a[i]) * f;
  const w = at(plan.weight);
  if (w <= 0) return;
  const q = r.at(d),
    v = r.dir(d);
  const side = v.x * (p.z - q.z) - v.z * (p.x - q.x);
  const s = side * (1 - w) + at(plan.lane) * w;
  p.x = q.x - v.z * s;
  p.z = q.z + v.x * s;
  p.y = H(p.x, p.z);
}
export function checkpoint(r, d, plan) {
  d = Math.max(d, plan.start);
  for (let i = 0; i <= Math.ceil(r.len); i++) {
    for (const sign of [-1, 1]) {
      let u = d + sign * i;
      if (u < plan.start || u > r.len) continue;
      const p = r.at(u);
      guide(r, u, p, plan);
      if (!obstacle(p, p, 0.65)) return { d: u, pos: p };
    }
  }
  throw Error("No clear checkpoint on " + r.name);
}
