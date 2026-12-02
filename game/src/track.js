// Track: closed Catmull-Rom loop through the control points, sampled into
// a fixed centreline. Also gives nearest-sample lookup and curvature.
import { CFG, wrapAngle } from './config.js';

function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function buildTrack() {
  const P = CFG.TRACK.points;
  const N = P.length;
  const S = CFG.TRACK.samples;
  const pts = [];
  for (let s = 0; s < S; s++) {
    const u = (s / S) * N;
    const i = Math.floor(u) % N;
    const t = u - Math.floor(u);
    const p0 = P[(i - 1 + N) % N], p1 = P[i], p2 = P[(i + 1) % N], p3 = P[(i + 2) % N];
    pts.push({ x: cr(p0[0], p1[0], p2[0], p3[0], t), y: cr(p0[1], p1[1], p2[1], p3[1], t), ang: 0, curv: 0 });
  }
  for (let s = 0; s < S; s++) {
    const a = pts[(s - 1 + S) % S], b = pts[(s + 1) % S];
    pts[s].ang = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature: heading change over +-8 samples, per pixel of arc.
  for (let s = 0; s < S; s++) {
    const a = pts[(s - 8 + S) % S], b = pts[(s + 8) % S];
    let d = wrapAngle(b.ang - a.ang);
    let len = 0;
    for (let k = -8; k < 8; k++) {
      const p = pts[((s + k) % S + S) % S], q = pts[((s + k + 1) % S + S) % S];
      len += Math.hypot(q.x - p.x, q.y - p.y);
    }
    pts[s].curv = len > 0 ? Math.abs(d) / len : 0;
  }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { pts, S, bounds: { minX, minY, maxX, maxY } };
}

// Nearest centreline sample to (x, y). Brute force over 720 samples is
// cheap (a few cars x 60 fps) and keeps the code dependency-free.
export function nearest(track, x, y) {
  const pts = track.pts;
  let best = 0, bestD2 = Infinity;
  for (let s = 0; s < pts.length; s++) {
    const dx = pts[s].x - x, dy = pts[s].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = s; }
  }
  const p = pts[best];
  const dx = x - p.x, dy = y - p.y;
  // Signed lateral offset: + is left of the direction of travel.
  const lat = -Math.sin(p.ang) * dx + Math.cos(p.ang) * dy;
  return { idx: best, dist: Math.sqrt(bestD2), lat, x: p.x, y: p.y, ang: p.ang };
}

export function sampleAt(track, idx) {
  const S = track.S;
  return track.pts[((idx % S) + S) % S];
}

// Largest curvature in the next `ahead` samples after idx.
export function maxCurvAhead(track, idx, ahead) {
  let m = 0;
  for (let k = 0; k < ahead; k++) {
    const c = sampleAt(track, idx + k).curv;
    if (c > m) m = c;
  }
  return m;
}
