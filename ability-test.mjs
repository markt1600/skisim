import assert from "node:assert/strict";
import { ability, rideTurn } from "./ability.js";

const samples = [1, 2, 3, 4, 5].map((d) =>
  Array.from({ length: 1000 }, (_, i) => ability(d, (i + 0.5) / 1000)),
);
const count = (d, name) => samples[d - 1].filter((s) => s.name === name).length;
for (let d = 1; d < 4; d++) {
  assert(count(d, "novice") > count(d + 1, "novice"));
  assert(count(d, "pro") < count(d + 1, "pro"));
}
assert.equal(count(4, "novice"), 0);
assert(count(5, "intermediate") > 0 && count(5, "pro") > 0);
function simulate(skill, board, width = 20, grade = 0.22) {
  const p = {
    skill,
    board,
    phase: 0,
    turn: skill.frequency,
    cruise: skill.speed,
    pace: skill.speed,
    side: 1,
    stance: 1,
  };
  let u = 0,
    lean = 0,
    wedge = 0,
    min = Infinity,
    max = 0,
    heading = 0;
  for (let i = 0; i < 800; i++) {
    const offset = rideTurn(p, u, width, grade, 0.025);
    assert(Math.abs(offset) <= width * 0.29 && p.pace > 0);
    u += p.pace * 0.025;
    lean = Math.max(lean, Math.abs(p.lean));
    wedge = Math.max(wedge, p.wedge);
    heading = Math.max(heading, Math.abs(p.heading));
    min = Math.min(min, p.pace);
    max = Math.max(max, p.pace);
  }
  return { u, lean, wedge, heading, variation: (max - min) / max };
}
for (const board of [true, false]) {
  const profiles = [...new Set(samples[0])];
  const results = profiles.map((s) => simulate(s, board));
  for (let i = 1; i < results.length; i++) {
    assert(results[i].u > results[i - 1].u);
    assert(results[i].lean > results[i - 1].lean);
    assert(results[i].wedge === 0);
  }
  assert(board ? results[0].heading > 1 : results[0].wedge > 0.1);
  assert(results[0].variation > results[3].variation);
  assert(simulate(profiles[3], board, 4).u < results[3].u);
  assert(simulate(profiles[0], board, 20, 0.47).u < results[0].u);
}
console.log(
  "Ability mix, stance, speed, turn loading and terrain response passed",
);
