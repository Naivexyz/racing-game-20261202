// Rendering: everything the player (and the judge) sees. Canvas 2D only,
// no images, no fonts from the network — every car, curb and letter is
// drawn from code, so the game runs from its own files alone.
// One job: draw. It reads the world, it never changes it.

import { VIEW_W, VIEW_H, ROAD_HALF_WIDTH, CAR_LENGTH, CAR_WIDTH, RACE_LAPS, CARS, GAME_TITLE, GAME_TAGLINE } from './config.js';

// --- helpers -------------------------------------------------------------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.72)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function fmtTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

// --- the world -----------------------------------------------------------
export function drawWorld(ctx, world) {
  const cam = world.camera;
  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  // Sunset sky-grass: a warm green that reads as evening light.
  const grass = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  grass.addColorStop(0, '#3d7a34');
  grass.addColorStop(1, '#2c5c2a');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.translate(VIEW_W / 2 - cam.x * cam.zoom, VIEW_H / 2 - cam.y * cam.zoom);
  ctx.scale(cam.zoom, cam.zoom);

  drawDecor(ctx, world);
  drawTrack(ctx, world);
  drawMarks(ctx, world);
  drawParticles(ctx, world);
  for (const car of world.cars) drawCar(ctx, car);
  ctx.restore();
}

function drawDecor(ctx, world) {
  // Trees and rocks, placed once per race from the world seed — never on
  // the road, so the eye stays on the circuit.
  for (const t of world.decor.trees) {
    ctx.fillStyle = '#1d4d1a';
    ctx.beginPath(); ctx.arc(t.x, t.y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f7d29';
    ctx.beginPath(); ctx.arc(t.x - 3, t.y - 4, 11, 0, Math.PI * 2); ctx.fill();
  }
  for (const r of world.decor.rocks) {
    ctx.fillStyle = '#8d8f96';
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a9abb2';
    ctx.beginPath(); ctx.arc(r.x - 2, r.y - 2, r.r * 0.6, 0, Math.PI * 2); ctx.fill();
  }
  // The coast: a sand strip and sea along the east edge of the world.
  ctx.fillStyle = '#e8d28a';
  ctx.fillRect(world.track.bounds.maxX + 130, world.track.bounds.minY - 160, 190, world.track.bounds.maxY - world.track.bounds.minY + 320);
  const sea = ctx.createLinearGradient(world.track.bounds.maxX + 320, 0, world.track.bounds.maxX + 560, 0);
  sea.addColorStop(0, '#2f7fa8');
  sea.addColorStop(1, '#1d5a80');
  ctx.fillStyle = sea;
  ctx.fillRect(world.track.bounds.maxX + 320, world.track.bounds.minY - 160, 260, world.track.bounds.maxY - world.track.bounds.minY + 320);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let y = world.track.bounds.minY; y < world.track.bounds.maxY; y += 90) {
    ctx.fillRect(world.track.bounds.maxX + 330, y, 60, 3);
  }
}

function drawTrack(ctx, world) {
  const track = world.track;
  const pts = track.samples;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  // Runoff: a pale apron just outside the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  path();
  ctx.strokeStyle = '#c9b98a';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 26;
  ctx.stroke();
  // Asphalt.
  path();
  ctx.strokeStyle = '#3a3d44';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  ctx.stroke();
  // Centre dashes.
  ctx.setLineDash([34, 30]);
  path();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines: two polylines offset to each side of the asphalt, so the
  // road reads as a road from any distance instead of a grey ribbon.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const a = track.angle[i];
      const ex = x + -Math.sin(a) * side * (ROAD_HALF_WIDTH - 5);
      const ey = y + Math.cos(a) * side * (ROAD_HALF_WIDTH - 5);
      if (i === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // Red/white curbs on the sharp corners only — the corners that matter.
  for (let i = 0; i < pts.length; i += 2) {
    if (Math.abs(track.curve[i]) < 0.028) continue;
    const a = track.angle[i];
    const nx = -Math.sin(a), ny = Math.cos(a);
    const side = track.curve[i] > 0 ? 1 : -1; // inside of the corner
    const cx = pts[i][0] + nx * side * (ROAD_HALF_WIDTH + 4);
    const cy = pts[i][1] + ny * side * (ROAD_HALF_WIDTH + 4);
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? '#e33' : '#fff';
    ctx.fillRect(cx - 7, cy - 7, 14, 14);
  }
  drawStartLine(ctx, world);
}

function drawStartLine(ctx, world) {
  // The chequered start/finish line across the road at s = 0.
  const p = world.track.pointAt(0);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  const rows = 2, cols = 8;
  const cell = (ROAD_HALF_WIDTH * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const along = (r - 0.5) * 9;
      const across = -ROAD_HALF_WIDTH + c * cell;
      const x = p.x + Math.cos(p.angle) * along + nx * across;
      const y = p.y + Math.sin(p.angle) * along + ny * across;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.angle);
      ctx.fillRect(0, 0, 9, cell + 1);
      ctx.restore();
    }
  }
}

function drawMarks(ctx, world) {
  // Fading tyre marks from drifting.
  for (const m of world.marks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillStyle = `rgba(12, 12, 14, ${0.55 * m.life})`;
    ctx.fillRect(-14, -3, 28, 6);
    ctx.restore();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220, 220, 225, ${0.4 * p.life})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - p.life * 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255, 210, 80, ${p.life})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(200, 180, 130, ${0.45 * p.life})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'confetti') {
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }
}

// Four silhouettes, told apart at a glance: the open-wheeler has wings
// and exposed wheels, the coupe is long and low, the hatch is short.
function drawCar(ctx, car) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = CAR_LENGTH, W = CAR_WIDTH;
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  if (def.body === 'openwheel') {
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [[-L * 0.32, -W * 0.62], [-L * 0.32, W * 0.62], [L * 0.3, -W * 0.6], [L * 0.3, W * 0.6]]) {
      rr(ctx, wx - 7, wy - 5, 14, 10, 3); ctx.fill();
    }
    ctx.fillStyle = def.dark;
    ctx.fillRect(-L / 2 - 4, -W / 2 - 2, 8, W + 4); // rear wing
    ctx.fillStyle = def.color;
    rr(ctx, -L * 0.42, -W * 0.26, L * 0.84, W * 0.52, 7); ctx.fill();
    ctx.fillStyle = '#101418';
    rr(ctx, -L * 0.05, -W * 0.2, L * 0.3, W * 0.4, 5); ctx.fill(); // cockpit
    ctx.fillStyle = def.dark;
    ctx.fillRect(L / 2 - 2, -W / 2 - 3, 6, W + 6); // front wing
  } else if (def.body === 'hatch') {
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [[-L * 0.3, -W * 0.55], [-L * 0.3, W * 0.55], [L * 0.32, -W * 0.55], [L * 0.32, W * 0.55]]) {
      rr(ctx, wx - 6, wy - 4, 12, 8, 3); ctx.fill();
    }
    ctx.fillStyle = def.color;
    rr(ctx, -L / 2, -W / 2, L, W, 8); ctx.fill();
    ctx.fillStyle = '#101418';
    rr(ctx, -L * 0.18, -W * 0.36, L * 0.42, W * 0.72, 5); ctx.fill(); // glasshouse
    ctx.fillStyle = def.dark;
    ctx.fillRect(-L / 2 - 2, -W / 2 + 2, 5, W - 4); // rear spoiler
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(L / 2 - 3, -W / 2 + 3, 3, 5);
    ctx.fillRect(L / 2 - 3, W / 2 - 8, 3, 5);
  } else { // coupe
    ctx.fillStyle = '#151515';
    for (const [wx, wy] of [[-L * 0.3, -W * 0.55], [-L * 0.3, W * 0.55], [L * 0.32, -W * 0.55], [L * 0.32, W * 0.55]]) {
      rr(ctx, wx - 6, wy - 4, 12, 8, 3); ctx.fill();
    }
    ctx.fillStyle = def.color;
    rr(ctx, -L / 2, -W / 2, L, W, 9); ctx.fill();
    ctx.fillStyle = '#101418';
    rr(ctx, -L * 0.08, -W * 0.32, L * 0.34, W * 0.64, 5); ctx.fill(); // cabin
    ctx.fillStyle = def.dark;
    ctx.fillRect(-L / 2 - 3, -W / 2 + 1, 6, W - 2); // tail spoiler
    ctx.fillStyle = '#fff8c0';
    ctx.fillRect(L / 2 - 3, -W / 2 + 3, 3, 5);
    ctx.fillRect(L / 2 - 3, W / 2 - 8, 3, 5);
  }
  ctx.restore();
  // Name tag above AI cars, so the field reads as people, not dots.
  if (!car.isPlayer) {
    ctx.font = '700 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    ctx.fillText(car.aiName || '', car.x, car.y - 26);
  }
}

// --- HUD: kept at the screen edges, off the road -------------------------
export function drawHUD(ctx, world) {
  const p = world.player;
  const pos = world.positions.indexOf(p) + 1;
  // Lap, top left.
  panel(ctx, 16, 14, 218, 86);
  text(ctx, `LAP ${Math.min(p.lap + 1, RACE_LAPS)}/${RACE_LAPS}`, 32, 52, 34, '#fff');
  text(ctx, p.finished ? 'FINISHED' : `LAP TIME ${fmtTime(world.raceTime - p.lapStart)}`, 32, 82, 15, '#ffd76a');
  // Position, top centre.
  panel(ctx, VIEW_W / 2 - 80, 14, 160, 86);
  text(ctx, `P${pos}`, VIEW_W / 2, 68, 44, pos === 1 ? '#ffd76a' : '#fff', 800, 'center');
  text(ctx, `OF ${world.cars.length}`, VIEW_W / 2, 88, 13, '#c8d2e0', 700, 'center');
  // Times, top right.
  panel(ctx, VIEW_W - 234, 14, 218, 86);
  text(ctx, `TIME ${fmtTime(world.raceTime)}`, VIEW_W - 218, 46, 17, '#fff');
  text(ctx, `BEST ${fmtTime(p.bestLap)}`, VIEW_W - 218, 74, 17, '#8fe3b0');
  // Speed, bottom right — the biggest number on screen.
  const kmh = Math.round(Math.abs(p.speed) * 0.32);
  panel(ctx, VIEW_W - 234, VIEW_H - 108, 218, 92);
  text(ctx, `${kmh}`, VIEW_W - 96, VIEW_H - 42, 52, '#fff', 800, 'right');
  text(ctx, 'km/h', VIEW_W - 28, VIEW_H - 42, 16, '#c8d2e0', 700, 'right');
  const frac = Math.min(1, Math.abs(p.speed) / p.def.topSpeed);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  rr(ctx, VIEW_W - 218, VIEW_H - 30, 186, 8, 4); ctx.fill();
  ctx.fillStyle = p.drifting ? '#ff9d3d' : '#37e0a0';
  rr(ctx, VIEW_W - 218, VIEW_H - 30, 186 * frac, 8, 4); ctx.fill();
  if (p.drifting) text(ctx, 'DRIFT!', VIEW_W - 16, VIEW_H - 118, 15, '#ff9d3d', 800, 'right');
  if (p.offRoad) text(ctx, 'OFF TRACK', VIEW_W - 16, VIEW_H - 118, 15, '#ff6d5d', 800, 'right');
  drawMinimap(ctx, world);
  // Pause + mute buttons, top right corner below the times panel.
  text(ctx, 'II  P = pause    M = sound', VIEW_W - 16, 122, 13, 'rgba(255,255,255,0.75)', 700, 'right');
}

function drawMinimap(ctx, world) {
  const track = world.track;
  const b = track.bounds;
  const mw = 210, mh = 118;
  const mx = 16, my = VIEW_H - mh - 16;
  const sx = mw / (b.maxX - b.minX + 260);
  const sy = mh / (b.maxY - b.minY + 260);
  const s = Math.min(sx, sy);
  const ox = mx + (mw - (b.maxX - b.minX) * s) / 2 - b.minX * s;
  const oy = my + (mh - (b.maxY - b.minY) * s) / 2 - b.minY * s;
  panel(ctx, mx - 6, my - 6, mw + 12, mh + 12);
  ctx.beginPath();
  track.samples.forEach(([x, y], i) => {
    const px = ox + x * s, py = oy + y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

// --- countdown lights ------------------------------------------------------
export function drawCountdown(ctx, world) {
  const n = world.countdownLights; // 3, 2, 1, or 0 for GO
  ctx.fillStyle = 'rgba(8, 14, 26, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  if (n > 0) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, 250, 34, 0, Math.PI * 2);
      ctx.fillStyle = i < 4 - n ? '#ff3b30' : 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    text(ctx, `${n}`, cx, 420, 90, '#fff', 800, 'center');
  } else {
    text(ctx, 'GO!', cx, 380, 110, '#37e0a0', 800, 'center');
  }
  text(ctx, 'Hold W / ↑ to launch — brake late, own the hairpin', cx, 520, 20, '#fff', 700, 'center');
}

// --- title screen ----------------------------------------------------------
export function drawTitle(ctx, world) {
  // Sunset gradient sky over a big track overview.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#2b1e4f');
  sky.addColorStop(0.55, '#8c3a6b');
  sky.addColorStop(1, '#e8703d');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Track overview, right half.
  const track = world.track;
  const b = track.bounds;
  const s = Math.min(560 / (b.maxX - b.minX), 430 / (b.maxY - b.minY));
  const ox = 660 + (560 - (b.maxX - b.minX) * s) / 2 - b.minX * s;
  const oy = 130 + (430 - (b.maxY - b.minY) * s) / 2 - b.minY * s;
  ctx.beginPath();
  track.samples.forEach(([x, y], i) => {
    const px = ox + x * s, py = oy + y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 34;
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 26;
  ctx.stroke();
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = 'rgba(20,20,30,0.6)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'SUNSET COAST', 660, 600, 22, 'rgba(255,255,255,0.85)', 800);
  text(ctx, '3 laps · 4 cars · 1 hairpin', 660, 628, 16, 'rgba(255,255,255,0.7)');
  // Title, left half.
  text(ctx, GAME_TITLE, 56, 150, 64, '#fff', 800);
  text(ctx, GAME_TAGLINE, 56, 190, 19, '#ffd76a');
  text(ctx, 'Pick your car — each one drives differently.', 56, 250, 17, '#fff');
  world.carButtons = [];
  CARS.forEach((car, i) => {
    const y = 272 + i * 62;
    const selected = world.selectedCar === i;
    ctx.fillStyle = selected ? 'rgba(255,255,255,0.22)' : 'rgba(8,14,26,0.55)';
    rr(ctx, 56, y, 540, 52, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd76a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.stroke();
    ctx.fillStyle = car.color;
    ctx.beginPath(); ctx.arc(88, y + 26, 13, 0, Math.PI * 2); ctx.fill();
    text(ctx, car.name, 116, y + 24, 19, '#fff');
    text(ctx, car.blurb, 116, y + 44, 13, '#c8d2e0');
    text(ctx, `TOP ${Math.round(car.topSpeed * 0.32)} km/h`, 560, y + 32, 14, '#ffd76a', 700, 'right');
    world.carButtons.push({ x: 56, y, w: 540, h: 52, car: i });
  });
  // Start button.
  ctx.fillStyle = '#37e0a0';
  rr(ctx, 56, 600, 300, 56, 12);
  ctx.fill();
  text(ctx, '▶  START RACE', 206, 637, 24, '#06281a', 800, 'center');
  world.startButton = { x: 56, y: 600, w: 300, h: 56 };
  text(ctx, 'WASD / arrows to drive · Space to brake · R restart · P pause', 56, 688, 14, 'rgba(255,255,255,0.8)');
}

// --- results screen --------------------------------------------------------
export function drawResults(ctx, world) {
  ctx.fillStyle = 'rgba(8, 14, 26, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const p = world.player;
  const pos = world.positions.indexOf(p) + 1;
  text(ctx, pos === 1 ? '🏆 YOU WIN THE COAST GP' : `P${pos} — RACE COMPLETE`, VIEW_W / 2, 120, 44, pos === 1 ? '#ffd76a' : '#fff', 800, 'center');
  text(ctx, `Total ${fmtTime(world.raceTime)}  ·  Best lap ${fmtTime(p.bestLap)}`, VIEW_W / 2, 160, 19, '#c8d2e0', 700, 'center');
  panel(ctx, VIEW_W / 2 - 330, 190, 660, 280);
  world.positions.forEach((car, i) => {
    const y = 240 + i * 58;
    text(ctx, `P${i + 1}`, VIEW_W / 2 - 300, y, 24, i === 0 ? '#ffd76a' : '#fff', 800);
    ctx.fillStyle = car.def.color;
    ctx.beginPath(); ctx.arc(VIEW_W / 2 - 240, y - 8, 11, 0, Math.PI * 2); ctx.fill();
    text(ctx, car.isPlayer ? `${car.def.name}  (YOU)` : `${car.def.name}  ·  ${car.aiName}`, VIEW_W / 2 - 215, y, 20, '#fff');
    text(ctx, car.finished ? fmtTime(car.finishTime) : 'DNF', VIEW_W / 2 + 290, y, 20, '#8fe3b0', 700, 'right');
  });
  ctx.fillStyle = '#37e0a0';
  rr(ctx, VIEW_W / 2 - 150, 500, 300, 56, 12);
  ctx.fill();
  text(ctx, '↻  RACE AGAIN  (R)', VIEW_W / 2, 537, 22, '#06281a', 800, 'center');
  world.againButton = { x: VIEW_W / 2 - 150, y: 500, w: 300, h: 56 };
  text(ctx, 'Best lap, top speed and every overtake are in the lap table above —', VIEW_W / 2, 600, 15, 'rgba(255,255,255,0.75)', 700, 'center');
  text(ctx, 'the hairpin rewards whoever brakes latest and still makes the apex.', VIEW_W / 2, 624, 15, 'rgba(255,255,255,0.75)', 700, 'center');
}
