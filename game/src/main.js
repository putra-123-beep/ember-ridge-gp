// Boot, fixed-step loop, screens, ?selftest=1 and ?shot= staging.
import { CFG, clamp, wrapAngle } from './config.js';
import { createWorld, step, player, aiInput } from './world.js';
import { render, cameraFor } from './render.js';
import { createInput } from './input.js';
import { AudioSys } from './audio.js';
import { setupShot } from './shots.js';
import { sampleAt } from './track.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CFG.W;
canvas.height = CFG.H;
const statusEl = document.getElementById('status');
const testEl = document.getElementById('selftest');

window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String((e && e.message) || e)));

let world = createWorld(seed);
let maxSpeedKmh = 0;

function debugState(world, paused) {
  const p = player(world);
  const tp = sampleAt(world.track, p.idx + 25);
  const n = world.track.pts[p.idx];
  const kmh = Math.round(Math.abs(p.speed) * CFG.KMH);
  if (kmh > maxSpeedKmh) maxSpeedKmh = kmh;
  return {
    state: world.state, paused, lap: p.lap, pos: p.pos,
    speedKmh: kmh, maxSpeedKmh, time: world.time, total: p.total,
    heading: p.ang,
    targetAng: Math.atan2(tp.y - p.y, tp.x - p.x),
    toTrack: Math.atan2(n.y - p.y, n.x - p.x),
    offTrack: p.offTrack, finished: p.finished,
    errors: window.__errors.length,
  };
}
window.__debug = debugState(world, false);

// ---------------- self-tests (?selftest=1) ----------------
function simSeconds(w, secs, input) {
  const n = Math.round(secs * 60);
  for (let i = 0; i < n; i++) {
    const inp = typeof input === 'function' ? input(w) : (input === undefined ? null : input);
    step(w, 1 / 60, inp);
  }
}

function runSelfTests() {
  const results = [];
  const t = (name, fn) => {
    try {
      const detail = fn();
      results.push({ name, pass: detail.pass, detail: detail.info || '' });
    } catch (e) {
      results.push({ name, pass: false, detail: 'threw ' + e.message });
    }
  };
  t('fresh state', () => {
    const w = createWorld(1);
    const p = player(w);
    return { pass: w.cars.length === 4 && p.lap === 1 && p.pos === 4 && w.time === 0 && w.state === 'title',
      info: 'cars=' + w.cars.length + ' lap=' + p.lap + ' pos=' + p.pos };
  });
  t('determinism', () => {
    const a = createWorld(7), b = createWorld(7);
    a.state = 'race'; b.state = 'race';
    simSeconds(a, 10); simSeconds(b, 10);
    let same = true;
    for (let i = 0; i < 4; i++) {
      same = same && a.cars[i].x === b.cars[i].x && a.cars[i].y === b.cars[i].y &&
        a.cars[i].total === b.cars[i].total && a.cars[i].speed === b.cars[i].speed;
    }
    return { pass: same, info: '10s autopilot, identical positions' };
  });
  t('throttle >100 km/h', () => {
    const w = createWorld(1);
    w.state = 'race';
    const p = player(w);
    p.x = 950; p.y = 250; p.ang = 0; p.speed = 0;
    // Full throttle, AI steering so the car stays on the straight.
    simSeconds(w, 5, (w2) => ({ up: true, down: false, steer: aiInput(w2, player(w2)).steer }));
    const kmh = Math.abs(p.speed) * CFG.KMH;
    return { pass: kmh > 100, info: Math.round(kmh) + ' km/h after 5s' };
  });
  t('steering', () => {
    const w = createWorld(1);
    w.state = 'race';
    const p = player(w);
    p.x = 950; p.y = 250; p.ang = 0; p.speed = 0;
    simSeconds(w, 2, { up: true, down: false, steer: 0 });
    const before = p.ang;
    simSeconds(w, 1, { up: true, down: false, steer: 1 });
    const turn = Math.abs(wrapAngle(p.ang - before));
    return { pass: turn > 0.3, info: 'turned ' + turn.toFixed(2) + ' rad in 1s' };
  });
  t('grass slower than asphalt', () => {
    const mk = (off) => {
      const w = createWorld(1);
      w.state = 'race';
      const p = player(w);
      p.x = 950; p.y = 250; p.ang = 0; p.speed = 0;
      if (off) { p.y += 130; }
      simSeconds(w, 3, { up: true, down: false, steer: 0 });
      return p.total;
    };
    const a = mk(false), g = mk(true);
    return { pass: a > g * 1.5, info: 'asphalt ' + Math.round(a) + ' vs grass ' + Math.round(g) };
  });
  t('lap 1 completes', () => {
    const w = createWorld(1);
    w.state = 'race';
    simSeconds(w, 40);
    return { pass: player(w).lap >= 2, info: 'lap=' + player(w).lap + ' after 40s' };
  });
  t('3-lap finish', () => {
    const w = createWorld(1);
    w.state = 'race';
    let done = false;
    for (let i = 0; i < 120 && !done; i++) { simSeconds(w, 1); done = player(w).finished; }
    const p = player(w);
    return { pass: done, info: done ? 'finished ' + p.finishTime.toFixed(2) + 's' : 'not finished in 120s' };
  });
  t('rivals advance', () => {
    const w = createWorld(1);
    w.state = 'race';
    simSeconds(w, 10);
    const ok = w.cars.filter((c) => !c.isPlayer).every((c) => c.total > 0);
    return { pass: ok, info: w.cars.filter((c) => !c.isPlayer).map((c) => c.name + ':' + Math.round(c.total)).join(' ') };
  });
  t('no NaN in 60s', () => {
    const w = createWorld(1);
    w.state = 'race';
    simSeconds(w, 60);
    const ok = w.cars.every((c) =>
      Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.ang) &&
      Number.isFinite(c.speed) && Number.isFinite(c.total));
    return { pass: ok, info: '60s autopilot, all values finite' };
  });
  t('reset', () => {
    const a = createWorld(1);
    a.state = 'race';
    simSeconds(a, 5);
    const b = createWorld(1);
    const p = player(b);
    return { pass: p.total === -40 && b.time === 0 && b.state === 'title',
      info: 'fresh world total=' + p.total + ' time=' + b.time };
  });
  const passed = results.filter((r) => r.pass).length;
  const lines = results.map((r) => (r.pass ? 'PASS' : 'FAIL') + ' ' + r.name + (r.detail ? ' — ' + r.detail : ''));
  lines.push('SELFTEST ' + passed + '/' + results.length + ' PASS');
  const text = lines.join('\n');
  if (testEl) testEl.textContent = text;
  for (const line of lines) console.log(line);
  document.title = 'SELFTEST ' + passed + '/' + results.length;
  window.__selftestDone = true;
  window.__selftestPassed = passed;
  window.__selftestTotal = results.length;
  return passed;
}

// ---------------- normal game ----------------
const audio = new AudioSys();
let paused = false;
let lastBeep = -1;
let lastStatus = 0;

const input = createInput(() => { audio.ensure(); audio.resume(); });

function startRace() {
  world.state = 'countdown';
  world.countdownT = 3.0;
  world.time = 0;
  lastBeep = -1;
}

function readPlayerInput() {
  const p = player(world);
  let up = input.held.has('up');
  let down = input.held.has('down');
  let steer = 0;
  if (input.held.has('left')) steer -= 1;
  if (input.held.has('right')) steer += 1;
  const ptr = input.pointer();
  if (ptr.down) {
    up = true;
    const rect = canvas.getBoundingClientRect();
    const sx = (ptr.x - rect.left) * (CFG.W / rect.width);
    const sy = (ptr.y - rect.top) * (CFG.H / rect.height);
    const view = cameraFor(world, 'race');
    const wx = view.cx + (sx - CFG.W / 2) / view.scale;
    const wy = view.cy + (sy - CFG.H / 2) / view.scale;
    const desired = Math.atan2(wy - p.y, wx - p.x);
    steer = clamp(wrapAngle(desired - p.ang) * 2.5, -1, 1);
  }
  return { up, down, steer: clamp(steer, -1, 1) };
}

function drainEvents() {
  for (const ev of world.events) {
    if (ev === 'lap') audio.lapChime();
    if (ev === 'finish') audio.fanfare();
  }
  world.events.length = 0;
}

function tick(dt) {
  if (input.consume('start') && world.state === 'title') startRace();
  if (input.consume('restart') && world.state !== 'title') {
    world = createWorld(seed);
    startRace();
  }
  if (input.consume('pause') && (world.state === 'race' || world.state === 'countdown')) {
    paused = !paused;
  }
  if (input.consume('mute')) audio.muted = !audio.muted;
  if (paused) return;
  if (world.state === 'countdown') {
    world.countdownT -= dt;
    const n = Math.ceil(world.countdownT);
    if (n !== lastBeep) { lastBeep = n; audio.countBeep(n <= 0); }
    if (world.countdownT <= -0.6) { world.state = 'race'; world.time = 0; }
    return;
  }
  if (world.state === 'race') {
    step(world, dt, readPlayerInput());
    drainEvents();
    const p = player(world);
    audio.setEngine(Math.min(1, Math.abs(p.speed) / p.topSpeed), p.skid);
    if (world.time - lastStatus > 1) {
      lastStatus = world.time;
      if (statusEl) {
        statusEl.textContent = 'Lap ' + p.lap + ' of ' + CFG.LAPS + ', position ' + p.pos +
          ', ' + Math.round(Math.abs(p.speed) * CFG.KMH) + ' kilometres per hour.';
      }
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - (frame.last || now)) / 1000);
  frame.last = now;
  frame.acc = (frame.acc || 0) + dt;
  while (frame.acc >= 1 / 60) {
    frame.acc -= 1 / 60;
    tick(1 / 60);
  }
  const mode = world.state === 'title' ? 'title' : 'race';
  const view = cameraFor(world, mode);
  view.paused = paused;
  render(ctx, world, view);
  window.__debug = debugState(world, paused);
}

// ---------------- entry ----------------
if (params.has('selftest')) {
  runSelfTests();
} else if (params.has('shot')) {
  const name = params.get('shot') || 'race';
  setupShot(world, name);
  const view = cameraFor(world, 'race');
  if (world.camTotal !== undefined) {
    const c = sampleAt(world.track, world.camTotal);
    view.cx = c.x;
    view.cy = c.y;
  }
  render(ctx, world, view);
  window.__debug = debugState(world, false);
  window.__shotDone = true;
  console.log('SHOT ' + name + ' ready');
} else {
  requestAnimationFrame(frame);
}
