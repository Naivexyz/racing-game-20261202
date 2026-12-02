// Race world: the state machine (title → countdown → racing → finished),
// laps, timing, positions, particles and the camera. One job: own the
// race. Physics moves the cars; rendering draws them; this file decides
// what a lap, a finish and a win mean.

import { Track } from './track.js';
import { createCar, stepCar } from './physics.js';
import { driveAI } from './ai.js';
import { SoundBank } from './audio.js';
import {
  RACE_LAPS, OPPONENT_COUNT, COUNTDOWN_SECONDS, CARS, AI_SKILL,
  DECOR_SEED, DECOR_TREES, DECOR_ROCKS, ROAD_HALF_WIDTH, VIEW_W, VIEW_H,
} from './config.js';
import { mulberry32 } from './random.js';

export class World {
  constructor() {
    this.track = new Track();
    this.sound = new SoundBank();
    this.state = 'title'; // title | countdown | racing | finished | paused
    this.selectedCar = 0;
    this.cars = [];
    this.player = null;
    this.positions = [];
    this.raceTime = 0;
    this.countdown = 0;
    this.countdownLights = 3;
    this.lastBeep = -1;
    this.marks = [];
    this.particles = [];
    this.decor = this.makeDecor();
    this.camera = { x: 1900, y: 2150, zoom: 1 };
    this.carButtons = [];
    this.startButton = null;
    this.againButton = null;
    this.events = [];
    this.pausedFrom = null;
    this.seed = DECOR_SEED;
  }

  makeDecor() {
    const random = mulberry32(DECOR_SEED);
    const trees = [], rocks = [];
    const b = this.track.bounds;
    let guard = 0;
    while (trees.length < DECOR_TREES && guard++ < 4000) {
      const x = b.minX - 150 + random() * (b.maxX - b.minX + 500);
      const y = b.minY - 150 + random() * (b.maxY - b.minY + 300);
      if (this.track.nearest(x, y, 0).dist > ROAD_HALF_WIDTH + 70) {
        trees.push({ x, y });
      }
    }
    guard = 0;
    while (rocks.length < DECOR_ROCKS && guard++ < 2000) {
      const x = b.minX - 100 + random() * (b.maxX - b.minX + 300);
      const y = b.minY - 100 + random() * (b.maxY - b.minY + 200);
      if (this.track.nearest(x, y, 0).dist > ROAD_HALF_WIDTH + 50) {
        rocks.push({ x, y, r: 6 + random() * 12 });
      }
    }
    return { trees, rocks };
  }

  // Line the four cars up on the grid behind the start line.
  startRace() {
    const start = this.track.pointAt(0);
    const nx = -Math.sin(start.angle), ny = Math.cos(start.angle);
    const fx = Math.cos(start.angle), fy = Math.sin(start.angle);
    const defs = [CARS[this.selectedCar],
      ...CARS.filter((_, i) => i !== this.selectedCar)];
    this.cars = defs.map((def, i) => {
      const row = Math.floor(i / 2);       // two rows on the grid
      const col = i % 2;                    // left / right of the centreline
      const x = start.x - fx * (30 + row * 62) + nx * (col === 0 ? -34 : 34);
      const y = start.y - fy * (30 + row * 62) + ny * (col === 0 ? -34 : 34);
      const car = createCar(def, x, y, start.angle);
      car.isPlayer = i === 0;
      if (!car.isPlayer) {
        car.aiName = AI_SKILL[(i - 1) % AI_SKILL.length].name;
        car.aiSkill = AI_SKILL[(i - 1) % AI_SKILL.length];
      }
      const near = this.track.nearest(x, y, 0);
      car.trackIndex = near.index;
      car.s = near.s;
      return car;
    });
    this.player = this.cars[0];
    this.positions = this.cars.slice();
    this.raceTime = 0;
    this.marks = [];
    this.particles = [];
    this.state = 'countdown';
    this.countdown = COUNTDOWN_SECONDS + 0.6;
    this.countdownLights = 3;
    this.lastBeep = -1;
    this.sound.unlock();
  }

  // One frame. `input` is the Input instance; `dt` seconds, clamped by caller.
  update(input, dt) {
    if (this.state === 'title') {
      this.updateTitle(input);
      return;
    }
    if (this.state === 'paused') {
      if (input.wasPressed('p', 'escape')) this.state = this.pausedFrom || 'racing';
      return;
    }
    if (input.wasPressed('p', 'escape') && (this.state === 'racing' || this.state === 'countdown')) {
      this.pausedFrom = this.state;
      this.state = 'paused';
      return;
    }
    if (input.wasPressed('m')) this.sound.toggleMute();
    if (input.wasPressed('r') && (this.state === 'racing' || this.state === 'finished' || this.state === 'countdown')) {
      this.startRace();
      return;
    }

    if (this.state === 'countdown') {
      this.countdown -= dt;
      const lights = Math.max(0, Math.ceil(this.countdown - 0.6));
      if (lights !== this.countdownLights) {
        this.countdownLights = lights;
        this.sound.countdownBeep(lights === 0);
      }
      if (this.countdown <= 0) {
        this.state = 'racing';
        for (const car of this.cars) car.lapStart = 0;
      }
      this.updateCamera(dt);
      return;
    }

    if (this.state === 'racing' || this.state === 'finished') {
      // The clock runs until every car is home, so the cars behind the
      // winner still get real finish times instead of the frozen one.
      if (this.state === 'racing' || !this.cars.every((c) => c.finished)) this.raceTime += dt;
      this.events.length = 0;
      for (const car of this.cars) {
        if (car.finished) continue;
        const ctrl = car.isPlayer ? input.drive() : driveAI(car, this, dt);
        stepCar(car, ctrl, dt, this.track, this.events);
        this.updateLap(car);
      }
      this.collectEvents();
      this.updatePositions();
      this.updateParticles(dt);
      this.updateCamera(dt);
      this.sound.update(this.player.speed, this.player.drifting, this.state === 'racing');
      if (this.state === 'racing' && this.player.finished) {
        this.state = 'finished';
        this.sound.beep(660, 0.15);
        this.sound.beep(880, 0.2, 0.15);
        this.sound.beep(1320, 0.4, 0.3);
        this.spawnConfetti();
      }
      if (this.state === 'finished') {
        const click = input.takeClick();
        if (click && this.againButton
          && click.x >= this.againButton.x && click.x <= this.againButton.x + this.againButton.w
          && click.y >= this.againButton.y && click.y <= this.againButton.y + this.againButton.h) {
          this.state = 'title';
        }
      }
    }
  }

  updateTitle(input) {
    const click = input.takeClick();
    if (click) {
      for (const b of this.carButtons) {
        if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
          this.selectedCar = b.car;
          this.sound.unlock();
          this.sound.beep(520, 0.08);
        }
      }
      if (this.startButton
        && click.x >= this.startButton.x && click.x <= this.startButton.x + this.startButton.w
        && click.y >= this.startButton.y && click.y <= this.startButton.y + this.startButton.h) {
        this.sound.unlock();
        this.startRace();
      }
    }
    if (input.wasPressed('enter', ' ')) {
      this.sound.unlock();
      this.startRace();
    }
    // Title-screen camera drifts slowly over the circuit overview.
    this.camera.x = 2000 + Math.sin(performance.now() / 9000) * 260;
    this.camera.y = 1250;
  }

  // A lap counts only after the car passed halfway, so cutting the start
  // line backwards or spinning on it can never fake a lap. The first
  // crossing starts lap 1 (it is the start, not a completed lap); later
  // crossings complete laps.
  updateLap(car) {
    const prevS = car.prevS ?? car.s;
    if (car.s > this.track.length * 0.5) car.crossedHalf = true;
    if (prevS > this.track.length * 0.8 && car.s < this.track.length * 0.2 && car.crossedHalf) {
      car.crossedHalf = false;
      if (!car.started) {
        car.started = true;
        car.lapStart = this.raceTime;
        car.prevS = car.s;
        car.progress = car.lap * this.track.length + car.s;
        return;
      }
      car.lap += 1;
      const lapTime = this.raceTime - car.lapStart;
      car.lastLapTime = lapTime;
      if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = this.raceTime;
      if (car.lap >= RACE_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = this.raceTime;
      }
    }
    car.prevS = car.s;
    car.progress = car.lap * this.track.length + car.s;
  }

  updatePositions() {
    this.positions = this.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  collectEvents() {
    for (const e of this.events) {
      if (e.type === 'mark') {
        this.marks.push({ x: e.x, y: e.y, angle: e.angle, life: 1 });
        if (this.marks.length > 420) this.marks.splice(0, this.marks.length - 420);
      } else if (e.type === 'smoke') {
        this.particles.push({ kind: 'smoke', x: e.x, y: e.y, size: 9, life: 1, vx: 0, vy: -14 });
      } else if (e.type === 'spark') {
        for (let i = 0; i < 4; i++) {
          this.particles.push({
            kind: 'spark', x: e.x, y: e.y, size: 2, life: 1,
            vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260,
          });
        }
      } else if (e.type === 'dust') {
        this.particles.push({ kind: 'dust', x: e.x, y: e.y, size: 7, life: 1, vx: 0, vy: 0 });
      }
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      p.life -= dt * (p.kind === 'smoke' ? 0.9 : 1.8);
      if (p.kind === 'confetti') p.rot = (p.rot || 0) + dt * 6;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const m of this.marks) m.life -= dt * 0.05;
    this.marks = this.marks.filter((m) => m.life > 0);
  }

  spawnConfetti() {
    const colors = ['#ffd76a', '#37e0a0', '#ff4d6d', '#4db2ff', '#fff'];
    for (let i = 0; i < 130; i++) {
      this.particles.push({
        kind: 'confetti', x: this.player.x + (Math.random() - 0.5) * 700,
        y: this.player.y + (Math.random() - 0.5) * 420, size: 4, life: 1 + Math.random(),
        vx: (Math.random() - 0.5) * 60, vy: 30 + Math.random() * 50,
        rot: Math.random() * 6, color: colors[i % colors.length],
      });
    }
  }

  updateCamera(dt) {
    if (!this.player) return;
    const look = 0.35;
    const tx = this.player.x + Math.cos(this.player.angle) * this.player.speed * look;
    const ty = this.player.y + Math.sin(this.player.angle) * this.player.speed * look;
    const k = Math.min(1, dt * 4.5);
    this.camera.x += (tx - this.camera.x) * k;
    this.camera.y += (ty - this.camera.y) * k;
    this.camera.zoom = 1;
  }
}
