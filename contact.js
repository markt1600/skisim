import * as T from "three";
import {
  H,
  V,
  canvas,
  uniforms,
  clamp,
  mix,
  mobile,
  snowAt,
  snowRelief,
} from "./mountain";

// The green channel carries raised snow, red carries compressed grooves.
// Keep the strokes in world coordinates so turning back reveals the same lines.
const sheet = canvas(512),
  texture = new T.CanvasTexture(sheet.canvas);
texture.generateMipmaps = false;
texture.minFilter = T.LinearFilter;
uniforms.wake.value = texture;
const centre = uniforms.wakeOrigin.value;
let samples = [],
  previous = null;
const scale = 512 / 24;
function stroke(a, b) {
  for (const s of [-1, 1]) {
    const pressure = (1 - s * b.balance * 0.32) * (1 - 0.6 * b.ice);
    const offset = s * (0.22 + 0.045 * b.slide);
    sheet.beginPath();
    sheet.moveTo(a.x - offset * a.dz, a.z + offset * a.dx);
    sheet.lineTo(b.x - offset * b.dz, b.z + offset * b.dx);
    sheet.strokeStyle =
      "rgb(0," +
      Math.round((55 + 100 * b.powder + 43 * b.slide) * pressure) +
      ",0)";
    sheet.lineWidth = 0.16 + b.powder * 0.13 + b.slide * 0.12;
    sheet.stroke();
    sheet.lineWidth = 0.085 + 0.079 * b.powder + b.slide * 0.12;
    sheet.strokeStyle =
      "rgb(" +
      Math.round(Math.min(255, (120 + 110 * b.powder) * pressure)) +
      ",0,0)";
    sheet.stroke();
  }
}
function recenter(p) {
  centre.set(Math.round(p.x), Math.round(p.z));
  sheet.setTransform(1, 0, 0, 1, 0, 0);
  sheet.fillStyle = "black";
  sheet.fillRect(0, 0, 512, 512);
  sheet.setTransform(
    scale,
    0,
    0,
    -scale,
    256 - scale * centre.x,
    256 + scale * centre.y,
  );
  sheet.lineCap = "round";
  for (let i = 1; i < samples.length; i++) {
    const q = samples[i];
    if (
      q.join &&
      Math.abs(q.x - centre.x) < 14 &&
      Math.abs(q.z - centre.y) < 14
    )
      stroke(samples[i - 1], q);
  }
  texture.needsUpdate = true;
}
export function clearLines() {
  samples = [];
  previous = null;
  centre.set(1e6, 1e6);
}
export const contact = {
  leftPitch: 0,
  rightPitch: 0,
  chatter: 0,
  landing: 0,
  air: 0,
  ice: 0,
  height: 0,
  roll: 0,
  pitch: 0,
  shock: 0,
  slide: 0,
  depth: 0,
  compression: 0,
  brake: 0,
};
let travel = 0,
  previousHeight = 0;
export function contactAt(p, v, speed, lean, brake, dt, reset, active, motion) {
  const c = contact;
  if (!active) {
    previous = null;
    Object.keys(c).forEach((k) => (c[k] = 0));
    uniforms.skier.value.set(1e6, 1e6);
    return;
  }
  if (reset) previous = null;
  c.air = motion.air;
  c.ice = motion.ice;
  c.landing = motion.landing;
  const depth = snowAt(p.x, p.z);
  const sample = (forward, side) => {
    let x = p.x + v.x * forward - v.z * side,
      z = p.z + v.z * forward + v.x * side;
    return H(x, z) + snowRelief(x, z);
  };
  let front = sample(0.78, 0),
    back = sample(-0.78, 0),
    left = sample(0, -0.23),
    right = sample(0, 0.23);
  const h = (left + right) * 0.38 + (front + back) * 0.12 - p.y;
  const k = reset ? 1 : 1 - Math.exp(-dt * 16);
  c.depth = depth;
  c.leftPitch = mix(
    c.leftPitch ?? 0,
    Math.atan2(sample(0.76, -0.23) - sample(-0.76, -0.23), 1.52),
    k,
  );
  c.rightPitch = mix(
    c.rightPitch ?? 0,
    Math.atan2(sample(0.76, 0.23) - sample(-0.76, 0.23), 1.52),
    k,
  );
  c.brake = mix(c.brake, brake, k);
  c.slide = clamp(c.brake * 0.9 + (Math.abs(lean) * speed) / 32);
  c.pitch = mix(c.pitch, Math.atan2(front - back, 1.56), k);
  c.roll = mix(c.roll, Math.atan2(right - left, 0.46), k);
  c.height = mix(c.height, h, k);
  const shock = reset
    ? 0
    : clamp(
        Math.abs(h - previousHeight) * 13 +
          Math.abs(front + back - left - right) * 2,
      );
  c.shock = mix(c.shock, shock, k);
  previousHeight = h;
  c.compression = mix(
    c.compression,
    clamp(
      (0.15 * speed) / 15 +
        Math.abs(lean) * 0.32 +
        shock * 0.48 +
        c.brake * 0.24 +
        motion.landing * 0.48,
    ),
    k,
  );
  travel += speed * dt;
  c.chatter =
    Math.sin(travel * 4.7) *
    Math.sin(travel * 2.39) *
    Math.min(1, speed / 15) *
    (0.0025 + 0.009 * c.slide + 0.006 * shock);
  uniforms.skier.value.set(p.x, p.z);
  const g = (H(p.x + 1.22, p.z - 1) - H(p.x - 1.22, p.z + 1)) * 0.5;
  uniforms.pose.value.set(
    v.x,
    v.z,
    lean,
    clamp(1 / (1 + g), 0.45, 2.6) * (1 - 0.14 * c.compression),
  );
  if (Math.max(Math.abs(centre.x - p.x), Math.abs(centre.y - p.z)) > 6)
    recenter(p);
  if (motion.air > 0.025) {
    previous = null;
    return;
  }
  let move = previous ? Math.hypot(p.x - previous.x, p.z - previous.z) : 0;
  if (previous && move < (mobile ? 0.28 : 0.13)) return;
  const q = {
    x: p.x,
    z: p.z,
    dx: v.x,
    dz: v.z,
    slide: c.slide,
    powder: depth,
    balance: motion.balance,
    ice: motion.ice,
    join: !!previous && move < 12,
  };
  if (q.join) {
    stroke(previous, q);
    texture.needsUpdate = true;
  }
  samples.push(q);
  previous = q;
  if (samples.length > 65000) samples.splice(0, 2000);
}
