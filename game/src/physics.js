// Car physics: one step of driving. Throttle, brake and steering go in;
// a new position, heading, speed and a set of "what just happened" flags
// (drifting, scraping the wall, off the asphalt) come out. The world reads
// the flags to spawn tyre marks, smoke and sparks — physics never draws.

import { ROAD_HALF_WIDTH, CAR_LENGTH, CAR_WIDTH } from './config.js';

export function createCar(def, x, y, angle) {
  return {
    def, x, y, angle,
    speed: 0,           // world units / second, forward along heading
    slip: 0,            // lateral slide velocity (drift)
    steerVisual: 0,     // smoothed steering for the drawn front wheels
    drifting: false,
    scraping: false,
    offRoad: false,
    trackIndex: 0,      // nearest centreline sample, kept warm for lookups
    s: 0,               // distance along the track at that sample
    lap: 0,             // laps completed (0 = first lap)
    progress: 0,        // lap * trackLength + s, for race positions
    finished: false,
    finishTime: null,
    lastLapTime: null,
    bestLap: null,
    lapStart: 0,
    crossedHalf: false, // passed the halfway checkpoint this lap
  };
}

// Keep an angle in (-PI, PI].
export function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  return a;
}

// `input`: { throttle 0..1, brake 0..1, steer -1..1 }.
// `track`: the Track; `events`: an array the step may push {type, x, y}
// into (tyre marks, smoke, sparks) for the world to keep.
export function stepCar(car, input, dt, track, events) {
  const def = car.def;
  const speed = car.speed;

  // --- longitudinal: engine, brakes, drag, reverse -------------------
  if (input.throttle > 0) {
    // Acceleration fades as the car nears its top speed.
    const headroom = Math.max(0, 1 - speed / def.topSpeed);
    car.speed += def.accel * headroom * input.throttle * dt;
  }
  if (input.brake > 0) {
    if (speed > 20) car.speed -= def.brake * input.brake * dt;
    else car.speed -= 260 * input.brake * dt; // reverse, capped below
  }
  // Drag + rolling resistance; stronger off the asphalt.
  const drag = car.offRoad ? 0.55 : 0.12;
  car.speed -= car.speed * drag * dt;
  car.speed = Math.max(-140, Math.min(def.topSpeed * 1.04, car.speed));

  // --- steering: the faster you go, the less the wheels turn ---------
  const steerAuthority = 1 / (1 + Math.abs(speed) / 620);
  const steerAngle = input.steer * 0.52 * steerAuthority * def.steer;
  const turnRate = (speed / 52) * Math.tan(steerAngle) * def.grip;
  car.angle = wrapAngle(car.angle + turnRate * dt);
  car.steerVisual += (input.steer - car.steerVisual) * Math.min(1, dt * 10);

  // --- drift: hard steering at speed breaks the rear loose ------------
  const wantDrift = Math.abs(input.steer) > 0.72 && Math.abs(speed) > 430;
  car.drifting = wantDrift;
  const targetSlip = wantDrift ? input.steer * Math.abs(speed) * 0.24 : 0;
  car.slip += (targetSlip - car.slip) * Math.min(1, dt * (wantDrift ? 5 : 8));
  if (wantDrift) car.speed -= Math.abs(car.slip) * 0.10 * dt;

  // --- integrate: heading + sideways slide ---------------------------
  const forwardX = Math.cos(car.angle), forwardY = Math.sin(car.angle);
  const sideX = -forwardY, sideY = forwardX;
  car.x += (forwardX * car.speed + sideX * car.slip) * dt;
  car.y += (forwardY * car.speed + sideY * car.slip) * dt;

  // --- track limits: walls bite, grass drags --------------------------
  const near = track.nearest(car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.s = near.s;
  car.offRoad = near.dist > ROAD_HALF_WIDTH;
  car.scraping = false;
  const wallLimit = ROAD_HALF_WIDTH + CAR_WIDTH * 0.42;
  if (near.dist > wallLimit) {
    // Push the car back inside and kill the velocity into the wall.
    const p = track.samples[near.index];
    const nx = (car.x - p[0]) / near.dist, ny = (car.y - p[1]) / near.dist;
    car.x = p[0] + nx * wallLimit;
    car.y = p[1] + ny * wallLimit;
    const intoWall = (forwardX * car.speed + sideX * car.slip) * nx
      + (forwardY * car.speed + sideY * car.slip) * ny;
    if (intoWall > 0) {
      car.speed *= 0.86;
      car.slip *= 0.4;
      car.scraping = true;
      if (events) {
        events.push({ type: 'spark', x: car.x + nx * 12, y: car.y + ny * 12 });
      }
    }
  }
  if (car.offRoad) {
    car.speed *= Math.max(0, 1 - 1.6 * dt); // grass scrubs speed hard
    if (Math.abs(car.speed) > 200 && events && Math.random() < 0.35) {
      events.push({ type: 'dust', x: car.x, y: car.y });
    }
  }
  if (car.drifting && events && Math.abs(car.speed) > 300) {
    // Two rear-tyre marks + a puff of smoke, every step while drifting.
    const bx = car.x - forwardX * CAR_LENGTH * 0.42;
    const by = car.y - forwardY * CAR_LENGTH * 0.42;
    events.push({ type: 'mark', x: bx + sideX * 7, y: by + sideY * 7, angle: car.angle });
    events.push({ type: 'mark', x: bx - sideX * 7, y: by - sideY * 7, angle: car.angle });
    events.push({ type: 'smoke', x: bx, y: by });
  }
}
