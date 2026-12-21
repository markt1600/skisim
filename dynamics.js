import { H, V, clamp, mix, snowAt, gap, iceAt } from "./mountain";

const gravity = 9.81;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const follow = (a, b, dt, rate) => mix(a, b, 1 - Math.exp(-dt * rate));
export function slopeAt(p) {
  const gx = (H(p.x + 1.6, p.z) - H(p.x - 1.6, p.z)) / 3.2;
  const gz = (H(p.x, p.z + 1.6) - H(p.x, p.z - 1.6)) / 3.2;
  return { gx, gz };
}
export function createMotion(v) {
  return {
    yaw: Math.atan2(v.x, -v.z),
    roll: 0,
    rollRate: 0,
    rate: 0,
    slip: 0,
    skid: 0,
    load: 1,
    brake: 0,
    tuck: 0,
    travel: 0,
    stress: 0,
    weight: 1,
    air: 0,
    vertical: 0,
    landing: 0,
    ice: 0,
    balance: 0,
    flex: 0,
  };
}
// Integrate edge angle, available traction, velocity direction and speed
// separately. At high speed the skis can pivot faster than the velocity.
export function glide(m, p, speed, input, dt, depth, terrain = slopeAt(p)) {
  const { gx, gz } = terrain;
  const { sin, cos, abs, hypot } = Math;
  const pitch = -gx * sin(m.yaw) + gz * cos(m.yaw);
  const cross = -gx * cos(m.yaw) - gz * sin(m.yaw);
  const downhill = (gravity * pitch) / hypot(1, pitch);
  // Curvature along the ski line unloads the edges on a convex crest.
  const { curvature = 0, ice = 0 } = terrain;
  m.ice = ice;
  m.landing *= Math.exp(-dt * 7);
  // Height relative to the snow surface, integrating the normal acceleration.
  const lift = -curvature * speed * speed - gravity;
  if (m.air > 0 || (speed > 7 && lift > 2)) {
    m.vertical = Math.min(4.5, m.vertical + lift * dt);
    if (m.air > 1.65) m.vertical = Math.min(0, m.vertical);
    m.air += m.vertical * dt;
    if (m.air <= 0) {
      m.landing = clamp(-m.vertical / 5);
      m.vertical = m.air = 0;
    }
  }
  const grounded = m.air <= 0.015 ? 1 : 0;
  m.weight = follow(
    m.weight,
    clamp(1 + (curvature * speed * speed) / gravity, 0.34, 1.72),
    dt,
    10,
  );
  const normal = (gravity * m.weight) / hypot(1, gx, gz);
  m.brake = follow(m.brake, input.brake, dt, 8);
  m.tuck = follow(m.tuck, input.tuck, dt, 4);
  const response = depth > 0.6 ? 6.9 : 8.8;
  m.rollRate +=
    dt *
    ((input.edge - m.roll) * response * response - 1.7 * response * m.rollRate);
  m.roll = clamp(m.roll + dt * m.rollRate, -1, 1);
  const edge = abs(m.roll);
  m.balance = follow(m.balance, m.roll * 0.82, dt, 6);
  const outside = 0.5 + 0.5 * abs(m.balance);
  m.flex = follow(
    m.flex,
    clamp((m.weight + edge * 0.66) * outside * 0.78) * grounded,
    dt,
    13,
  );
  const radius = 23 - 11.5 * edge + 6 * depth - 3 * m.flex;
  const ideal = (m.roll * speed * speed) / radius;
  const grip =
    grounded *
    (1 - 0.53 * ice) *
    (0.91 + 0.16 * outside) *
    normal *
    (0.59 + 0.67 * edge + 0.17 * depth) *
    (1 - 0.44 * m.brake);
  const demand = ideal - cross * 0.72;
  const lost = clamp((abs(demand) - grip) / Math.max(grip, 1));
  const drift = clamp(cross, -4, 4) * (0.33 - 0.22 * edge);
  const lateral = clamp(ideal, -grip, grip) + drift;
  const pivot = m.roll * clamp(1 - speed / 9) * 1.12;
  m.rate = follow(
    m.rate,
    grounded * (lateral / Math.max(3.6, speed) + pivot),
    dt,
    7 - depth * 2.8,
  );
  m.yaw += dt * m.rate;
  m.slip = follow(
    m.slip,
    m.roll * (lost * 0.37 + 0.095 + 0.14 * m.brake) - cross * 0.009,
    dt,
    7,
  );
  m.skid = follow(
    m.skid,
    clamp(lost * 0.78 + abs(m.rollRate) * 0.046 + m.brake * 0.9),
    dt,
    9,
  );
  m.load = follow(
    m.load,
    hypot(normal, lateral) / gravity + Math.max(0, edge - 0.4) * 0.35,
    dt,
    8,
  );
  const drag = (0.0046 - 0.0021 * m.tuck + 0.0039 * depth) * speed * speed;
  const friction =
    (0.032 + 0.047 * depth) * normal + 0.36 * edge + 0.095 * speed * m.skid;
  const push = clamp((4 - speed) / 3) * (input.assist ? 3.8 : input.tuck * 3.4);
  const accel =
    downhill -
    drag -
    grounded *
      (friction * (1 - 0.48 * ice) +
        m.brake * (7.9 + 1.25 * depth) * (1 - 0.46 * ice) -
        push) -
    m.landing * 0.75;
  speed = clamp(speed + dt * accel, 0, 41);
  const dist = (speed * dt) / hypot(1, pitch);
  m.travel += dist;
  m.stress = Math.max(
    0,
    m.stress + dt * (lost * edge * clamp((speed - 15) / 5) * 1.9 - 0.64),
  );
  return { speed, dist, dir: V(sin(m.yaw), 0, -cos(m.yaw)) };
}
// Auto skis toward successive apexes on the trail. The guide controls
// the same edges and brakes as Manual, with a recovery assist at the margins.
export function advance(m, r, p, d, speed, auto, keys, dt, pace) {
  const walk = r.star && d < r.walk;
  if (walk && auto) {
    d = Math.min(r.walk, d + 1.8 * dt);
    const v = r.dir(d);
    m.yaw = Math.atan2(v.x, -v.z);
    return { d, speed: 1.8, dir: v, pos: r.at(d) };
  }
  const terrain = slopeAt(p),
    dep = snowAt(p.x, p.z);
  terrain.ice = iceAt(p.x, p.z);
  const aheadX = Math.sin(m.yaw) * 3,
    aheadZ = -Math.cos(m.yaw) * 3;
  terrain.curvature =
    (H(p.x + aheadX, p.z + aheadZ) +
      H(p.x - aheadX, p.z - aheadZ) -
      2 * H(p.x, p.z)) /
    9 /
    Math.pow(1 + terrain.gx ** 2 + terrain.gz ** 2, 1.5);
  const offTrail = clamp((gap(p.x, p.z) - 14) / 12);
  const depth = mix(dep, 1, offTrail * 0.72);
  let input = {
    edge: +!!keys.ArrowRight - +!!keys.ArrowLeft,
    brake: +!!keys.ArrowDown,
    tuck: +!!keys.ArrowUp,
    assist: false,
  };
  let axis, centre, width, offset, bend;
  if (auto) {
    axis = r.dir(d);
    centre = r.at(d);
    width = Math.min(r.width(d), r.width(Math.min(d + 9, r.len)));
    offset = axis.x * (p.z - centre.z) - axis.z * (p.x - centre.x);
    const look = clamp(4 + speed * 0.57, 4, 18);
    const target = r.at(d + look),
      ahead = r.dir(d + look);
    bend = clamp(1 - axis.dot(r.dir(d + look * 1.5)));
    const narrow = (r.star && d < r.merge) || (r.home && d > r.turn - 28);
    const phase =
      (d + look) * (r.style?.trees ? 0.145 : r.style?.exposed ? 0.086 : 0.104) +
      0.86 * Math.sin(d * 0.021) +
      0.35 * Math.sin(d * 0.053);
    const arc =
      (0.86 + 0.14 * Math.sin(d * 0.032)) *
      Math.min(4.45, width * 0.26) *
      Math.sin(phase) *
      (1 - bend) *
      clamp((r.len - d) / 22) *
      (narrow ? 0.12 : 1);
    target.x -= ahead.z * arc;
    target.z += ahead.x * arc;
    const error = wrap(Math.atan2(target.x - p.x, p.z - target.z) - m.yaw);
    const grade = (centre.y - r.at(d + 20).y) / 20;
    const limit = narrow
      ? r.home && Math.abs(d - r.turn) < 14
        ? 2.5
        : 4.4
      : pace *
        (r.style?.pace ?? 1) *
        (r.style?.local?.(d + look, 0) ?? 1) *
        clamp(14 + grade * 10, 10, 19) *
        (1 - 0.55 * Math.sqrt(bend)) *
        (1 - 0.14 * depth);
    const slowing = clamp((speed - limit) * 0.27);
    input = {
      edge: clamp(error * 3.55 - m.rate * 0.53, -1, 1),
      brake: slowing,
      tuck: clamp((limit - speed) * 0.22),
      assist: true,
    };
  }
  const prevAir = m.air;
  const out = glide(m, p, speed, input, dt, depth, terrain);
  if (prevAir > 0 && !m.air && !auto)
    m.stress +=
      m.landing * (0.1 + 0.46 * Math.abs(m.slip) + 0.34 * Math.abs(m.roll));
  let { dist, dir } = out;
  speed = out.speed;
  if (auto) {
    // Pole through flat links and local DEM reversals without stopping.
    speed = Math.max(2.35, speed);
    dist = Math.max(dist, dt * 2.15);
    const forward = Math.max(0.52, axis.dot(dir));
    d = Math.min(r.len, d + dist * forward);
    const q = r.at(d),
      next = r.dir(d);
    p.addScaledVector(dir, dist);
    const limit = Math.max(0.58, width * 0.71);
    let side = next.x * (p.z - q.z) - next.z * (p.x - q.x);
    const guard = clamp((Math.abs(side) / limit - 0.56) / 0.44);
    side = clamp(side, -limit, limit);
    p.x = q.x - next.z * side;
    p.z = q.z + next.x * side;
    const angle = Math.atan2(next.x, -next.z);
    m.yaw +=
      wrap(angle - m.yaw) *
      (1 - Math.exp(-dt * (0.28 + guard * 5.8 + bend * 3.4)));
    dir.set(Math.sin(m.yaw), 0, -Math.cos(m.yaw));
  } else p.addScaledVector(dir, dist);
  p.y = H(p.x, p.z);
  return { pos: p, dir, d, speed };
}
