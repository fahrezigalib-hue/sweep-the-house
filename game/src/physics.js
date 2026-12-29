// Sheet geometry and stone physics for Sweep the House.
// Units are metres. x runs hack -> house, y is across the sheet (0 = centre line).
// The signature rule is Ice Memory: sweeping polishes a lane into the ice, and any
// later stone that rides that lane feels less friction. A brushed path is a resource
// you build for your next draw, and a trap if you polish the opponent's line.

export const SHEET = {
  length: 32,
  halfWidth: 2.45,
  hackX: 2,
  hogX: 22.6,
  teeX: 29,
  houseR: 1.83,
  backX: 30.83,
  stoneR: 0.19,
};

export const FRICTION = 0.16; // m/s^2 deceleration on fresh pebble
export const SWEEP_FRICTION = 0.52; // multiplier while sweeping hard
export const TRAIL_FRICTION = 0.8; // multiplier inside a polished lane
export const RESTITUTION = 0.92;

let nextId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0, spin: 0, angle: 0,
    moving: false, out: false, touched: false, thrown: false, hogged: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

export function distToTee(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return !s.out && distToTee(s) <= SHEET.houseR + SHEET.stoneR;
}

function segDist(px, py, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - a.x) * dx + (py - a.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
}

// Is this point riding a polished lane left by earlier sweeping?
export function inTrail(trails, x, y) {
  for (const trail of trails) {
    const pts = trail.points;
    for (let i = 1; i < pts.length; i++) {
      if (segDist(x, y, pts[i - 1], pts[i]) < 0.34) return true;
    }
  }
  return false;
}

/**
 * Advance every stone by dt.
 * opts.sweeping: the moving stone is being swept this step (0..1 strength).
 * opts.sweptId: which stone the sweepers are working on.
 * Returns collision events [{a, b, impact}] for sound and particles.
 */
export function stepPhysics(stones, trails, dt, opts = {}) {
  const events = [];
  const sweep = opts.sweeping || 0;
  for (const s of stones) {
    if (s.out || !s.moving) continue;
    const v = speedOf(s);
    if (v <= 0.001) { s.moving = false; s.vx = 0; s.vy = 0; continue; }
    let friction = FRICTION;
    if (inTrail(trails, s.x, s.y)) friction *= TRAIL_FRICTION;
    const isSwept = sweep > 0 && s.id === opts.sweptId;
    if (isSwept) friction *= 1 - (1 - SWEEP_FRICTION) * sweep;
    // Curl: lateral acceleration from rotation, growing as the stone slows.
    // Sweeping straightens the line as well as lengthening it.
    let curl = s.spin * 0.024 * (1.5 / (v + 0.9));
    if (isSwept) curl *= 1 - 0.72 * sweep;
    const ux = s.vx / v;
    const uy = s.vy / v;
    // Perpendicular to travel; spin +1 curls toward +y at the end of the slide.
    s.vx += (-uy * curl - ux * friction) * dt;
    s.vy += (ux * curl - uy * friction) * dt;
    const nv = speedOf(s);
    if (nv < 0.035 && v < 0.12) {
      s.vx = 0; s.vy = 0; s.moving = false;
    } else {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.angle += s.spin * dt * 1.6;
    }
    if (Math.abs(s.y) > SHEET.halfWidth + SHEET.stoneR) s.out = true;
    if (s.x - SHEET.stoneR > SHEET.backX) s.out = true;
    if (s.x < -0.5) s.out = true;
  }
  // Stone-stone collisions: equal mass, near-elastic, with a whisper of spin transfer.
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.out) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = SHEET.stoneR * 2;
      if (d === 0 || d >= min) continue;
      const nx = dx / d;
      const ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along < 0) {
        const impulse = -(1 + RESTITUTION) * along / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.moving = speedOf(a) > 0.02;
        b.moving = speedOf(b) > 0.02;
        a.touched = true; b.touched = true;
        const spinSwap = (a.spin - b.spin) * 0.18;
        a.spin -= spinSwap; b.spin += spinSwap;
        events.push({ a, b, impact: -along });
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && s.moving);
}

// A stone that stops short of the hog line without touching anything is hogged out.
export function settleStones(stones) {
  for (const s of stones) {
    if (s.out || s.moving) continue;
    if (s.thrown && !s.touched && s.x + SHEET.stoneR < SHEET.hogX) {
      s.out = true;
      s.hogged = true;
    }
  }
}

/**
 * Score an end: the team owning the closest stone to the button scores one for
 * every stone closer than the opponent's best. Returns {team, points} or a blank.
 */
export function scoreEnd(stones) {
  const counting = stones.filter(inHouse)
    .map((s) => ({ team: s.team, d: distToTee(s) }))
    .sort((p, q) => p.d - q.d);
  if (counting.length === 0) return { team: -1, points: 0 };
  const winner = counting[0].team;
  let points = 0;
  for (const c of counting) {
    if (c.team !== winner) break;
    points++;
  }
  return { team: winner, points };
}

export function shotRock(stones) {
  let best = null;
  let bestD = Infinity;
  for (const s of stones) {
    if (!inHouse(s)) continue;
    const d = distToTee(s);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/** Simulate a throw on a clone; used by the aim preview and the AI's shot search. */
export function simulateThrow(stones, trails, team, angle, power, spin, sweepPlan = null) {
  const sim = cloneStones(stones);
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.thrown = true;
  sim.push(stone);
  const path = [{ x: stone.x, y: stone.y }];
  const dt = 1 / 120;
  for (let i = 0; i < 120 * 22; i++) {
    const sweeping = sweepPlan ? sweepPlan(stone, i * dt) : 0;
    stepPhysics(sim, trails, dt, { sweeping, sweptId: stone.id });
    if (i % 10 === 0) path.push({ x: stone.x, y: stone.y });
    if (!anyMoving(sim)) break;
  }
  settleStones(sim);
  path.push({ x: stone.x, y: stone.y });
  return { stones: sim, stone, path };
}

/** Power that carries a fresh stone roughly `distance` metres, before curl and lanes. */
export function powerForDistance(distance) {
  return Math.sqrt(2 * FRICTION * Math.max(1, distance));
}
