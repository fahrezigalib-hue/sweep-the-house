// Sweep the House: match and challenge flow, input, sweeping, and screenshot staging.
// A 4-end match against a searching AI skip, plus six one-shot challenges. The hook is
// Ice Memory: swept lanes stay polished all end and later stones ride them faster.

import {
  SHEET, makeStone, stepPhysics, anyMoving, settleStones, scoreEnd, shotRock,
  simulateThrow, powerForDistance, distToTee, inHouse, speedOf,
} from './physics.js';
import { chooseShot } from './ai.js';
import { draw, VIEW, toWorld, getButtons, TEAM } from './render.js';
import { unlockAudio, setMuted, slideLevel, clack, chime, releaseThump } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed') || 0);
let rngState = (seedParam || (Date.now() % 2147483647)) >>> 0;
function rng() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

const CHALLENGES = [
  {
    name: 'Draw to the Button', goal: 'Finish closest to the button (2 stones)',
    stones: 2, setup: [],
    evaluate: (st) => {
      const mine = st.stones.filter((s) => s.team === 0 && !s.out);
      const d = mine.length ? Math.min(...mine.map(distToTee)) : 99;
      return { stars: d <= 0.28 ? 3 : d <= 0.65 ? 2 : d <= 1.25 ? 1 : 0,
        line: `Closest stone: ${d === 99 ? 'none in play' : d.toFixed(2) + ' m from the button'}` };
    },
  },
  {
    name: 'Guard the Shot Rock', goal: 'Cover your shot rock with a guard (1 stone)',
    stones: 1,
    setup: [{ team: 0, x: SHEET.teeX + 0.15, y: 0.1 }, { team: 1, x: SHEET.teeX - 1.05, y: 0.95 }],
    evaluate: (st) => {
      const thrown = st.stones.find((s) => st.thrownIds.includes(s.id));
      const shot = shotRock(st.stones);
      const guarding = thrown && !thrown.out && thrown.x > SHEET.hogX
        && thrown.x < SHEET.teeX - SHEET.houseR && Math.abs(thrown.y - 0.1) < 0.55;
      const inFront = thrown && !thrown.out && thrown.x > SHEET.hogX && thrown.x < SHEET.teeX;
      return { stars: guarding && shot && shot.team === 0 ? 3 : guarding ? 2 : inFront ? 1 : 0,
        line: guarding ? 'The guard covers the draw lane.' : 'The lane to your shot rock is open.' };
    },
  },
  {
    name: 'Double Takeout', goal: 'Remove both yellow counters (1 stone)',
    stones: 1,
    setup: [{ team: 1, x: SHEET.teeX - 0.35, y: 0.4 }, { team: 1, x: SHEET.teeX + 0.55, y: -0.35 }],
    evaluate: (st) => {
      const removed = st.challengeMeta.foeIds.filter((id) => {
        const s = st.stones.find((o) => o.id === id);
        return !s || s.out || !inHouse(s);
      }).length;
      const shooter = st.stones.find((s) => st.thrownIds.includes(s.id));
      const stays = shooter && inHouse(shooter);
      return { stars: removed === 2 && stays ? 3 : removed === 2 ? 2 : removed === 1 ? 1 : 0,
        line: `${removed} of 2 counters removed${stays ? ', shooter stays in the house' : ''}.` };
    },
  },
  {
    name: 'Freeze on the Shot', goal: 'Stop touching the yellow shot rock (1 stone)',
    stones: 1,
    setup: [{ team: 1, x: SHEET.teeX - 0.1, y: 0 }],
    evaluate: (st) => {
      const thrown = st.stones.find((s) => st.thrownIds.includes(s.id));
      const foe = st.stones.find((s) => s.id === st.challengeMeta.foeIds[0]);
      if (!thrown || thrown.out || !foe) return { stars: 0, line: 'Your stone left play.' };
      const gap = Math.hypot(thrown.x - foe.x, thrown.y - foe.y) - SHEET.stoneR * 2;
      return { stars: gap <= 0.09 && inHouse(thrown) ? 3 : gap <= 0.4 ? 2 : inHouse(thrown) ? 1 : 0,
        line: `Gap to the shot rock: ${Math.max(0, gap).toFixed(2)} m.` };
    },
  },
  {
    name: 'Come Around the Guard', goal: 'Curl behind the guard into the house (2 stones)',
    stones: 2,
    setup: [{ team: 1, x: 26.35, y: 0 }, { team: 1, x: SHEET.teeX + 0.75, y: 0.85 }],
    evaluate: (st) => {
      const mine = st.stones.filter((s) => s.team === 0 && !s.out);
      const shot = shotRock(st.stones);
      const behind = mine.some((s) => inHouse(s) && s.x > 27.1);
      const inPlay = mine.some((s) => s.x > SHEET.hogX);
      return { stars: shot && shot.team === 0 && behind ? 3 : behind ? 2 : inPlay ? 1 : 0,
        line: behind ? 'You are tucked behind the guard.' : 'The guard still owns the centre.' };
    },
  },
  {
    name: 'Hammer Hero', goal: 'Yellow counts two. Score two or more (1 stone)',
    stones: 1,
    setup: [
      { team: 1, x: SHEET.teeX - 0.2, y: 0.3 }, { team: 1, x: SHEET.teeX + 0.45, y: -0.4 },
      { team: 0, x: SHEET.teeX + 1.05, y: 0.95 },
    ],
    evaluate: (st) => {
      const result = scoreEnd(st.stones);
      const mine = result.team === 0 ? result.points : 0;
      const shot = shotRock(st.stones);
      return { stars: mine >= 2 ? 3 : mine === 1 ? 2 : shot && shot.team === 0 ? 1 : 0,
        line: mine ? `You score ${mine} with the hammer.` : 'Yellow holds the house.' };
    },
  },
];

function loadStars() {
  try {
    const raw = localStorage.getItem('sweep-the-house-stars');
    const parsed = raw ? JSON.parse(raw) : [];
    return CHALLENGES.map((_, i) => Math.min(3, parsed[i] || 0));
  } catch { return CHALLENGES.map(() => 0); }
}
function saveStars() {
  try { localStorage.setItem('sweep-the-house-stars', JSON.stringify(state.stars)); } catch { /* private mode */ }
}

const state = {
  screen: 'menu', mode: 'match', phase: 'aim',
  stones: [], trails: [], particles: [],
  end: 1, endsTotal: 4, stonesPerEnd: 6,
  score: [0, 0], endScores: [null, null, null, null],
  hammer: 0, turnTeam: 0, stonesLeft: [6, 6],
  aim: { tx: SHEET.teeX, ty: 0, angle: 0, power: 3, spin: 1, powerOffset: 0 },
  previewPath: [], previewKey: '',
  stamina: 1, heat: 0, sweepingNow: false,
  movingStone: null, currentTrail: null, aiPlan: null,
  timer: 0, time: 0, paused: false, help: false, muted: false,
  message: 'Welcome to the sheet', subMessage: '',
  overlayTitle: '', overlayLines: [],
  mouse: { x: 640, y: 400, down: false, scrub: 0, lastX: 640, lastY: 400, lastT: 0 },
  keys: new Set(),
  challengeIndex: 0, challengeName: '', challengeGoal: '',
  challengeDefs: CHALLENGES, challengeMeta: { foeIds: [] }, thrownIds: [],
  stars: loadStars(),
};

function setMessage(message, sub = '') {
  state.message = message;
  state.subMessage = sub;
  statusEl.textContent = `${message}. ${sub}`;
}

function resetAim() {
  state.aim.tx = SHEET.teeX;
  state.aim.ty = 0;
  state.aim.spin = 1;
  state.aim.powerOffset = 0;
  state.previewKey = '';
  updateAim();
}

function updateAim() {
  const dx = state.aim.tx - SHEET.hackX;
  const dy = state.aim.ty;
  state.aim.angle = Math.atan2(dy, dx);
  const base = powerForDistance(Math.hypot(dx, dy)) * 1.0;
  state.aim.power = Math.max(1.5, Math.min(5.4, base + state.aim.powerOffset));
  const key = [state.aim.angle.toFixed(4), state.aim.power.toFixed(3), state.aim.spin,
    state.stones.length, state.trails.length].join('|');
  if (key !== state.previewKey && state.phase === 'aim' && state.turnTeam === 0) {
    state.previewKey = key;
    state.previewPath = simulateThrow(state.stones, state.trails, 0,
      state.aim.angle, state.aim.power, state.aim.spin).path;
  }
}

function startMatch() {
  state.mode = 'match';
  state.screen = 'play';
  state.score = [0, 0];
  state.endScores = [null, null, null, null];
  state.end = 1;
  state.hammer = 0;
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.trails = [];
  state.particles = [];
  state.thrownIds = [];
  state.stonesPerEnd = 6;
  state.stonesLeft = [6, 6];
  state.turnTeam = 1 - state.hammer;
  state.stamina = 1;
  state.heat = 0;
  beginTurn();
}

function startChallenge(index) {
  const def = CHALLENGES[index];
  state.mode = 'challenge';
  state.screen = 'play';
  state.challengeIndex = index;
  state.challengeName = def.name;
  state.challengeGoal = def.goal;
  state.end = 1;
  state.hammer = 0;
  state.score = [0, 0];
  state.endScores = [null, null, null, null];
  state.stones = def.setup.map((s) => makeStone(s.team, s.x, s.y));
  state.challengeMeta = { foeIds: state.stones.filter((s) => s.team === 1).map((s) => s.id) };
  state.trails = [];
  state.particles = [];
  state.thrownIds = [];
  state.stonesPerEnd = def.stones;
  state.stonesLeft = [def.stones, 0];
  state.turnTeam = 0;
  state.stamina = 1;
  state.heat = 0;
  beginTurn();
}

function beginTurn() {
  state.movingStone = null;
  state.currentTrail = null;
  state.sweepingNow = false;
  if (state.mode === 'challenge') {
    if (state.stonesLeft[0] <= 0) return finishChallenge();
    state.phase = 'aim';
    resetAim();
    setMessage(`${state.challengeName}: your stone`,
      `${state.challengeGoal}. ${state.stonesLeft[0]} stone${state.stonesLeft[0] > 1 ? 's' : ''} left.`);
    return;
  }
  if (state.stonesLeft[0] <= 0 && state.stonesLeft[1] <= 0) return finishEnd();
  if (state.stonesLeft[state.turnTeam] <= 0) state.turnTeam = 1 - state.turnTeam;
  const hammerNote = state.stonesLeft[state.hammer] === 1
    && state.stonesLeft[1 - state.hammer] === 0 ? ' This is the hammer stone.' : '';
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    resetAim();
    setMessage(`End ${state.end}: your throw`,
      `Aim at the house, pick spin, throw, then sweep.${hammerNote}`);
  } else {
    state.phase = 'aiWait';
    state.timer = 0.85;
    setMessage(`End ${state.end}: CPU is reading the ice`,
      `The skip is weighing draw, guard, takeout and freeze.${hammerNote}`);
  }
}

function throwStone(team, angle, power, spin, note) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.vx = Math.cos(angle) * power;
  stone.vy = Math.sin(angle) * power;
  stone.spin = spin;
  stone.moving = true;
  stone.thrown = true;
  state.stones.push(stone);
  state.thrownIds.push(stone.id);
  state.stonesLeft[team]--;
  state.movingStone = stone;
  state.currentTrail = { team, points: [] };
  state.phase = 'sliding';
  state.stamina = Math.min(1, state.stamina + 0.55);
  releaseThump();
  if (team === 0) {
    setMessage('Stone away: sweep it home',
      'Hold SPACE or mouse, or scrub the mouse, to polish a lane and straighten the curl.');
  } else {
    setMessage(`CPU ${note || 'throws'}`, 'Watch the lane it polishes. It stays slick for you too.');
  }
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const row = [0, 0];
  if (result.team >= 0) {
    row[result.team] = result.points;
    state.score[result.team] += result.points;
  }
  state.endScores[state.end - 1] = row;
  const blank = result.team < 0;
  const nextHammer = blank ? state.hammer : 1 - result.team;
  chime(result.team === 0);
  if (state.end >= state.endsTotal) {
    state.phase = 'matchOver';
    const [you, cpu] = state.score;
    state.overlayTitle = you > cpu ? 'YOU WIN THE MATCH' : you < cpu ? 'CPU WINS THE MATCH' : 'MATCH TIED';
    state.overlayLines = [
      `Final score: YOU ${you} — ${cpu} CPU`,
      you > cpu ? 'The house is yours. The ice remembers.' : 'Rematch? The lanes are fresh again.',
      '',
    ];
    setMessage('Match over', `Final score YOU ${you}, CPU ${cpu}.`);
  } else {
    state.phase = 'endSummary';
    state.overlayTitle = blank ? `END ${state.end}: BLANKED`
      : `END ${state.end}: ${TEAM[result.team].name} SCORE${result.team === 0 ? '' : 'S'} ${result.points}`;
    state.overlayLines = [
      `Match score: YOU ${state.score[0]} — ${state.score[1]} CPU`,
      blank ? 'No counters. Hammer stays put.' : `Hammer passes to ${TEAM[nextHammer].name}.`,
      `End ${state.end + 1}: the CPU skip reads the ice a little better.`,
    ];
    setMessage(state.overlayTitle, 'Press Enter or click for the next end.');
  }
  state.hammer = nextHammer;
}

function finishChallenge() {
  const def = CHALLENGES[state.challengeIndex];
  const { stars, line } = def.evaluate(state);
  state.stars[state.challengeIndex] = Math.max(state.stars[state.challengeIndex], stars);
  saveStars();
  chime(stars >= 2);
  state.phase = 'challengeDone';
  state.overlayTitle = stars ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}  ${def.name}` : def.name;
  state.overlayLines = [line, stars === 3 ? 'A skip would sign that shot.' : 'Retry it, or pick another challenge.', ''];
  setMessage(`${def.name}: ${stars} of 3 stars`, line);
}

function afterSettle() {
  const thrown = state.movingStone;
  if (thrown && thrown.hogged) setMessage('Hogged out', 'It stopped before the hog line without touching a stone.');
  else if (thrown && thrown.out) setMessage('Through the house', 'That stone is out of play.');
  else {
    const shot = shotRock(state.stones);
    if (shot) setMessage(`${TEAM[shot.team].name} hold${shot.team === 0 ? '' : 's'} shot rock`,
      `${distToTee(shot).toFixed(2)} m from the button.`);
    else setMessage('House is empty', 'No counters yet. The draw is on.');
  }
  state.turnTeam = 1 - state.turnTeam;
  state.phase = 'settleWait';
  state.timer = 0.75;
}

function spawnParticles(x, y, count, spread = 0.5) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x, y,
      vx: (rng() - 0.7) * spread, vy: (rng() - 0.5) * spread * 1.6,
      life: 0.5 + rng() * 0.6, size: 1 + rng() * 2.4,
    });
  }
  if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
}

function playerSweeping() {
  return state.keys.has(' ') || state.mouse.down || state.mouse.scrub > 900;
}

function update(dt) {
  state.time += dt;
  state.mouse.scrub *= Math.pow(0.02, dt);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.phase === 'aiWait') {
    state.timer -= dt;
    if (state.timer <= 0) {
      const skill = Math.min(0.92, 0.22 + state.end * 0.17);
      const plan = chooseShot(state, 1, skill, rng);
      state.aiPlan = plan;
      throwStone(1, plan.angle, plan.power, plan.spin, plan.note);
    }
    return;
  }
  if (state.phase === 'settleWait') {
    state.timer -= dt;
    if (state.timer <= 0) beginTurn();
    return;
  }
  if (state.phase !== 'sliding') {
    slideLevel(0, false);
    state.heat = Math.max(0, state.heat - dt * 0.25);
    return;
  }

  const stone = state.movingStone;
  let wantSweep = false;
  if (stone && !stone.out) {
    if (stone.team === 0) wantSweep = playerSweeping();
    else if (state.aiPlan && ['draw', 'guard', 'freeze'].includes(state.aiPlan.kind)) {
      // The CPU sweeps when the stone looks light for its target.
      wantSweep = stone.x > 15 && speedOf(stone) < 1.75 && stone.x < SHEET.teeX;
    }
  }
  const strength = wantSweep && state.stamina > 0.02
    ? (state.heat > 0.85 ? 0.3 : 1) : 0;
  state.sweepingNow = strength > 0;
  if (state.sweepingNow) {
    state.stamina = Math.max(0, state.stamina - dt * 0.13);
    state.heat = Math.min(1, state.heat + dt * 0.16);
    if (stone && stone.x > SHEET.hackX + 0.8) {
      const pts = state.currentTrail.points;
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.14) {
        if (pts.length === 0) state.trails.push(state.currentTrail);
        pts.push({ x: stone.x, y: stone.y });
      }
      spawnParticles(stone.x + 0.25, stone.y, 3, 0.9);
    }
  } else {
    state.stamina = Math.min(1, state.stamina + dt * 0.045);
    state.heat = Math.max(0, state.heat - dt * 0.32);
  }

  // The slide runs at 2.1x so a draw takes about eight seconds, not eighteen.
  const simDt = dt * 2.1;
  const steps = Math.max(1, Math.round(simDt / (1 / 240)));
  const sub = simDt / steps;
  for (let i = 0; i < steps; i++) {
    const events = stepPhysics(state.stones, state.trails, sub,
      { sweeping: strength, sweptId: stone ? stone.id : -1 });
    for (const ev of events) {
      if (ev.impact > 0.12) {
        clack(ev.impact);
        spawnParticles((ev.a.x + ev.b.x) / 2, (ev.a.y + ev.b.y) / 2, 10, 1.1);
      }
    }
  }
  slideLevel(stone && !stone.out ? speedOf(stone) : 0, state.sweepingNow);
  if (!anyMoving(state.stones)) {
    settleStones(state.stones);
    slideLevel(0, false);
    afterSettle();
  }
}

// ---- Screenshot staging: real board states, stepped through the real physics. ----
function demoBoard() {
  state.stones = [
    makeStone(0, SHEET.teeX - 0.28, 0.32),
    makeStone(1, SHEET.teeX + 0.58, -0.52),
    makeStone(0, 26.15, -0.25),
    makeStone(1, SHEET.teeX - 1.12, 0.88),
    makeStone(0, SHEET.teeX + 1.02, 0.78),
    makeStone(1, 25.35, 1.05),
  ];
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    pts.push({ x: 9 + t * 17.1, y: Math.sin(t * 2.4) * 0.55 - t * 0.25 });
  }
  state.trails = [{ team: 0, points: pts }];
}

function stageShot(name) {
  state.mode = 'match';
  state.screen = 'play';
  state.end = 2;
  state.score = [2, 1];
  state.endScores = [[2, 0], null, null, null];
  state.hammer = 0;
  state.stonesPerEnd = 6;
  state.stonesLeft = [3, 3];
  state.turnTeam = 0;
  demoBoard();
  if (name === 'play') {
    state.stonesLeft = [2, 3];
    const stone = makeStone(0, SHEET.hackX, 0);
    stone.vx = 3.55; stone.vy = 0.1; stone.spin = 1;
    stone.moving = true; stone.thrown = true;
    state.stones.push(stone);
    state.movingStone = stone;
    state.currentTrail = { team: 0, points: [] };
    state.trails.push(state.currentTrail);
    state.phase = 'sliding';
    // Step the real simulation with the brush down until the stone nears the hog line.
    for (let i = 0; i < 240 * 9 && stone.x < 21.6; i++) {
      stepPhysics(state.stones, state.trails, 1 / 240, { sweeping: 1, sweptId: stone.id });
      const pts = state.currentTrail.points;
      const last = pts[pts.length - 1];
      if (stone.x > 3 && (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 0.14)) {
        pts.push({ x: stone.x, y: stone.y });
      }
      if (i % 8 === 0) spawnParticles(stone.x + 0.25, stone.y, 2, 0.9);
    }
    state.stamina = 0.58;
    state.heat = 0.52;
    state.sweepingNow = true;
    setMessage('Stone away: sweep it home',
      'Hold SPACE or mouse, or scrub the mouse, to polish a lane and straighten the curl.');
  } else if (name === 'end') {
    state.score = [3, 1];
    state.endScores = [[2, 0], [1, 0], null, null];
    state.stonesLeft = [0, 0];
    state.hammer = 1;
    state.phase = 'endSummary';
    state.overlayTitle = 'END 2: YOU SCORE 1';
    state.overlayLines = [
      'Match score: YOU 3 — 1 CPU',
      'Hammer passes to CPU.',
      'End 3: the CPU skip reads the ice a little better.',
    ];
    setMessage('END 2: YOU SCORE 1', 'Press Enter or click for the next end.');
  } else {
    state.phase = 'aim';
    state.aim.tx = SHEET.teeX - 0.4;
    state.aim.ty = -0.15;
    state.aim.spin = 1;
    state.aim.powerOffset = 0;
    updateAim();
    setMessage('End 2: your throw',
      'Aim at the house, pick spin, throw, then sweep. Hammer is yours.');
  }
}

// ---- Input ----
function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW.w,
    y: (event.clientY - rect.top) / rect.height * VIEW.h,
  };
}

function activateButton(id) {
  unlockAudio();
  if (id === 'match') startMatch();
  else if (id === 'challenges') state.screen = 'challengeSelect';
  else if (id.startsWith('challenge-')) startChallenge(Number(id.split('-')[1]));
  else if (id === 'continue') {
    if (state.phase === 'endSummary') { state.end++; startEnd(); }
    else if (state.phase === 'matchOver') { state.screen = 'menu'; demoBoard(); }
    else if (state.phase === 'challengeDone') state.screen = 'challengeSelect';
  }
}

canvas.addEventListener('pointermove', (event) => {
  const p = canvasPoint(event);
  const now = performance.now();
  const dt = Math.max(1, now - state.mouse.lastT) / 1000;
  const dist = Math.hypot(p.x - state.mouse.lastX, p.y - state.mouse.lastY);
  state.mouse.scrub = Math.max(state.mouse.scrub, dist / dt);
  state.mouse.lastX = p.x; state.mouse.lastY = p.y; state.mouse.lastT = now;
  state.mouse.x = p.x; state.mouse.y = p.y;
  if (state.screen === 'play' && state.phase === 'aim' && state.turnTeam === 0 && !state.paused) {
    const w = toWorld(p.x, p.y);
    state.aim.tx = Math.max(9, Math.min(31.2, w.x));
    state.aim.ty = Math.max(-2.4, Math.min(2.4, w.y));
    updateAim();
  }
});

canvas.addEventListener('pointerdown', (event) => {
  unlockAudio();
  const p = canvasPoint(event);
  state.mouse.x = p.x; state.mouse.y = p.y;
  state.mouse.down = true;
  if (state.paused || state.help) return;
  for (const b of getButtons(state)) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      activateButton(b.id);
      state.mouse.down = false;
      return;
    }
  }
  if (state.screen === 'play' && state.phase === 'aim' && state.turnTeam === 0) {
    updateAim();
    throwStone(0, state.aim.angle, state.aim.power, state.aim.spin);
  }
});
window.addEventListener('pointerup', () => { state.mouse.down = false; });

canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  if (state.phase !== 'aim') return;
  state.aim.powerOffset = Math.max(-1.1, Math.min(1.6,
    state.aim.powerOffset + (event.deltaY < 0 ? 0.06 : -0.06)));
  updateAim();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  unlockAudio();
  state.keys.add(key);
  if (key === 'm') { state.muted = !state.muted; setMuted(state.muted); return; }
  if (key === 'h') { state.help = !state.help; return; }
  if (key === 'p') { if (state.screen === 'play') state.paused = !state.paused; return; }
  if (key === 'escape') {
    if (state.help) state.help = false;
    else if (state.paused) state.paused = false;
    else if (state.screen === 'challengeSelect') state.screen = 'menu';
    else if (state.screen === 'play') { state.screen = 'menu'; demoBoard(); }
    return;
  }
  if (state.paused || state.help) return;
  if (state.screen === 'menu') {
    if (key === '1' || key === 'enter') startMatch();
    if (key === '2') state.screen = 'challengeSelect';
    return;
  }
  if (state.screen === 'challengeSelect') {
    const n = Number(key);
    if (n >= 1 && n <= CHALLENGES.length) startChallenge(n - 1);
    return;
  }
  if (key === 'r') {
    if (state.mode === 'challenge') startChallenge(state.challengeIndex);
    else startMatch();
    return;
  }
  if (key === 'enter' && ['endSummary', 'matchOver', 'challengeDone'].includes(state.phase)) {
    activateButton('continue');
    return;
  }
  if (state.phase === 'aim' && state.turnTeam === 0) {
    if (key === 'a' || key === 'arrowleft') state.aim.spin = Math.max(-1, state.aim.spin - 0.25);
    if (key === 'd' || key === 'arrowright') state.aim.spin = Math.min(1, state.aim.spin + 0.25);
    if (key === 'w' || key === 'arrowup') state.aim.powerOffset = Math.min(1.6, state.aim.powerOffset + 0.06);
    if (key === 's' || key === 'arrowdown') state.aim.powerOffset = Math.max(-1.1, state.aim.powerOffset - 0.06);
    if (key === ' ') { updateAim(); throwStone(0, state.aim.angle, state.aim.power, state.aim.spin); }
    updateAim();
  }
});
window.addEventListener('keyup', (event) => state.keys.delete(event.key.toLowerCase()));

function resize() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${VIEW.w * scale}px`;
  canvas.style.height = `${VIEW.h * scale}px`;
  canvas.style.position = 'fixed';
  canvas.style.left = `${(window.innerWidth - VIEW.w * scale) / 2}px`;
  canvas.style.top = `${(window.innerHeight - VIEW.h * scale) / 2}px`;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.w * dpr;
  canvas.height = VIEW.h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const shot = params.get('shot');
if (shot) stageShot(shot);
else {
  demoBoard();
  setMessage('Welcome to the sheet', 'Play a 4-end match, or take the six challenge shots.');
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.paused && !state.help && !shot) update(dt);
  else state.time += dt;
  draw(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
