// All drawing for Sweep the House: arena, pebbled ice, house, stones, sweepers,
// polished brush lanes, HUD scoreboard, menus and overlays. Canvas 2D, no assets.

import { SHEET, distToTee } from './physics.js';

export const VIEW = { w: 1280, h: 800, sheetX: 52, sheetY: 410, sx: 36.8, sy: 54 };

export function toPx(x, y) {
  return { x: VIEW.sheetX + x * VIEW.sx, y: VIEW.sheetY + y * VIEW.sy };
}
export function toWorld(px, py) {
  return { x: (px - VIEW.sheetX) / VIEW.sx, y: (py - VIEW.sheetY) / VIEW.sy };
}

export const TEAM = [
  { name: 'YOU', color: '#e23b3b', dark: '#8f1d1d', jacket: '#c62828' },
  { name: 'CPU', color: '#f2b705', dark: '#9a7400', jacket: '#1565c0' },
];

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let iceTexture = null;
function makeIce() {
  const c = document.createElement('canvas');
  c.width = 1180;
  c.height = 330;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 330);
  grad.addColorStop(0, '#dceefb');
  grad.addColorStop(0.5, '#eef7fe');
  grad.addColorStop(1, '#d4e8f8');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1180, 330);
  const rng = seeded(20261229);
  // Pebble: thousands of frozen droplets catching the light.
  for (let i = 0; i < 5200; i++) {
    const x = rng() * 1180;
    const y = rng() * 330;
    g.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,190,225,0.35)';
    g.beginPath();
    g.arc(x, y, 0.6 + rng() * 1.3, 0, Math.PI * 2);
    g.fill();
  }
  // Old skate scratches along the sheet.
  g.strokeStyle = 'rgba(170,205,235,0.4)';
  for (let i = 0; i < 90; i++) {
    const y = rng() * 330;
    const x = rng() * 900;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 60 + rng() * 220, y + (rng() - 0.5) * 8);
    g.stroke();
  }
  return c;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawArena(g, state) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0d1b30');
  grad.addColorStop(0.55, '#12263f');
  grad.addColorStop(1, '#0a1526');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd bokeh in the stands.
  const rng = seeded(777);
  for (let i = 0; i < 260; i++) {
    const x = rng() * VIEW.w;
    const y = rng() < 0.5 ? 118 + rng() * 105 : 585 + rng() * 40;
    g.fillStyle = `hsla(${Math.floor(rng() * 360)},45%,${55 + rng() * 25}%,0.16)`;
    g.beginPath();
    g.arc(x, y, 2 + rng() * 4, 0, Math.PI * 2);
    g.fill();
  }
  // Ad boards above and below the sheet.
  const board = (y) => {
    g.fillStyle = '#f4f8fc';
    g.fillRect(28, y, 1224, 26);
    g.fillStyle = '#b71c1c';
    g.fillRect(28, y, 1224, 4);
    g.fillStyle = '#14304f';
    g.font = '700 15px system-ui, sans-serif';
    g.textAlign = 'center';
    const words = ['SWEEP THE HOUSE', 'ICE MEMORY', 'HACK · HOG · HOUSE', 'BRUSH HARD', 'LAST ROCK WINS'];
    words.forEach((w, i) => g.fillText(w, 160 + i * 245, y + 18));
  };
  board(210);
  board(572);
  void state;
}

function drawSheet(g, state) {
  const top = toPx(0, -SHEET.halfWidth - 0.18);
  const bottom = toPx(SHEET.length, SHEET.halfWidth + 0.18);
  if (!iceTexture) iceTexture = makeIce();
  g.save();
  roundRect(g, top.x - 6, top.y, bottom.x - top.x + 12, bottom.y - top.y, 10);
  g.clip();
  g.drawImage(iceTexture, top.x - 6, top.y, bottom.x - top.x + 12, bottom.y - top.y);
  // Polished lanes from earlier sweeping: the Ice Memory made visible.
  for (const trail of state.trails) {
    if (trail.points.length < 2) continue;
    for (const [width, style] of [[30, 'rgba(140,200,245,0.35)'], [15, 'rgba(210,240,255,0.55)']]) {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      trail.points.forEach((p, i) => {
        const q = toPx(p.x, p.y);
        if (i === 0) g.moveTo(q.x, q.y); else g.lineTo(q.x, q.y);
      });
      g.stroke();
    }
  }
  // House rings.
  const tee = toPx(SHEET.teeX, 0);
  const ring = (r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(tee.x, tee.y, r * VIEW.sx, r * VIEW.sy, 0, 0, Math.PI * 2);
    g.fill();
  };
  ring(SHEET.houseR, '#2b6cb0');
  ring(1.22, '#f7fafc');
  ring(0.61, '#c53030');
  ring(0.15, '#f7fafc');
  // Lines.
  const vline = (x, color, width) => {
    const p = toPx(x, 0);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(p.x, top.y + 4);
    g.lineTo(p.x, bottom.y - 4);
    g.stroke();
  };
  vline(SHEET.hogX, '#c53030', 5);
  vline(SHEET.teeX, 'rgba(40,70,110,0.55)', 2);
  vline(SHEET.backX, 'rgba(40,70,110,0.55)', 2);
  vline(SHEET.hackX, 'rgba(40,70,110,0.35)', 2);
  g.strokeStyle = 'rgba(40,70,110,0.4)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(top.x, VIEW.sheetY);
  g.lineTo(bottom.x, VIEW.sheetY);
  g.stroke();
  // Hack footholds.
  const hack = toPx(SHEET.hackX, 0);
  g.fillStyle = '#33475e';
  roundRect(g, hack.x - 14, hack.y - 16, 10, 13, 3); g.fill();
  roundRect(g, hack.x - 14, hack.y + 3, 10, 13, 3); g.fill();
  g.restore();
  // Sheet edge.
  g.strokeStyle = 'rgba(255,255,255,0.65)';
  g.lineWidth = 2;
  roundRect(g, top.x - 6, top.y, bottom.x - top.x + 12, bottom.y - top.y, 10);
  g.stroke();
  g.fillStyle = 'rgba(30,60,95,0.75)';
  g.font = '600 11px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('HACK', toPx(SHEET.hackX, 0).x, top.y + 16);
  g.fillText('HOG LINE', toPx(SHEET.hogX, 0).x, top.y + 16);
  g.fillText('HOUSE', tee.x, top.y + 16);
}

function drawStone(g, s, ghost = false) {
  const p = toPx(s.x, s.y);
  const r = 13.5;
  g.save();
  if (ghost) g.globalAlpha = 0.45;
  g.fillStyle = 'rgba(20,40,70,0.28)';
  g.beginPath();
  g.ellipse(p.x + 3, p.y + 5, r, r * 0.82, 0, 0, Math.PI * 2);
  g.fill();
  const grad = g.createRadialGradient(p.x - 4, p.y - 5, 2, p.x, p.y, r);
  grad.addColorStop(0, '#9fb2c4');
  grad.addColorStop(0.55, '#5d7186');
  grad.addColorStop(1, '#33475e');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(p.x, p.y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(15,30,50,0.6)';
  g.lineWidth = 1.4;
  g.stroke();
  const rng = seeded(s.id * 131 + 7);
  g.fillStyle = 'rgba(230,240,250,0.5)';
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * (r - 3);
    g.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 1.6, 1.6);
  }
  // Handle, rotated by the stone's spin so curl direction reads at a glance.
  g.translate(p.x, p.y);
  g.rotate(s.angle || 0);
  g.fillStyle = TEAM[s.team].color;
  roundRect(g, -9, -3.4, 18, 6.8, 3.4);
  g.fill();
  g.fillStyle = TEAM[s.team].dark;
  g.beginPath();
  g.arc(0, 0, 3.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawSweeper(g, x, y, team, phase, side) {
  const p = toPx(x, y);
  const bob = Math.sin(phase) * 3;
  g.save();
  g.fillStyle = 'rgba(20,40,70,0.25)';
  g.beginPath();
  g.ellipse(p.x + 2, p.y + 6, 15, 8, 0, 0, Math.PI * 2);
  g.fill();
  // Broom: shaft to a brush head scrubbing ahead of the stone.
  const brushX = p.x + 26 + Math.sin(phase * 2) * 7;
  const brushY = p.y - side * 20;
  g.strokeStyle = '#7a4a21';
  g.lineWidth = 3.4;
  g.beginPath();
  g.moveTo(p.x + 4, p.y - side * 4);
  g.lineTo(brushX, brushY);
  g.stroke();
  g.fillStyle = '#e8b13c';
  roundRect(g, brushX - 4, brushY - 10, 9, 20, 3);
  g.fill();
  // Body and head, top-down.
  g.fillStyle = TEAM[team].jacket;
  g.beginPath();
  g.ellipse(p.x, p.y + bob * 0.3, 12, 15, 0.25 * side, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f2c79b';
  g.beginPath();
  g.arc(p.x + 6, p.y - side * 3 + bob * 0.3, 6.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#263238';
  g.beginPath();
  g.arc(p.x + 4, p.y - side * 3 + bob * 0.3, 6.4, Math.PI * 0.7, Math.PI * 1.7);
  g.fill();
  g.restore();
}

function drawParticles(g, state) {
  for (const p of state.particles) {
    const q = toPx(p.x, p.y);
    g.fillStyle = `rgba(235,248,255,${Math.max(0, p.life) * 0.9})`;
    g.beginPath();
    g.arc(q.x, q.y, p.size, 0, Math.PI * 2);
    g.fill();
  }
}

function meter(g, x, y, w, label, value, color, danger) {
  g.fillStyle = 'rgba(220,238,252,0.9)';
  g.font = '700 11px system-ui, sans-serif';
  g.textAlign = 'left';
  g.fillText(label, x, y - 4);
  g.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(g, x, y, w, 11, 5); g.fill();
  g.fillStyle = danger && value > 0.82 ? '#e23b3b' : color;
  roundRect(g, x, y, Math.max(6, w * Math.min(1, Math.max(0, value))), 11, 5); g.fill();
}

function drawHud(g, state) {
  g.fillStyle = 'rgba(8,18,34,0.92)';
  g.fillRect(0, 0, VIEW.w, 112);
  g.fillStyle = '#e23b3b';
  g.fillRect(0, 112, VIEW.w, 3);
  g.textAlign = 'left';
  g.fillStyle = '#ffffff';
  g.font = '800 27px system-ui, sans-serif';
  g.fillText('SWEEP THE HOUSE', 28, 40);
  g.fillStyle = '#9fc6e8';
  g.font = '600 13px system-ui, sans-serif';
  g.fillText(state.mode === 'challenge'
    ? `CHALLENGE ${state.challengeIndex + 1}/6 · ${state.challengeName}`
    : `MATCH · END ${Math.min(state.end, state.endsTotal)} OF ${state.endsTotal}`, 28, 64);
  // Hammer badge: last-rock advantage, named every frame it matters.
  const hammerTeam = state.mode === 'challenge' ? 0 : state.hammer;
  g.fillStyle = 'rgba(242,183,5,0.18)';
  roundRect(g, 28, 76, 218, 26, 13); g.fill();
  g.strokeStyle = '#f2b705';
  g.lineWidth = 1.4;
  roundRect(g, 28, 76, 218, 26, 13); g.stroke();
  g.fillStyle = '#ffd54d';
  g.font = '800 13px system-ui, sans-serif';
  g.fillText(`HAMMER (LAST ROCK): ${TEAM[hammerTeam].name}`, 42, 94);

  // Scoreboard table: per-end cells plus running total.
  const tx = 560;
  const cellW = 52;
  g.font = '700 12px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillStyle = '#9fc6e8';
  for (let e = 0; e < state.endsTotal; e++) g.fillText(`E${e + 1}`, tx + 92 + e * cellW, 30);
  g.fillText('TOTAL', tx + 92 + state.endsTotal * cellW + 14, 30);
  for (let team = 0; team < 2; team++) {
    const y = 52 + team * 34;
    g.fillStyle = TEAM[team].color;
    g.beginPath(); g.arc(tx + 12, y - 5, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.font = '800 17px system-ui, sans-serif';
    g.textAlign = 'left';
    g.fillText(TEAM[team].name, tx + 27, y);
    g.textAlign = 'center';
    g.font = '700 16px system-ui, sans-serif';
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[e] ? state.endScores[e][team] : null;
      g.fillStyle = v ? '#ffffff' : 'rgba(255,255,255,0.3)';
      g.fillText(v === null ? '·' : String(v), tx + 92 + e * cellW, y);
    }
    g.fillStyle = '#ffd54d';
    g.font = '800 22px system-ui, sans-serif';
    g.fillText(String(state.score[team]), tx + 92 + state.endsTotal * cellW + 14, y);
    // Stones still to throw this end.
    for (let i = 0; i < state.stonesPerEnd; i++) {
      g.fillStyle = i < state.stonesLeft[team] ? TEAM[team].color : 'rgba(255,255,255,0.14)';
      g.beginPath();
      g.arc(tx + 405 + i * 19, y - 5, 6.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = '#9fc6e8';
  g.font = '600 11px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillText('STONES LEFT', tx + 405 + (state.stonesPerEnd - 1) * 9.5, 30);
}

function drawBottom(g, state) {
  g.fillStyle = 'rgba(8,18,34,0.92)';
  g.fillRect(0, 612, VIEW.w, 188);
  g.fillStyle = '#2b6cb0';
  g.fillRect(0, 612, VIEW.w, 3);
  g.textAlign = 'left';
  g.fillStyle = '#ffffff';
  g.font = '800 21px system-ui, sans-serif';
  g.fillText(state.message, 28, 650);
  g.fillStyle = '#b9d6ee';
  g.font = '500 15px system-ui, sans-serif';
  g.fillText(state.subMessage, 28, 676);

  if (state.screen === 'play' && state.phase === 'aim' && state.turnTeam === 0) {
    const powerPct = (state.aim.power - 1.5) / (5.4 - 1.5);
    meter(g, 28, 706, 300, `POWER  ${state.aim.power.toFixed(2)} m/s   (wheel or W/S)`, powerPct, '#4da3ff');
    const spinLabel = state.aim.spin < -0.15 ? 'CURL LEFT' : state.aim.spin > 0.15 ? 'CURL RIGHT' : 'STRAIGHT';
    g.fillStyle = 'rgba(220,238,252,0.9)';
    g.font = '700 11px system-ui, sans-serif';
    g.fillText(`SPIN  ${spinLabel} ${Math.abs(state.aim.spin).toFixed(1)}   (A/D or arrows)`, 370, 702);
    g.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(g, 370, 706, 220, 11, 5); g.fill();
    g.fillStyle = '#ffd54d';
    const cx = 370 + 110 + state.aim.spin * 104;
    roundRect(g, cx - 7, 704, 14, 15, 4); g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(479, 704, 2, 15);
  }
  meter(g, 28, 752, 300, 'SWEEP STAMINA  (hold SPACE / mouse while sliding)', state.stamina, '#43d17c');
  meter(g, 370, 752, 220, 'BRUSH HEAT  (hot brush stops working)', state.heat, '#ff9800', true);

  g.fillStyle = '#8fb4d4';
  g.font = '500 13.5px system-ui, sans-serif';
  g.textAlign = 'right';
  const lines = [
    'Mouse aim · Click/Space throw · Sweep to polish a lane',
    'Polished lanes stay slick for later stones: Ice Memory',
    'P pause · R restart · H help · M sound ' + (state.muted ? 'off' : 'on'),
  ];
  lines.forEach((line, i) => g.fillText(line, 1252, 652 + i * 24));
  if (state.mode === 'challenge') {
    g.fillStyle = '#ffd54d';
    g.font = '700 15px system-ui, sans-serif';
    g.fillText(`Goal: ${state.challengeGoal}`, 1252, 740);
    g.fillStyle = '#ffffff';
    g.font = '500 14px system-ui, sans-serif';
    g.fillText(`Stars earned: ${state.stars.reduce((a, b) => a + b, 0)}/18`, 1252, 764);
  }
}

function drawAim(g, state) {
  if (state.screen !== 'play' || state.phase !== 'aim' || state.turnTeam !== 0) return;
  const hack = toPx(SHEET.hackX, 0);
  const target = toPx(state.aim.tx, state.aim.ty);
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 1.6;
  g.setLineDash([5, 7]);
  g.beginPath();
  g.moveTo(hack.x, hack.y);
  g.lineTo(target.x, target.y);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = '#ffd54d';
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(target.x, target.y, 13, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(target.x - 19, target.y); g.lineTo(target.x - 6, target.y);
  g.moveTo(target.x + 6, target.y); g.lineTo(target.x + 19, target.y);
  g.stroke();
  // Predicted slide, fading out: the line you get before sweeping touches it.
  state.previewPath.forEach((p, i) => {
    if (i % 2) return;
    const q = toPx(p.x, p.y);
    g.fillStyle = `rgba(255,213,77,${0.75 - i / Math.max(1, state.previewPath.length) * 0.55})`;
    g.beginPath();
    g.arc(q.x, q.y, 3.2, 0, Math.PI * 2);
    g.fill();
  });
  const rest = state.previewPath[state.previewPath.length - 1];
  if (rest) drawStone(g, { id: 999, team: 0, x: rest.x, y: rest.y, angle: state.aim.spin }, true);
  drawStone(g, { id: 998, team: 0, x: SHEET.hackX, y: 0, angle: state.aim.spin });
}

export function getButtons(state) {
  if (state.screen === 'menu') {
    return [
      { id: 'match', x: 470, y: 430, w: 340, h: 54, label: 'PLAY MATCH · 4 ENDS' },
      { id: 'challenges', x: 470, y: 498, w: 340, h: 54, label: 'CHALLENGES · 6 SHOTS' },
    ];
  }
  if (state.screen === 'challengeSelect') {
    return state.challengeDefs.map((def, i) => ({
      id: `challenge-${i}`, x: 330, y: 196 + i * 74, w: 620, h: 62,
      label: def.name, sub: def.goal, stars: state.stars[i],
    }));
  }
  if (['endSummary', 'matchOver', 'challengeDone'].includes(state.phase)) {
    return [{ id: 'continue', x: 520, y: 486, w: 240, h: 50, label: state.phase === 'endSummary' ? 'NEXT END' : 'CONTINUE' }];
  }
  return [];
}

function drawButtons(g, state) {
  for (const b of getButtons(state)) {
    const hover = state.mouse.x >= b.x && state.mouse.x <= b.x + b.w
      && state.mouse.y >= b.y && state.mouse.y <= b.y + b.h;
    g.fillStyle = hover ? '#c62828' : 'rgba(20,48,79,0.95)';
    roundRect(g, b.x, b.y, b.w, b.h, 12); g.fill();
    g.strokeStyle = hover ? '#ffd54d' : 'rgba(159,198,232,0.7)';
    g.lineWidth = 1.6;
    roundRect(g, b.x, b.y, b.w, b.h, 12); g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = b.sub ? 'left' : 'center';
    g.font = '800 19px system-ui, sans-serif';
    g.fillText(b.label, b.sub ? b.x + 24 : b.x + b.w / 2, b.y + (b.sub ? 27 : b.h / 2 + 7));
    if (b.sub) {
      g.fillStyle = '#b9d6ee';
      g.font = '500 14px system-ui, sans-serif';
      g.fillText(b.sub, b.x + 24, b.y + 49);
      g.fillStyle = '#ffd54d';
      g.font = '700 20px system-ui, sans-serif';
      g.textAlign = 'right';
      g.fillText('★'.repeat(b.stars) + '☆'.repeat(3 - b.stars), b.x + b.w - 22, b.y + 40);
    }
  }
}

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(7,16,30,0.88)';
  roundRect(g, x, y, w, h, 18); g.fill();
  g.strokeStyle = 'rgba(159,198,232,0.55)';
  g.lineWidth = 1.6;
  roundRect(g, x, y, w, h, 18); g.stroke();
}

function drawOverlays(g, state) {
  if (state.screen === 'menu') {
    panel(g, 330, 150, 620, 470);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = '800 52px system-ui, sans-serif';
    g.fillText('SWEEP THE HOUSE', 640, 228);
    g.fillStyle = '#ffd54d';
    g.font = '700 19px system-ui, sans-serif';
    g.fillText('Curling where the brush rewrites the ice', 640, 262);
    g.fillStyle = '#cfe6f7';
    g.font = '500 16.5px system-ui, sans-serif';
    const lines = [
      'Every lane you sweep stays polished for the rest of the end.',
      'Build a slick road for your draw, or bait the CPU onto yours.',
      '4 ends · hammer swaps · a skip who reads the house',
    ];
    lines.forEach((line, i) => g.fillText(line, 640, 302 + i * 26));
    g.fillStyle = '#8fb4d4';
    g.font = '500 14px system-ui, sans-serif';
    g.fillText('Mouse aim · wheel power · A/D spin · click throw · hold to sweep', 640, 396);
    drawButtons(g, state);
    g.fillStyle = '#8fb4d4';
    g.font = '500 13px system-ui, sans-serif';
    g.fillText(`Challenge stars: ${state.stars.reduce((a, b) => a + b, 0)}/18 · press 1 for match, 2 for challenges`, 640, 592);
    return;
  }
  if (state.screen === 'challengeSelect') {
    panel(g, 290, 128, 700, 540);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = '800 36px system-ui, sans-serif';
    g.fillText('CHALLENGE SHOTS', 640, 178);
    drawButtons(g, state);
    g.fillStyle = '#8fb4d4';
    g.font = '500 13px system-ui, sans-serif';
    g.fillText('Esc back · number keys pick a challenge', 640, 652);
    return;
  }
  if (['endSummary', 'matchOver', 'challengeDone'].includes(state.phase)) {
    panel(g, 390, 238, 500, 312);
    g.textAlign = 'center';
    g.fillStyle = '#ffd54d';
    g.font = '800 34px system-ui, sans-serif';
    g.fillText(state.overlayTitle, 640, 306);
    g.fillStyle = '#ffffff';
    g.font = '600 19px system-ui, sans-serif';
    state.overlayLines.forEach((line, i) => g.fillText(line, 640, 348 + i * 30));
    drawButtons(g, state);
  }
  if (state.help) {
    panel(g, 300, 140, 680, 500);
    g.textAlign = 'left';
    g.fillStyle = '#ffffff';
    g.font = '800 32px system-ui, sans-serif';
    g.fillText('HOW TO PLAY', 345, 196);
    g.font = '500 16.5px system-ui, sans-serif';
    g.fillStyle = '#cfe6f7';
    const lines = [
      'Aim with the mouse. Wheel or W/S sets power, A/D sets spin:',
      'spin curls the stone sideways, more as it slows down.',
      'Click or Space throws. While your stone slides, hold Space',
      'or the mouse, or scrub the mouse fast, to sweep: sweeping',
      'carries the stone farther and straightens its curl.',
      '',
      'ICE MEMORY: swept lanes stay polished all end. Later stones',
      'riding a lane keep their speed. Sweep with a plan.',
      '',
      'Watch stamina and brush heat: a hot, tired brush does nothing.',
      'Closest stone to the button scores; count every stone nearer',
      'than the opponent best. Hammer throws last and swaps each end.',
      'Stones stopping before the hog line, or leaving the sheet, are out.',
      '',
      'P pause · R restart · M sound · Esc menu · H close help',
    ];
    lines.forEach((line, i) => g.fillText(line, 345, 236 + i * 25));
  }
  if (state.paused && !state.help) {
    panel(g, 480, 300, 320, 170);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = '800 36px system-ui, sans-serif';
    g.fillText('PAUSED', 640, 368);
    g.fillStyle = '#b9d6ee';
    g.font = '500 16px system-ui, sans-serif';
    g.fillText('P or Esc to resume · R restart', 640, 406);
  }
}

export function draw(g, state) {
  drawArena(g, state);
  drawSheet(g, state);
  drawAim(g, state);
  const sorted = [...state.stones].filter((s) => !s.out).sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(g, s);
  // Shot-rock marker: a ring on the stone currently counting.
  let best = null;
  let bestD = Infinity;
  for (const s of state.stones) {
    if (s.out || s.moving) continue;
    const d = distToTee(s);
    if (d <= SHEET.houseR + SHEET.stoneR && d < bestD) { bestD = d; best = s; }
  }
  if (best) {
    const p = toPx(best.x, best.y);
    g.strokeStyle = 'rgba(255,213,77,0.9)';
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(p.x, p.y, 19 + Math.sin(state.time * 4) * 1.6, 0, Math.PI * 2);
    g.stroke();
  }
  if (state.phase === 'sliding' && state.movingStone && !state.movingStone.out) {
    const s = state.movingStone;
    if (s.x > 3.2 && s.x < SHEET.backX) {
      drawSweeper(g, s.x - 0.55, s.y - 0.62, s.team, state.time * 13, -1);
      drawSweeper(g, s.x - 0.55, s.y + 0.62, s.team, state.time * 13 + 2.4, 1);
    }
  }
  drawParticles(g, state);
  drawHud(g, state);
  drawBottom(g, state);
  drawOverlays(g, state);
}
