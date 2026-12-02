// Staged screenshot scenes (?shot=race|battle|speed|finish&seed=1).
// Each scene places the cars, runs the autopilot on fixed steps so the
// moment is real simulation, then freezes for the screenshot.
import { CFG } from './config.js';
import { step, player, placeCarAtTotal, aiInput } from './world.js';

function settle(world, steps) {
  for (let i = 0; i < steps; i++) step(world, 1 / 60, null);
}

export function setupShot(world, name) {
  const p = player(world);
  const rivals = world.cars.filter((c) => !c.isPlayer);
  world.state = 'race';
  world.autopilot = true;
  world.time = 0;
  if (name === 'race') {
    // Player has just crossed the start line into lap 2; the pack is
    // tight and the checkered line + final corner are in frame.
    // Camera centres on total 690 (just before the line).
    placeCarAtTotal(world, p, 728, 560, 0);
    placeCarAtTotal(world, rivals[0], 752, 600, -26);
    placeCarAtTotal(world, rivals[1], 705, 540, 22);
    placeCarAtTotal(world, rivals[2], 668, 520, -12);
    p.lapStart = 0;
    world.camTotal = 690;
    settle(world, 12);
  } else if (name === 'battle') {
    // Four cars bunched nose-to-tail through the S-curves.
    placeCarAtTotal(world, p, 1180, 480, 0);
    placeCarAtTotal(world, rivals[0], 1224, 500, -26);
    placeCarAtTotal(world, rivals[1], 1206, 490, 22);
    placeCarAtTotal(world, rivals[2], 1152, 470, -12);
    p.lapStart = 0;
    settle(world, 90);
  } else if (name === 'speed') {
    // Flat out down the long top straight (samples ~0-200); rivals
    // close behind so the pack reads in frame.
    placeCarAtTotal(world, p, 120, 695, 0);
    placeCarAtTotal(world, rivals[0], 85, 680, -26);
    placeCarAtTotal(world, rivals[1], 50, 665, 22);
    placeCarAtTotal(world, rivals[2], 10, 650, -12);
    p.lapStart = 0;
    settle(world, 20);
  } else if (name === 'finish') {
    // Run the whole race on autopilot until the player finishes.
    for (let i = 0; i < 12000 && world.state !== 'finished'; i++) {
      step(world, 1 / 60, null);
    }
  } else {
    settle(world, 120);
  }
  world.autopilot = false;
  return world;
}

export { aiInput };
export const SHOT_NAMES = ['race', 'battle', 'speed', 'finish'];
