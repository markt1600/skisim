// Travel is directed: runs are skied from start to finish and lifts board
// only at a terminal. A shared position midway up a cable is never a stop.
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const bin = (x, z) => Math.floor(x / 40) * 10000 + Math.floor(z / 40);
const passes = (points, fn) => {
  for (let i = 0; i < points.length; i++)
    if (fn(points[i], i) === false) return false;
  return true;
};
export function buildNetwork(runs, rides, height) {
  const nodes = [],
    grid = new Map(),
    lines = new Map();
  for (const route of [...runs, ...rides]) {
    const n = route.line ? 1 : Math.ceil(route.len / 19),
      points = [];
    for (let i = 0; i <= n; i++) {
      const d = (i / n) * route.len,
        { x, z } = route.at(d);
      const node = {
        route,
        d,
        x,
        z,
        h: height(x, z),
        id: nodes.length,
        edges: [],
        terminal: !i || i === n,
      };
      if (i) {
        const prev = points.at(-1);
        const metres = d - prev.d;
        const cost = route.line
          ? 3200 + metres * 0.39
          : metres * (route.approx ? 1.24 : 1) +
            Math.max(0, node.h - prev.h) * 8;
        prev.edges.push({ to: node, cost, travel: true });
      }
      nodes.push(node);
      points.push(node);
      const k = bin(x, z);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(node);
    }
    lines.set(route, points);
  }
  function nearby(q, radius, fn) {
    const k = bin(q.x, q.z),
      n = Math.ceil(radius / 40);
    for (let x = -n; x <= n; x++)
      for (let z = -n; z <= n; z++) {
        const cell = grid.get(k + x * 10000 + z);
        if (cell) for (const p of cell) fn(p);
      }
  }
  for (const q of nodes) {
    // Candidate joins occur at close trail crossings, merge points and stations.
    nearby(q, q.route.line ? 155 : 38, (p) => {
      if (p.route === q.route || (!q.route.line && p.route.line)) return;
      if (!p.route.line && q.id > p.id && !q.route.line) return;
      if (p.route.line && q.id > p.id) return;
      const station = !!(p.route.line || q.route.line);
      const dist = gap(q, p);
      if (
        dist >
        (station
          ? 155
          : p.terminal && q.terminal
            ? 38
            : p.terminal || q.terminal
              ? 21
              : 12)
      )
        return;
      function join(a, b) {
        if ((a.route.line && !a.d) || (b.route.line && b.d)) return;
        if (
          (!a.route.line && !a.d) ||
          (!b.route.line && b === lines.get(b.route).at(-1))
        )
          return;
        const rise = b.h - a.h;
        if (
          rise > (station ? 23 : 3.5) ||
          -rise > (station ? 44 : dist * 0.68 + 2)
        )
          return;
        a.edges.push({
          to: b,
          cost:
            dist < 0.6
              ? 0
              : 35 + dist * (station ? 4 : 7) + Math.max(0, rise) * 14,
        });
      }
      join(q, p);
      join(p, q);
    });
  }
  // Check the entire smaller line in order, not just its two endpoints.
  const family = (r) => r.name.replace(/(?: -)? (Upper|Mid|Lower)$/, "");
  function contains(long, short) {
    if (
      long.len + 2 < short.len ||
      long.near ||
      short.near ||
      long.m !== short.m ||
      family(long) !== family(short)
    )
      return false;
    let previous = -1;
    return passes(lines.get(short), (s) => {
      let at = Infinity;
      nearby(s, 12, (p) => {
        if (
          p.route === long &&
          p.d >= previous - 1 &&
          p.d < at &&
          gap(p, s) < 11
        )
          at = p.d;
      });
      if (!Number.isFinite(at)) return false;
      previous = at;
    });
  }
  // Adjacent named sections can meet at an interior junction, with an
  // alternate entrance or exit spur. Only trim at a shared surveyed vertex.
  function junction(a, b) {
    if (a.m !== b.m || family(a) !== family(b) || a.near || b.near) return;
    const rank = (r) =>
      r.name.endsWith("Upper") ? 0 : r.name.endsWith("Mid") ? 1 : 2;
    if (rank(a) >= rank(b)) return;
    const stations = (r) => {
      let d = 0;
      return r.p.map(([x, z], i) => {
        if (i) d += Math.hypot(x - r.p[i - 1][0], z - r.p[i - 1][1]);
        return { x, z, d };
      });
    };
    const left = stations(a),
      right = stations(b);
    for (const u of left.reverse()) {
      if (u.d < a.len * 0.65) break;
      for (const v of right) {
        if (v.d > b.len * 0.45) break;
        if (gap(u, v) < 0.25) return [u.d, v.d];
      }
    }
  }
  function shortest(source, targets, excluded, used = new Set()) {
    const cost = new Float64Array(nodes.length * 2).fill(Infinity),
      prev = [],
      heap = [];
    function push(q, value, from, travel) {
      // An arrival on skis can transfer. An arrival via a join must travel first.
      const key = q.id * 2 + Number(!!travel);
      if (cost[key] <= value) return;
      cost[key] = value;
      const entry = { q, value, from, travel, key };
      prev[key] = entry;
      let i = heap.length;
      while (i && heap[(i - 1) >> 1].value > value) {
        heap[i] = heap[(i - 1) >> 1];
        i = (i - 1) >> 1;
      }
      heap[i] = entry;
    }
    function pop() {
      const top = heap[0],
        v = heap.pop();
      if (heap.length) {
        let i = 0;
        while (i * 2 + 1 < heap.length) {
          let child = i * 2 + 1;
          if (heap[child + 1]?.value < heap[child].value) child++;
          if (heap[child].value >= v.value) break;
          heap[i] = heap[child];
          i = child;
        }
        heap[i] = v;
      }
      return top;
    }
    const origin = lines.get(source).at(-1);
    push(origin, 0, null, false);
    const ends = new Set(
      targets.filter((t) => t !== source).map((t) => lines.get(t)[0]),
    );
    while (heap.length && ends.size) {
      const state = pop(),
        { q, value, key } = state;
      if (value !== cost[key]) continue;
      ends.delete(q);
      for (const edge of q.edges) {
        const p = edge.to;
        if (edge.travel && (q.route.near || q.route.star || q.route.home))
          continue;
        // No chain of sideways jumps as a shortcut across a mountainside.
        if (!edge.travel && q !== origin && !state.travel) continue;
        const repeat = edge.travel && (excluded.has(q.route) || used.has(q.id));
        push(p, value + edge.cost * (repeat ? 4 : 1), state, edge.travel);
      }
    }
    return targets.map((target) => {
      const join = junction(source, target);
      if (join) return { cost: 0, join, parts: [] };
      const end = lines.get(target)[0],
        terminal = end.id * 2;
      if (!Number.isFinite(cost[terminal]))
        return { cost: 1e6 + gap(origin, end), missing: true, parts: [] };
      const parts = [];
      for (let state = prev[terminal]; state.from; ) {
        const { q, travel } = state,
          from = state.from.q,
          last = parts.at(-1);
        if (travel) {
          if (last?.route === q.route && last.from === q.d) {
            last.from = from.d;
            last.edges.push(from.id);
          } else
            parts.push({
              route: q.route,
              from: from.d,
              to: q.d,
              edges: [from.id],
            });
        }
        state = state.from;
      }
      return { cost: cost[terminal], parts: parts.reverse() };
    });
  }
  return function plan(selection) {
    const sorted = [...new Set(selection)].sort((a, b) => b.len - a.len);
    const jobs = [],
      covered = new Map();
    for (const job of sorted) {
      const owner = jobs.find((r) => contains(r, job));
      if (owner) covered.get(owner).push(job);
      else {
        jobs.push(job);
        covered.set(job, []);
      }
    }
    if (!jobs.length) return [];
    const excluded = new Set(jobs);
    const costs = jobs.map((r) =>
      shortest(r, jobs, excluded).map((x) => x.cost),
    );
    const sequence = order(costs, jobs);
    const legs = [],
      used = new Set();
    function append(route, from, to, selected, missing = false) {
      const previous = legs.at(-1);
      const offset = previous
        ? gap(previous.route.at(previous.to), route.at(from))
        : 0;
      legs.push({
        route,
        from,
        to,
        selected,
        missing,
        offset,
        covered: selected ? covered.get(route) : [],
      });
    }
    sequence.forEach((idx, i) => {
      const job = jobs[idx];
      let missing = false,
        begin = 0;
      if (i) {
        const link = shortest(jobs[sequence[i - 1]], [job], excluded, used)[0];
        missing = !!link.missing;
        if (link.join) {
          legs.at(-1).to = link.join[0];
          begin = link.join[1];
        }
        for (const part of link.parts) {
          part.edges.forEach((edge) => used.add(edge));
          append(part.route, part.from, part.to, false);
        }
      }
      append(job, begin, job.len, true, missing);
    });
    return legs;
  };
}
function order(cost, jobs) {
  const n = jobs.length;
  if (n > 11) {
    // Cheapest insertion with free start and finish for large days.
    const path = [0];
    for (let i = 1; i < n; i++) {
      let index = 0,
        best = Infinity;
      for (let k = 0; k <= path.length; k++) {
        const a = path[k - 1],
          b = path[k];
        const delta =
          (k ? cost[a][i] : 0) +
          (b != null ? cost[i][b] : 0) -
          (k && b != null ? cost[a][b] : 0);
        if (delta < best) {
          best = delta;
          index = k;
        }
      }
      path.splice(index, 0, i);
    }
    return path;
  }
  const size = 1 << n,
    dp = new Float64Array(n * size).fill(Infinity),
    previous = new Int16Array(n * size).fill(-1);
  for (let j = 0; j < n; j++) dp[(1 << j) * n + j] = 0;
  for (let mask = 1; mask < size; mask++)
    for (let j = 0; j < n; j++) {
      const current = dp[mask * n + j];
      if (!Number.isFinite(current)) continue;
      for (let k = 0; k < n; k++)
        if (!(mask & (1 << k))) {
          const next = (mask | (1 << k)) * n + k,
            v = current + cost[j][k];
          if (v < dp[next]) {
            dp[next] = v;
            previous[next] = j;
          }
        }
    }
  let mask = size - 1,
    j = 0;
  for (let k = 1; k < n; k++) if (dp[mask * n + k] < dp[mask * n + j]) j = k;
  const result = [];
  while (j >= 0) {
    result.push(j);
    const before = previous[mask * n + j];
    mask ^= 1 << j;
    j = before;
  }
  return result.reverse();
}
