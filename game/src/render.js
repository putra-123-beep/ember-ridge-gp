// Canvas drawing: track, cars, HUD, minimap, title / countdown / results.
import { CFG, fmtTime } from './config.js';
import { sampleAt } from './track.js';
import { player } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTrack(ctx, world) {
  const track = world.track;
  const pts = track.pts;
  // Sand runoff everywhere, then the asphalt ribbon.
  ctx.strokeStyle = CFG.PALETTE.asphaltEdge;
  ctx.lineWidth = 124;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = CFG.PALETTE.asphalt;
  ctx.lineWidth = 120;
  ctx.stroke();
  // Centre dashes.
  ctx.strokeStyle = CFG.PALETTE.centreLine;
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s].x, pts[s].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // Kerbs on the bends: red/white ticks along both edges.
  for (let s = 0; s < pts.length; s += 4) {
    if (pts[s].curv < 0.0022) continue;
    const p = pts[s];
    const nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
    const tx = Math.cos(p.ang), ty = Math.sin(p.ang);
    const col = (Math.floor(s / 8) % 2 === 0) ? CFG.PALETTE.kerbRed : CFG.PALETTE.kerbWhite;
    ctx.strokeStyle = col;
    ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      const ex = p.x + nx * 60 * side, ey = p.y + ny * 60 * side;
      ctx.beginPath();
      ctx.moveTo(ex - tx * 9, ey - ty * 9);
      ctx.lineTo(ex + tx * 9, ey + ty * 9);
      ctx.stroke();
    }
  }
  // Checkered start/finish line at sample 0.
  const p0 = pts[0];
  const nx = -Math.sin(p0.ang), ny = Math.cos(p0.ang);
  const tx = Math.cos(p0.ang), ty = Math.sin(p0.ang);
  for (let r = -6; r < 6; r++) {
    for (let c = 0; c < 2; c++) {
      const on = ((r + c) % 2 + 2) % 2 === 0;
      ctx.fillStyle = on ? '#111111' : '#f5f5f5';
      const cx = p0.x + nx * (r * 10 + 5) + tx * (c * 10 - 10);
      const cy = p0.y + ny * (r * 10 + 5) + ty * (c * 10 - 10);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(p0.ang);
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();
    }
  }
  // Skid marks.
  ctx.strokeStyle = 'rgba(20,20,20,0.55)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const m of world.marks) {
    ctx.beginPath();
    ctx.moveTo(m.x - Math.cos(m.a) * 7, m.y - Math.sin(m.a) * 7);
    ctx.lineTo(m.x + Math.cos(m.a) * 7, m.y + Math.sin(m.a) * 7);
    ctx.stroke();
  }
}

function drawCar(ctx, car, showTag) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.ang);
  if (car.isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = car.color;
  roundRect(ctx, -16, -9, 32, 18, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Windshield + nose stripe.
  ctx.fillStyle = 'rgba(10,16,22,0.75)';
  roundRect(ctx, 2, -6, 8, 12, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(12, -2, 4, 4);
  ctx.restore();
  if (showTag) {
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(car.name + '  P' + car.pos, car.x + 1, car.y - 27);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.name + '  P' + car.pos, car.x, car.y - 28);
  }
}

function drawOffTrackArrow(ctx, world) {
  const p = player(world);
  if (!p.offTrack || world.state !== 'race') return;
  const n = world.track.pts[p.idx];
  const ang = Math.atan2(n.y - p.y, n.x - p.x);
  const ax = p.x + Math.cos(ang) * 46, ay = p.y + Math.sin(ang) * 46;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = '#ff3b30';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-8, -9);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-8, 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff3b30';
  ctx.fillText('BACK TO TRACK', p.x, p.y - 44);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = CFG.PALETTE.hudBg;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
}

function drawHUD(ctx, world) {
  const p = player(world);
  const W = CFG.W, H = CFG.H;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 12, 10, 168, 64);
  ctx.fillStyle = CFG.PALETTE.hudText;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('LAP ' + p.lap + '/' + CFG.LAPS, 24, 38);
  ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = CFG.PALETTE.hudAccent;
  ctx.fillText('POS  P' + p.pos, 24, 62);
  // Top-centre: race clock.
  panel(ctx, W / 2 - 80, 10, 160, 44);
  ctx.fillStyle = CFG.PALETTE.hudText;
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(fmtTime(world.time), W / 2, 41);
  ctx.textAlign = 'left';
  // Top-right: speed.
  panel(ctx, W - 180, 10, 168, 64);
  ctx.fillStyle = CFG.PALETTE.hudText;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(Math.abs(p.speed) * CFG.KMH)), W - 62, 48);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = CFG.PALETTE.hudAccent;
  ctx.fillText('km/h', W - 24, 48);
  ctx.textAlign = 'left';
  // FINAL LAP banner (first 3 s of lap 3).
  if (world.state === 'race' && p.lap === CFG.LAPS && !p.finished && world.time - p.lapStart < 3) {
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText('FINAL LAP', W / 2 + 2, 122);
    ctx.fillStyle = CFG.PALETTE.banner;
    ctx.fillText('FINAL LAP', W / 2, 120);
    ctx.textAlign = 'left';
  }
  drawMinimap(ctx, world);
}

function drawMinimap(ctx, world) {
  const b = world.track.bounds;
  const mw = 210, mh = 128, mx = CFG.W - mw - 12, my = CFG.H - mh - 12;
  panel(ctx, mx, my, mw, mh);
  const sc = Math.min((mw - 16) / (b.maxX - b.minX), (mh - 16) / (b.maxY - b.minY));
  const ox = mx + 8 + ((mw - 16) - (b.maxX - b.minX) * sc) / 2;
  const oy = my + 8 + ((mh - 16) - (b.maxY - b.minY) * sc) / 2;
  const X = (x) => ox + (x - b.minX) * sc;
  const Y = (y) => oy + (y - b.minY) * sc;
  ctx.strokeStyle = '#cfd6dd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const pts = world.track.pts;
  ctx.moveTo(X(pts[0].x), Y(pts[0].y));
  for (let s = 4; s < pts.length; s += 4) ctx.lineTo(X(pts[s].x), Y(pts[s].y));
  ctx.closePath();
  ctx.stroke();
  for (const car of world.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(X(car.x), Y(car.y), car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawCountdown(ctx, world) {
  if (world.state !== 'countdown') return;
  const n = Math.ceil(world.countdownT - 0.5);
  const label = n > 0 ? String(n) : 'GO!';
  ctx.font = 'bold 92px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText(label, CFG.W / 2 + 3, 253);
  ctx.fillStyle = n > 0 ? '#ffffff' : '#7CFC66';
  ctx.fillText(label, CFG.W / 2, 250);
  ctx.textAlign = 'left';
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,10,12,0.45)';
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('EMBER RIDGE GP', CFG.W / 2, 150);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = CFG.PALETTE.hudAccent;
  ctx.fillText('3 laps  ·  4 cars  ·  one ridge, no mercy', CFG.W / 2, 188);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText('Arrows / WASD to drive  ·  mouse: hold to go, steer at the pointer', CFG.W / 2, 300);
  ctx.fillText('R restart   ·   P pause   ·   M mute', CFG.W / 2, 330);
  ctx.font = 'bold 24px sans-serif';
  ctx.fillStyle = '#7CFC66';
  ctx.fillText('Press ENTER or click to race', CFG.W / 2, 380);
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,10,12,0.5)';
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('PAUSED', CFG.W / 2, 240);
  ctx.font = '20px sans-serif';
  ctx.fillText('P to resume', CFG.W / 2, 276);
  ctx.textAlign = 'left';
}

function drawResults(ctx, world) {
  const p = player(world);
  ctx.fillStyle = 'rgba(8,10,12,0.55)';
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  const pw = 480, ph = 330, px = (CFG.W - pw) / 2, py = 62;
  panel(ctx, px, py, pw, ph);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText('RACE COMPLETE', CFG.W / 2, py + 46);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = CFG.PALETTE.hudAccent;
  ctx.fillText('YOU FINISHED P' + p.pos, CFG.W / 2, py + 80);
  const rows = [...world.cars].sort((a, b) => a.pos - b.pos);
  ctx.font = '20px sans-serif';
  rows.forEach((car, i) => {
    const y = py + 118 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = car.isPlayer ? CFG.PALETTE.hudAccent : '#ffffff';
    ctx.fillText('P' + car.pos + '   ' + car.name, px + 36, y);
    ctx.textAlign = 'right';
    const right = car.finished ? fmtTime(car.finishTime) : 'LAP ' + car.lap + '/' + CFG.LAPS;
    ctx.fillText(right, px + pw - 36, y);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  const best = Number.isFinite(p.bestLap) ? fmtTime(p.bestLap) : '--:--.--';
  ctx.fillText('TOTAL ' + fmtTime(p.finishTime) + '    BEST LAP ' + best, CFG.W / 2, py + 118 + 4 * 34 + 22);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#bbbbbb';
  ctx.fillText('R — race again', CFG.W / 2, py + 118 + 4 * 34 + 52);
  ctx.textAlign = 'left';
}

export function render(ctx, world, view) {
  const W = CFG.W, H = CFG.H;
  ctx.save();
  // Sand background across the whole view.
  ctx.fillStyle = CFG.PALETTE.sand;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = CFG.PALETTE.sandDark;
  // A few darker sand patches for texture (fixed positions, deterministic).
  for (let i = 0; i < 24; i++) {
    const x = (i * 977) % 2700, y = (i * 571) % 1750;
    ctx.beginPath();
    ctx.arc(x, y, 60 + (i % 5) * 22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.translate(W / 2, H / 2);
  ctx.scale(view.scale, view.scale);
  ctx.translate(-view.cx, -view.cy);
  drawTrack(ctx, world);
  const showTags = view.mode !== 'title';
  for (const car of world.cars) drawCar(ctx, car, showTags);
  drawOffTrackArrow(ctx, world);
  ctx.restore();
  if (view.mode === 'title') {
    drawTitle(ctx, world);
  } else {
    drawHUD(ctx, world);
    drawCountdown(ctx, world);
    if (world.state === 'finished') drawResults(ctx, world);
    if (view.paused) drawPaused(ctx);
  }
}

// Camera: follow the player in race views; whole-track overview on title.
export function cameraFor(world, mode) {
  if (mode === 'title') {
    const b = world.track.bounds;
    const scale = Math.min((CFG.W - 60) / (b.maxX - b.minX), (CFG.H - 170) / (b.maxY - b.minY));
    return { cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2 - 40, scale, mode };
  }
  const p = player(world);
  return { cx: p.x, cy: p.y, scale: 1, mode };
}
