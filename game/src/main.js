// Boot: canvas, frame loop, URL modes. One job: start the game and keep
// it running. `?selftest=1` runs the race headless and prints SELFTEST;
// `?shot=<title|race|overtake|finish>&seed=7` stages a screenshot scene.

import { VIEW_W, VIEW_H } from './config.js';
import { World } from './world.js';
import { Input } from './input.js';
import { drawWorld, drawHUD, drawCountdown, drawTitle, drawResults } from './render.js';
import { applyShot } from './shots.js';
import { stepCar } from './physics.js';
import { driveAI } from './ai.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const world = new World();
const input = new Input(canvas);

function render() {
  if (world.state === 'title') {
    drawTitle(ctx, world);
  } else {
    drawWorld(ctx, world);
    if (world.state === 'countdown') drawCountdown(ctx, world);
    else if (world.state !== 'paused') drawHUD(ctx, world);
    if (world.state === 'finished') drawResults(ctx, world);
    if (world.state === 'paused') {
      ctx.fillStyle = 'rgba(8, 14, 26, 0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.font = '800 54px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
      ctx.font = '700 18px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillText('P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 40);
    }
  }
}

if (params.get('shot')) {
  // Screenshot mode: stage the scene, draw one frame, stop.
  applyShot(world, params.get('shot'), Number(params.get('seed') || 7));
  render();
  document.title = `shot:${params.get('shot')}`;
} else if (params.get('selftest')) {
  // Self-test: autopilot the whole field for 90 simulated seconds and
  // report whether laps, timing and finishing all work. No rendering
  // loop — the result is printed to the console and the title.
  const result = selfTest(world);
  console.log(result.line);
  document.title = result.ok ? 'SELFTEST OK' : 'SELFTEST FAIL';
  render();
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    world.update(input, dt);
    render();
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Drive the player's car with the AI brain and check the race completes.
function selfTest(world) {
  world.selectedCar = 0;
  world.startRace();
  world.state = 'racing';
  for (const car of world.cars) car.lapStart = 0;
  const dt = 1 / 60;
  let frames = 0;
  let errors = 0;
  const maxFrames = 90 * 60;
  try {
    while (frames < maxFrames && !world.cars.every((c) => c.finished)) {
      world.events.length = 0;
      for (const car of world.cars) {
        if (car.finished) continue;
        stepCar(car, driveAI(car, world, dt), dt, world.track, world.events);
        world.updateLap(car);
      }
      world.collectEvents();
      world.updatePositions();
      world.updateParticles(dt);
      world.raceTime += dt;
      frames++;
    }
  } catch (e) {
    errors++;
    console.error('SELFTEST ERROR', e);
  }
  const finished = world.cars.filter((c) => c.finished).length;
  const lapsOk = world.cars.every((c) => c.lap >= 3 || c.finished);
  const timesOk = world.cars.every((c) => !c.finished || (c.bestLap > 5 && c.bestLap < 120));
  const ok = errors === 0 && finished >= 1 && lapsOk && timesOk;
  const line = `SELFTEST ${ok ? 'OK' : 'FAIL'} frames=${frames} errors=${errors} finished=${finished}/4 `
    + `playerLap=${world.player.lap} bestLap=${world.player.bestLap ? world.player.bestLap.toFixed(2) : 'none'} `
    + `positions=${world.positions.map((c) => (c.isPlayer ? 'YOU' : c.aiName)).join('>')}`;
  return { ok, line };
}
