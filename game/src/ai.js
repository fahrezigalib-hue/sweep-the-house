// The CPU skip. It does not follow a script: it builds a menu of real curling shots
// (draw, guard, takeout, freeze, come-around), plays each one forward on a physics
// clone, grades the resulting house, and throws the best. Difficulty is execution
// error, which shrinks every end, so late ends feel like a skip who has read the ice.

import {
  SHEET, simulateThrow, scoreEnd, distToTee, inHouse, shotRock, powerForDistance,
} from './physics.js';

function gradeBoard(stones, me) {
  const foe = 1 - me;
  const result = scoreEnd(stones);
  let grade = 0;
  if (result.team === me) grade += result.points * 3.2;
  else if (result.team === foe) grade -= result.points * 3.4;
  const shot = shotRock(stones);
  if (shot) grade += shot.team === me ? 1.1 : -1.1;
  for (const s of stones) {
    if (s.out) continue;
    const d = distToTee(s);
    if (inHouse(s)) {
      // Stones near the button and stones behind cover are worth more than the count.
      grade += (s.team === me ? 1 : -1) * Math.max(0, 1.6 - d) * 0.55;
    } else if (s.x > SHEET.hogX && s.x < SHEET.teeX - SHEET.houseR && Math.abs(s.y) < 1.5) {
      // A guard only matters if it actually covers something of yours.
      const covers = stones.some((o) => o !== s && !o.out && o.team === s.team
        && inHouse(o) && Math.abs(o.y - s.y) < 0.55);
      grade += (s.team === me ? 1 : -1) * (covers ? 0.85 : 0.22);
    }
  }
  return grade;
}

// Aim at a target point, compensating for curl by simulating and correcting the line.
function aimAt(stones, trails, me, tx, ty, power, spin) {
  let angle = Math.atan2(ty, tx - SHEET.hackX);
  for (let i = 0; i < 3; i++) {
    const sim = simulateThrow(stones, trails, me, angle, power, spin);
    const err = ty - sim.stone.y;
    if (Math.abs(err) < 0.03) break;
    angle += err / Math.max(8, tx - SHEET.hackX);
  }
  return angle;
}

function candidates(state, me) {
  const { stones, trails } = state;
  const foe = 1 - me;
  const list = [];
  const add = (kind, angle, power, spin, note) => list.push({ kind, angle, power, spin, note });
  const drawPower = (tx) => powerForDistance(tx - SHEET.hackX) * 1.0;

  // Draws: button, front of the house, back of the house, either side of centre.
  for (const [tx, ty] of [[SHEET.teeX, 0], [SHEET.teeX - 0.9, 0.35], [SHEET.teeX - 0.9, -0.35],
    [SHEET.teeX + 0.8, 0.3], [SHEET.teeX + 0.8, -0.3], [SHEET.teeX - 0.2, 0.95], [SHEET.teeX - 0.2, -0.95]]) {
    for (const spin of [1, -1]) {
      add('draw', aimAt(stones, trails, me, tx, ty, drawPower(tx), spin), drawPower(tx), spin,
        'draws to the house');
    }
  }
  // Guards: centre and corner, protecting the shot rock or the draw lane.
  const shot = shotRock(stones);
  const guardSpots = [[25.6, 0], [26.3, 0.85], [26.3, -0.85], [24.9, 0.4], [24.9, -0.4]];
  if (shot && shot.team === me) guardSpots.push([shot.x - 3.4, shot.y]);
  for (const [tx, ty] of guardSpots) {
    for (const spin of [1, -1]) {
      add('guard', aimAt(stones, trails, me, tx, ty, drawPower(tx), spin), drawPower(tx), spin,
        'puts up a guard');
    }
  }
  // Takeouts and freezes on every opponent stone that matters.
  for (const target of stones) {
    if (target.out || target.team !== foe) continue;
    const d = distToTee(target);
    if (!inHouse(target) && !(target.x > SHEET.hogX && Math.abs(target.y) < 1.4)) continue;
    for (const weight of [1.28, 1.45]) {
      const power = powerForDistance(target.x - SHEET.hackX) * weight;
      for (const spin of [1, -1]) {
        add('takeout', aimAt(stones, trails, me, target.x, target.y, power, spin), power, spin,
          d < 0.8 ? 'peels the shot rock' : 'takes out a counter');
      }
    }
    if (inHouse(target) && d < 1.4) {
      const tx = target.x - 0.42;
      const power = drawPower(tx) * 1.01;
      for (const spin of [1, -1]) {
        add('freeze', aimAt(stones, trails, me, tx, target.y, power, spin), power, spin,
          'freezes onto the shot rock');
      }
    }
  }
  return list;
}

/**
 * Pick the CPU's throw. `skill` 0..1 (rises each end); `rng` is a seeded generator.
 * Late in an end with hammer the skip plays for two; without hammer it plays to steal
 * or blank, which the board grade already rewards through the count.
 */
export function chooseShot(state, me, skill, rng) {
  const menu = candidates(state, me);
  let best = null;
  let bestGrade = -Infinity;
  for (const cand of menu) {
    const sim = simulateThrow(state.stones, state.trails, me, cand.angle, cand.power, cand.spin);
    let grade = gradeBoard(sim.stones, me);
    if (sim.stone.hogged || sim.stone.out) grade -= 1.6;
    // Small taste for variety so identical boards do not always draw the same shot.
    grade += rng() * 0.12;
    if (grade > bestGrade) { bestGrade = grade; best = cand; }
  }
  const angleError = (rng() * 2 - 1) * (0.0065 - skill * 0.0045);
  const powerError = (rng() * 2 - 1) * (0.085 - skill * 0.055);
  return {
    kind: best.kind,
    note: best.note,
    angle: best.angle + angleError,
    power: Math.max(1.4, best.power + powerError),
    spin: best.spin,
  };
}
