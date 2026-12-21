// Simulation weights, not measured resort demographics. Parks have their own mix.
// Cumulative probabilities for novice, intermediate, advanced, then pro.
const mix = {
  1: [0.51, 0.85, 0.98],
  2: [0.12, 0.63, 0.93],
  3: [0.01, 0.18, 0.81],
  4: [0, 0.025, 0.62],
  5: [0.07, 0.37, 0.75],
};
const levels = [
  // Cruise in m/s, turn frequency in rad/m, lateral reach, lean and braking.
  {
    name: "novice",
    speed: 5.7,
    frequency: 0.195,
    reach: 3.85,
    lean: 0.14,
    brake: 0.39,
    reaction: 1.65,
  },
  {
    name: "intermediate",
    speed: 9.5,
    frequency: 0.139,
    reach: 3.2,
    lean: 0.31,
    brake: 0.24,
    reaction: 2.7,
  },
  {
    name: "advanced",
    speed: 13.2,
    frequency: 0.107,
    reach: 3.55,
    lean: 0.46,
    brake: 0.15,
    reaction: 3.9,
  },
  {
    name: "pro",
    speed: 17.4,
    frequency: 0.09,
    reach: 4.25,
    lean: 0.61,
    brake: 0.085,
    reaction: 5.2,
  },
];
export function ability(difficulty, roll) {
  const cutoffs = mix[difficulty] ?? mix[2];
  return levels[cutoffs.filter((x) => roll >= x).length];
}

// A rider sheds speed across the fall line and builds it again on release.
// Use the same arc to aim equipment, vary speed, and weight the outside leg.
export function rideTurn(p, u, width, grade, dt) {
  const skill = p.skill,
    novice = skill === levels[0];
  const frequency = p.turn * (p.board ? 0.86 : 1);
  const phase = u * frequency + p.phase;
  const wobble = novice ? 0.31 : skill === levels[1] ? 0.12 : 0.035;
  const a = phase + wobble * Math.sin(phase * 0.64);
  const wave = Math.sin(a),
    load = wave * wave;
  const reach = Math.min(skill.reach * (p.board ? 1.12 : 1), width * 0.2);
  // On wide pistes leave passing room inside the rider's longest arc.
  p.lane = Math.min(width * 0.55, 4 + reach);
  const limited = Math.min(1, width / 10);
  const pitch = Math.max(-0.16, Math.min(0.24, grade - 0.22));
  const terrain = (1 + pitch * (novice ? -0.7 : 0.48)) * (0.7 + 0.3 * limited);
  const brake = skill.brake * load;
  const target = p.cruise * terrain * (1 - brake) * (p.board ? 0.95 : 1);
  const change =
    (target - p.pace) * (1 - Math.exp(-dt * (target < p.pace ? 2.6 : 1.35)));
  p.pace += Math.max(-5 * dt, Math.min(2.8 * dt, change));
  p.a = a;
  p.lean = -wave * p.side * skill.lean * (0.46 + 0.54 * limited);
  p.wedge = novice && !p.board ? 0.12 + 0.085 * load : 0;
  const skid = novice && p.board ? p.stance * (0.58 + 0.42 * load) : 0;
  const slope =
    reach *
    frequency *
    Math.cos(a) *
    (1 + 0.64 * wobble * Math.cos(phase * 0.64));
  p.heading = -Math.atan(p.side * slope) - skid;
  return wave * reach;
}
