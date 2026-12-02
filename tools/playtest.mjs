// Real keyboard play-test via CDP: drive with ArrowUp + closed-loop
// steering from window.__debug, then check pause (P) and restart (R).
// Usage: node tools/playtest.mjs [port]
// Frame goes to tools/playtest-frame.jpg — NEVER into screenshots/.
import { CDP } from './cdp.mjs';

const port = Number(process.argv[2] || 8080);
const results = [];
function check(name, pass, info) {
  results.push({ name, pass, info });
  console.log((pass ? 'PASS' : 'FAIL') + ' ' + name + (info ? ' — ' + info : ''));
}
function wrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

const cdp = new CDP(9224);
let exitCode = 0;
try {
  await cdp.launch('http://localhost:' + port + '/');
  await cdp.waitFor('window.__debug && window.__debug.state === "title"', 15000, 250);
  console.log('LOADED title screen');

  // Start the race.
  await cdp.keyPress('Enter', 'Enter', 13);
  await cdp.waitFor('window.__debug.state === "race"', 15000, 250);
  console.log('GO — race started');

  // Hold the throttle, steer closed-loop every 250 ms.
  await cdp.keyDown('ArrowUp', 'ArrowUp', 38);
  let left = false, right = false;
  const setSteer = async (wantLeft, wantRight) => {
    if (wantLeft !== left) { left = wantLeft; if (left) await cdp.keyDown('ArrowLeft', 'ArrowLeft', 37); else await cdp.keyUp('ArrowLeft', 'ArrowLeft', 37); }
    if (wantRight !== right) { right = wantRight; if (right) await cdp.keyDown('ArrowRight', 'ArrowRight', 39); else await cdp.keyUp('ArrowRight', 'ArrowRight', 39); }
  };
  const t0 = Date.now();
  let lap2At = 0, maxKmh = 0, shotTaken = false, lastDbg = null;
  while (Date.now() - t0 < 45000) {
    const d = await cdp.eval('window.__debug');
    lastDbg = d;
    if (d.maxSpeedKmh > maxKmh) maxKmh = d.maxSpeedKmh;
    if (d.lap >= 2 && !lap2At) {
      lap2At = (Date.now() - t0) / 1000;
      console.log('LAP 2 reached at ' + lap2At.toFixed(1) + 's, max ' + maxKmh + ' km/h');
    }
    if (d.lap >= 2 && !shotTaken) {
      shotTaken = true;
      await cdp.screenshot(new URL('./playtest-frame.jpg', import.meta.url).pathname);
      console.log('FRAME saved to tools/playtest-frame.jpg');
    }
    if (lap2At && Date.now() - t0 > (lap2At + 3) * 1000) break;
    const target = d.offTrack ? d.toTrack : d.targetAng;
    const diff = wrap(target - d.heading);
    if (diff > 0.08) await setSteer(false, true);
    else if (diff < -0.08) await setSteer(true, false);
    else await setSteer(false, false);
    await new Promise((r) => setTimeout(r, 250));
  }
  await setSteer(false, false);
  await cdp.keyUp('ArrowUp', 'ArrowUp', 38);

  check('keyboard reaches lap 2', lap2At > 0 && lap2At < 40, lap2At ? lap2At.toFixed(1) + 's' : 'never reached lap 2');
  check('top speed high', maxKmh >= 200, 'max ' + maxKmh + ' km/h');

  // Pause: P freezes the race clock.
  const before = await cdp.eval('window.__debug.time');
  await cdp.keyPress('p', 'KeyP', 80);
  await new Promise((r) => setTimeout(r, 400));
  const t1 = await cdp.eval('window.__debug.time');
  await new Promise((r) => setTimeout(r, 1000));
  const t2 = await cdp.eval('window.__debug.time');
  const pausedNow = await cdp.eval('window.__debug.paused');
  check('P pauses + clock frozen', pausedNow === true && t1 === t2, 'paused=' + pausedNow + ' t ' + t1 + ' -> ' + t2);
  await cdp.keyPress('p', 'KeyP', 80);
  await new Promise((r) => setTimeout(r, 700));
  const t3 = await cdp.eval('window.__debug.time');
  check('P resumes clock', t3 > t2, 't ' + t2 + ' -> ' + t3);

  // Restart: R goes back to lap 1.
  await cdp.keyPress('r', 'KeyR', 82);
  await new Promise((r) => setTimeout(r, 800));
  const dAfter = await cdp.eval('window.__debug');
  check('R restarts to lap 1', (dAfter.state === 'countdown' || dAfter.state === 'race') && dAfter.lap === 1 && dAfter.time < 3,
    'state=' + dAfter.state + ' lap=' + dAfter.lap + ' time=' + dAfter.time.toFixed(2));

  // Console errors.
  const nErr = cdp.consoleErrors.length + cdp.exceptions.length;
  check('0 console errors', nErr === 0, nErr ? cdp.consoleErrors.concat(cdp.exceptions.map((e) => JSON.stringify(e).slice(0, 200))).join(' | ') : 'clean');

  const passed = results.filter((r) => r.pass).length;
  console.log('PLAYTEST ' + passed + '/' + results.length + ' PASS');
  if (passed !== results.length) exitCode = 1;
} catch (e) {
  console.log('PLAYTEST ERROR ' + e.message);
  exitCode = 1;
} finally {
  cdp.close();
}
process.exit(exitCode);
