let ctx,
  master,
  channels = [],
  echo;
export let enabled = false;
export function toggle() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    let comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    let ir = ctx.createBuffer(2, ctx.sampleRate * 1.5, ctx.sampleRate);
    for (let j = 0; j < 2; j++) {
      let a = ir.getChannelData(j);
      for (let i = 0; i < a.length; i++)
        a[i] =
          (Math.random() * 2 - 1) *
          Math.exp((-i / a.length) * 6) *
          (i > 2600 ? 1 : 0);
    }
    echo = ctx.createConvolver();
    echo.buffer = ir;
    let wet = ctx.createGain();
    wet.gain.value = 0.18;
    echo.connect(wet).connect(master);
    for (let i = 0; i < 7; i++) {
      let buf = ctx.createBuffer(
          1,
          ctx.sampleRate * (5 + i * 0.37),
          ctx.sampleRate,
        ),
        a = buf.getChannelData(0);
      for (let j = 0; j < a.length; j++)
        a[j] =
          (Math.random() * 2 - 1) *
          (0.8 + 0.12 * Math.sin(j / 701) + 0.08 * Math.cos(j / 1781));
      let src = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain(),
        p = ctx.createStereoPanner();
      g.gain.value = 0;
      src.buffer = buf;
      src.loop = true;
      f.type = i < 2 ? "lowpass" : "bandpass";
      f.Q.value = i === 5 ? 8 : 0.68;
      p.pan.value = [-0.55, 0.55, -0.74, 0.74, 0, 0, 0][i];
      src.connect(f).connect(g).connect(p).connect(master);
      p.connect(echo);
      src.start();
      channels.push({ src, g, f, p });
    }
  }
  ctx.resume();
  enabled = !enabled;
  master.gain.setTargetAtTime(enabled ? 0.68 : 0, ctx.currentTime, 0.08);
}
export function impact(freq = 80, volume = 0.7, duration = 0.35) {
  if (!enabled) return;
  let o = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime;
  o.type = "triangle";
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(freq * 0.32, t + duration);
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + duration);
  o.connect(g);
  g.connect(master);
  g.connect(echo);
  o.start();
  o.stop(t + duration);
}
let step = -1,
  lastLanding = 0;
export function sound(
  t,
  speed,
  turn,
  rough,
  ride,
  walk,
  paused,
  contact,
  d,
  storm,
  height,
) {
  if (!ctx) return;
  let v = Math.min(1.35, speed / 18),
    u = Math.min(1.25, Math.abs(turn) + contact.brake * 0.82),
    x = ctx.currentTime;
  const grip = contact.air > 0.025 ? 0 : 1,
    ice = contact.ice || 0;
  const wind =
    (0.025 + storm * 0.12 + Math.max(0, height - 1350) * 0.000074) *
    (1 + 0.34 * Math.sin(0.88 * t) + 0.16 * Math.cos(2.51 * t));
  const tower = ride
    ? Math.min(...ride.spans.map((s) => Math.abs(s - d)))
    : Infinity;
  const roller = Math.max(0, 1 - tower / 6);
  const flex = contact.shock,
    powder = contact.depth;
  function channel(i, g, hz, rate = 1) {
    let a = channels[i];
    a.g.gain.setTargetAtTime(paused ? 0 : g, x, 0.08);
    a.f.frequency.setTargetAtTime(hz, x, 0.07);
    a.src.playbackRate.setTargetAtTime(rate, x, 0.1);
  }
  for (let i = 0; i < 2; i++) {
    let side = i ? 1 : -1;
    channel(
      i,
      (wind + 0.045 + 0.6 * v * v) * (0.92 + Math.sin(t * 2 + i) * 0.08),
      160 + v * 410 + side * turn * 60,
      0.7 + v * 0.4,
    );
    channel(
      i + 2,
      ride || walk
        ? 0
        : grip *
            (0.065 + ice * 0.052 + rough * 0.084 + u * 0.13) *
            v *
            (1 - side * turn * 0.5),
      (1200 + ice * 1450 + v * 1800 - rough * 900) * (1 - 0.22 * powder) +
        flex * 740,
      0.55 + 0.7 * v,
    );
  }
  channel(
    4,
    ride
      ? 0
      : walk
        ? 0.25 * Math.pow(Math.max(0, Math.cos(t * 11)), 4)
        : grip * 0.32 * v * (0.55 + rough + u + flex * 1.5),
    350 + 230 * v,
  );
  channel(
    5,
    ride ? 0.16 + roller * 0.39 : 0.012 * v,
    ride ? 124 + roller * 29 + Math.sin(t * 4) * 3 : 660 + v * 310,
  );
  channel(
    6,
    ride || walk
      ? 0
      : grip *
          (ice * (0.027 + u * 0.18) + u * u * 0.085 + flex * 0.055) *
          v *
          (1 - 0.69 * powder),
    3500 + 1250 * u + flex * 1300,
  );
  const landing = contact.landing || 0;
  if (!paused && landing > 0.24 && landing > lastLanding + 0.12)
    impact(98, 0.22 * landing, 0.24);
  lastLanding = landing;
  channels[6].p.pan.setTargetAtTime(-0.7 * turn, x, 0.06);
  let k = ride ? Math.floor(d / 0.76) : Math.floor(t * (walk ? 1.75 : 0));
  if (!paused && k !== step && (walk || roller > 0))
    impact(walk ? 155 : 92, walk ? 0.095 : 0.11 * roller, 0.19);
  step = k;
}

// A short band-limited swish, panned to the overtaking side.
export function passing(side, relative) {
  if (!ctx || !enabled) return;
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    vol = ctx.createGain(),
    pan = ctx.createStereoPanner();
  const t = ctx.currentTime,
    duration = Math.min(1.55, 7 / relative);
  src.buffer = channels[3].src.buffer;
  filter.type = "bandpass";
  filter.Q.value = 0.52;
  filter.frequency.setValueAtTime(2500, t);
  filter.frequency.exponentialRampToValueAtTime(580, t + duration);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(
    Math.min(0.36, 0.035 * relative),
    t + duration * 0.32,
  );
  vol.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  pan.pan.value = side * 0.76;
  src.connect(filter).connect(vol).connect(pan).connect(master);
  pan.connect(echo);
  src.start(t);
  src.stop(t + duration);
}
