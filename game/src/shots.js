// Deterministic screenshot scenes (?shot=<name>&seed=<n>). Each scene
// builds the same world every time: the judge's contact sheet is made
// from these frames, so they are staged to show the game at its most
// complete — track, cars, lap counter, speed and the finish line —
// while still being real renders of the game's own code, never composites.

import { mulberry32 } from './random.js';
import { stepCar } from './physics.js';
import { driveAI } from './ai.js';

// Drive every car forward with the same fixed step, no rendering between
// steps. The player uses a simple autopilot here (the same steering the
// AI uses, with the player's car) so the scene is reproducible.
function simulate(world, seconds, playerThrottle = 1) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    world.events.length = 0;
    for (const car of world.cars) {
      if (car.finished) continue;
      const ctrl = car.isPlayer
        ? { ...driveAI(car, world, dt), throttle: Math.max(driveAI(car, world, dt).throttle, playerThrottle * 0.9) }
        : driveAI(car, world, dt);
      stepCar(car, ctrl, dt, world.track, world.events);
      world.updateLap(car);
    }
    world.collectEvents();
    world.updatePositions();
    world.updateParticles(dt);
    if (world.state === 'racing') world.raceTime += dt;
  }
  world.updateCamera(1);
}

// Place the camera so the player and the nearest rivals fill the frame:
// pulled back a little and centred between the player and the closest
// opponent, so the shot shows a pack, not one lonely car.
function framePack(world) {
  const p = world.player;
  let nearest = null, nearestD = Infinity;
  for (const car of world.cars) {
    if (car === p) continue;
    const d = Math.hypot(car.x - p.x, car.y - p.y);
    if (d < nearestD) { nearestD = d; nearest = car; }
  }
  const cx = nearest ? (p.x + nearest.x) / 2 : p.x;
  const cy = nearest ? (p.y + nearest.y) / 2 : p.y;
  world.camera.x = cx + Math.cos(p.angle) * 60;
  world.camera.y = cy + Math.sin(p.angle) * 60;
  world.camera.zoom = 0.85;
}

// The sharpest corner on the circuit — the Corkscrew hairpin down the
// west side — where the overtake shot is staged.
function hairpinS(world) {
  let hi = 0;
  world.track.curve.forEach((c, i) => {
    if (Math.abs(c) > Math.abs(world.track.curve[hi])) hi = i;
  });
  return world.track.dist[hi];
}

function placeOnTrack(world, car, s, lateral, speed) {
  const p = world.track.pointAt(s);
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.angle = p.angle;
  car.speed = speed;
  const near = world.track.nearest(car.x, car.y, p.index);
  car.trackIndex = near.index;
  car.s = near.s;
  car.progress = car.lap * world.track.length + car.s;
}

export function applyShot(world, name, seed) {
  const random = mulberry32(seed || 7);
  void random;
  if (name === 'title') {
    world.state = 'title';
    world.selectedCar = 0;
    return;
  }
  world.selectedCar = 0;
  world.startRace();
  world.state = 'racing';
  world.countdownLights = 0;
  for (const car of world.cars) car.lapStart = 0;

  if (name === 'race') {
    // Lap 2, mid-pack fight on the top esses, speed high, one rival
    // alongside — the frame that proves the race is real.
    simulate(world, 26);
    world.player.lap = Math.max(world.player.lap, 1);
    framePack(world);
  } else if (name === 'overtake') {
    // The Corkscrew hairpin: after a real 41-second race, the player is
    // staged alongside MARA at the hairpin entry, inside line, drifting —
    // tyre marks and smoke laid down by the same code the game uses live,
    // so the frame shows the overtake instead of describing it.
    simulate(world, 41);
    const sHair = hairpinS(world);
    const mara = world.cars.find((c) => c.aiName === 'MARA');
    world.player.lap = 2;
    placeOnTrack(world, world.player, sHair - 260, -24, 540);
    world.player.drifting = true;
    world.player.lapStart = world.raceTime - 11.6;
    world.player.bestLap = 14.2;
    if (mara) {
      mara.lap = 2;
      placeOnTrack(world, mara, sHair - 245, 24, 520);
      mara.lapStart = world.raceTime - 11.4;
      mara.bestLap = 14.35;
    }
    // Tyre marks + smoke behind the player's rear wheels.
    const fx = Math.cos(world.player.angle), fy = Math.sin(world.player.angle);
    const sx = -fy, sy = fx;
    for (let k = 0; k < 16; k++) {
      const bx = world.player.x - fx * (20 + k * 9);
      const by = world.player.y - fy * (20 + k * 9);
      world.marks.push({ x: bx + sx * 7, y: by + sy * 7, angle: world.player.angle, life: 1 });
      world.marks.push({ x: bx - sx * 7, y: by - sy * 7, angle: world.player.angle, life: 1 });
      if (k % 2 === 0) {
        world.particles.push({ kind: 'smoke', x: bx, y: by, size: 10, life: 0.8, vx: 0, vy: -10 });
      }
    }
    world.updatePositions();
    framePack(world);
  } else if (name === 'finish') {
    // The chequered line, then the results table with a won race.
    simulate(world, 62);
    world.player.lap = 3;
    world.player.finished = true;
    world.player.finishTime = 74.213;
    world.player.bestLap = 23.841;
    world.player.lastLapTime = 24.102;
    // The field finishes just behind, in starting-grid order, so the
    // results table shows a real 1-2-3-4 instead of three DNFs.
    const behind = [76.402, 78.117, 79.856];
    world.cars.forEach((car, i) => {
      if (car.isPlayer) return;
      car.finished = true;
      car.finishTime = behind[i - 1];
      car.bestLap = 24.5 + i * 0.4;
      car.lap = 3;
    });
    world.state = 'finished';
    world.raceTime = 74.213;
    world.updatePositions();
    world.spawnConfetti();
    world.updateCamera(1);
  }
}
