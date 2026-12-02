// EMBER RIDGE GP — all tuning numbers, palette and grid slots.
export const CFG = {
  W: 1280,
  H: 480,
  LAPS: 3,
  // 1 px/s of car speed = 0.36 km/h, so 700 px/s reads as 252 km/h.
  KMH: 0.36,
  TRACK: {
    samples: 720,
    halfWidth: 60,
    // Closed loop: long top straight, right-hand sweeper, hairpin at the
    // bottom right, S-curves along the bottom, climb back up the left.
    points: [
      [300, 300], [950, 250], [1600, 270], [2150, 320],
      [2450, 550], [2380, 950], [2050, 1080], [1750, 1330],
      [1350, 1280], [1050, 1480], [700, 1330], [380, 1050], [260, 620],
    ],
  },
  CAR: {
    accel: 430,      // px/s^2 on asphalt
    brake: 640,      // px/s^2
    reverseMax: 210, // px/s
    maxSpeed: 700,   // px/s -> 252 km/h
    turn: 3.2,       // rad/s at low speed
    drag: 0.35,      // 1/s on asphalt
    grassDrag: 1.75, // 1/s off the asphalt (5x)
    grassThrottle: 0.5,
    radius: 15,
  },
  PLAYER: { name: 'YOU', color: '#22e6d2', topSpeed: 700, lane: 0 },
  RIVALS: [
    { name: 'ASH', color: '#ff5a3c', topSpeed: 688, lane: -26 },
    { name: 'IVY', color: '#ffd23c', topSpeed: 662, lane: 22 },
    { name: 'ROOK', color: '#7cc4ff', topSpeed: 632, lane: -12 },
  ],
  // Grid slots, samples behind the start line, front to back.
  GRID_GAP: 10,
  PALETTE: {
    sand: '#8a6b46',
    sandDark: '#7d5f3d',
    asphalt: '#3b4048',
    asphaltEdge: '#e8e8e8',
    kerbRed: '#d23b2e',
    kerbWhite: '#f2f2f2',
    centreLine: '#c9c9c9',
    hudBg: 'rgba(10,14,18,0.62)',
    hudText: '#ffffff',
    hudAccent: '#ffd23c',
    banner: '#ff5a3c',
  },
};

export function fmtTime(t) {
  if (!Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
