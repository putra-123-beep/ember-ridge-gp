// Rules: physics, laps, positions, AI rivals, collisions, skid marks.
// Pure simulation — no rendering, no sound, no Math.random (deterministic).
import { CFG, clamp, wrapAngle } from './config.js';
import { buildTrack, nearest, sampleAt, maxCurvAhead } from './track.js';
import { mulberry32 } from './random.js';

export function makeCar(def, track, total, lane) {
  const idx = ((Math.round(total) % track.S) + track.S) % track.S;
  const p = sampleAt(track, idx);
  const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
  return {
    name: def.name, color: def.color, topSpeed: def.topSpeed, lane,
    x: p.x + nx * lane, y: p.y + ny * lane, ang: p.ang, speed: 0,
    idx, lat: lane, total, prevTotal: total, lap: 1,
    finished: false, finishTime: 0, bestLap: Infinity, lastLap: 0,
    lapStart: 0, offTrack: false, skid: false, pos: 4, isPlayer: false,
  };
}

export function createWorld(seed) {
  const track = buildTrack();
  const rng = mulberry32(seed);
  const grid = [CFG.RIVALS[0], CFG.RIVALS[1], CFG.RIVALS[2], CFG.PLAYER];
  const cars = [];
  for (let i = 0; i < 4; i++) {
    const total = -(CFG.GRID_GAP * (i + 1));
    const lane = (i % 2 === 0 ? -1 : 1) * 26;
    const car = makeCar(grid[i], track, total, lane);
    car.isPlayer = i === 3;
    car.pos = i + 1;
    cars.push(car);
  }
  return {
    seed, track, rng, cars,
    state: 'title', // title | countdown | race | finished
    countdownT: 0,
    time: 0,
    marks: [],
    autopilot: false,
    events: [], // 'lap' | 'final' | 'finish' — main consumes these for sound
  };
}

export function player(world) {
  return world.cars.find((c) => c.isPlayer);
}

// AI: chase a centreline point ahead on your own lane, brake for corners
// by how sharp the bend ahead is. ASH is fastest, ROOK slowest.
export function aiInput(world, car) {
  const look = Math.round(6 + Math.abs(car.speed) * 0.035);
  const tp = sampleAt(world.track, car.idx + look);
  const nx = -Math.sin(tp.ang), ny = Math.cos(tp.ang);
  const tx = tp.x + nx * car.lane, ty = tp.y + ny * car.lane;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desired - car.ang);
  const steer = clamp(diff * 2.5, -1, 1);
  const corner = maxCurvAhead(world.track, car.idx, 40);
  const targetSpeed = car.topSpeed * clamp(1 - corner * 90, 0.42, 1);
  return {
    up: car.speed < targetSpeed,
    down: car.speed > targetSpeed * 1.08,
    steer,
  };
}

function stepCar(world, car, input, dt) {
  const C = CFG.CAR;
  const off = Math.abs(car.lat) > CFG.TRACK.halfWidth;
  car.offTrack = off;
  if (input.up) car.speed += C.accel * dt * (off ? C.grassThrottle : 1);
  if (input.down) {
    if (car.speed > 20) car.speed -= C.brake * dt;
    else car.speed -= C.accel * 0.6 * dt;
  }
  const drag = off ? C.grassDrag : C.drag;
  car.speed -= car.speed * drag * dt;
  if (car.speed > car.topSpeed) car.speed = car.topSpeed;
  if (car.speed < -C.reverseMax) car.speed = -C.reverseMax;
  const spdFrac = Math.min(1, Math.abs(car.speed) / car.topSpeed);
  const spdFactor = Math.min(1, Math.abs(car.speed) / 120);
  const turnRate = input.steer * C.turn * (1 - 0.45 * spdFrac) * spdFactor * (car.speed >= 0 ? 1 : -1);
  car.ang = wrapAngle(car.ang + turnRate * dt);
  car.x += Math.cos(car.ang) * car.speed * dt;
  car.y += Math.sin(car.ang) * car.speed * dt;
  car.skid = Math.abs(input.steer) > 0.6 && Math.abs(car.speed) > 320;
  if (car.skid) {
    const bx = car.x - Math.cos(car.ang) * 14, by = car.y - Math.sin(car.ang) * 14;
    world.marks.push({ x: bx, y: by, a: car.ang });
    if (world.marks.length > 800) world.marks.splice(0, world.marks.length - 800);
  }
  const n = nearest(world.track, car.x, car.y);
  let dIdx = n.idx - car.idx;
  if (dIdx > 360) dIdx -= world.track.S;
  if (dIdx < -360) dIdx += world.track.S;
  car.idx = n.idx;
  car.lat = n.lat;
  car.prevTotal = car.total;
  car.total += dIdx;
  if (world.state === 'race' && !car.finished) {
    const newLap = Math.floor(car.total / world.track.S) + 1;
    if (newLap > car.lap && car.total > 0) {
      const lapTime = world.time - car.lapStart;
      car.lastLap = lapTime;
      if (lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = world.time;
      car.lap = Math.min(newLap, CFG.LAPS);
      if (car.isPlayer) {
        if (newLap > CFG.LAPS) world.events.push('finish');
        else world.events.push('lap');
        if (newLap === CFG.LAPS) world.events.push('final');
      }
      if (newLap > CFG.LAPS) {
        car.finished = true;
        car.finishTime = world.time;
        if (car.isPlayer) world.state = 'finished';
      }
    }
  }
}

function collide(world) {
  const cars = world.cars;
  const min = CFG.CAR.radius * 2;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < min) {
        const nx = dx / d, ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const sa = a.speed, sb = b.speed;
        a.speed = 0.88 * sa + 0.12 * sb;
        b.speed = 0.88 * sb + 0.12 * sa;
      }
    }
  }
}

function updatePositions(world) {
  const sorted = [...world.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  sorted.forEach((c, i) => { c.pos = i + 1; });
}

// Advance the race one fixed step. playerInput is {up,down,steer} or null
// (null = autopilot drives the player too, used by shots and self-tests).
export function step(world, dt, playerInput) {
  if (world.state !== 'race') return;
  world.time += dt;
  const p = player(world);
  for (const car of world.cars) {
    const input = car.isPlayer
      ? (playerInput || aiInput(world, car))
      : aiInput(world, car);
    stepCar(world, car, input, dt);
  }
  collide(world);
  updatePositions(world);
}

// Place a car at a given track progress (for staged screenshots).
export function placeCarAtTotal(world, car, total, speed, lane) {
  car.total = total;
  car.prevTotal = total;
  car.lap = Math.min(Math.floor(total / world.track.S) + 1, CFG.LAPS);
  if (car.lap < 1) car.lap = 1;
  car.lapStart = 0;
  car.speed = speed;
  if (lane !== undefined) car.lane = lane;
  const idx = ((Math.round(total) % world.track.S) + world.track.S) % world.track.S;
  const pt = sampleAt(world.track, idx);
  const nx = -Math.sin(pt.ang), ny = Math.cos(pt.ang);
  car.x = pt.x + nx * car.lane;
  car.y = pt.y + ny * car.lane;
  car.ang = pt.ang;
  car.idx = idx;
  car.lat = car.lane;
  car.finished = false;
  car.finishTime = 0;
}
