// AI drivers: each opponent steers at a lookahead point on its own
// racing line, brakes for the sharpest corner it can see ahead, and lifts
// off when it is about to run into the car in front. Rubber-banding keeps
// the field close for a whole race without ever looking like a cheat.

import { wrapAngle } from './physics.js';
import { RUBBER_BAND_GAIN, RUBBER_BAND_LOSS, RUBBER_BAND_RANGE } from './config.js';

// How fast a car may enter a corner of this sharpness (curve = radians of
// turn per centreline sample, ~15 world units). A hairpin (curve ~0.10)
// means ~300 u/s; a sweeper (~0.02) means ~670; a gentle bend means flat
// out. Calibrated so the AI brakes late but still makes the apex.
function cornerSpeed(curve) {
  if (curve <= 0.003) return 980;
  return Math.max(290, Math.min(980, Math.sqrt(9000 / curve)));
}

export function driveAI(car, world, dt) {
  const track = world.track;
  const def = car.def;
  // The player's car has no AI personality; autopilot (self-test and
  // screenshot scenes) drives it with a middle-of-the-road nerve.
  const skill = car.aiSkill || { nerve: 0.97, aggression: 0.7 };

  // --- where to aim: a point ahead on the racing line ------------------
  const lookAhead = 60 + Math.abs(car.speed) * 0.55;
  const aim = track.pointAt(car.s + lookAhead);
  // Racing line: cut toward the inside of the corner ahead. The sign of
  // the curve tells which side is inside.
  const aheadCurve = track.maxCurveAhead(car.s, lookAhead + 120);
  const curveSign = (() => {
    const idx = track.pointAt(car.s + lookAhead).index;
    return track.curve[idx] >= 0 ? 1 : -1;
  })();
  const lineOffset = -curveSign * Math.min(26, aheadCurve * 900);
  const aimX = aim.x - Math.sin(aim.angle) * lineOffset;
  const aimY = aim.y + Math.cos(aim.angle) * lineOffset;

  const wantAngle = Math.atan2(aimY - car.y, aimX - car.x);
  const angleError = wrapAngle(wantAngle - car.angle);
  const steer = Math.max(-1, Math.min(1, angleError * 2.4));

  // --- how fast: slowest corner in view, scaled by nerve --------------
  const targetSpeed = cornerSpeed(aheadCurve) * skill.nerve
    * rubberBand(car, world);
  let throttle = 0, brake = 0;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed * 1.04) brake = 0.9;

  // --- traffic: don't punt the car ahead -------------------------------
  for (const other of world.cars) {
    if (other === car || other.finished) continue;
    const dx = other.x - car.x, dy = other.y - car.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 110 && dist > 1) {
      const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      if (ahead > 0) {
        // Lift, and steer a car-width to the side that is freer.
        throttle = Math.min(throttle, 0.25);
        const side = (dx * -Math.sin(car.angle) + dy * Math.cos(car.angle)) > 0 ? -1 : 1;
        return { throttle, brake: 0.2, steer: Math.max(-1, Math.min(1, steer + side * 0.35)) };
      }
    }
  }
  return { throttle, brake, steer };
}

// Small speed nudge toward the player's progress: behind gains, ahead
// gives a little back. Capped, so skill still decides the race.
function rubberBand(car, world) {
  const player = world.player;
  if (!player || player === car) return 1;
  const gap = player.progress - car.progress;
  const f = Math.max(-1, Math.min(1, gap / RUBBER_BAND_RANGE));
  return 1 + (f > 0 ? f * RUBBER_BAND_GAIN : f * RUBBER_BAND_LOSS);
}
