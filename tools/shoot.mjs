// Take the 4 staged screenshots from shots.json via CDP.
// Usage: node tools/shoot.mjs [port]
import { readFileSync, mkdirSync } from 'node:fs';
import { CDP } from './cdp.mjs';

const port = Number(process.argv[2] || 8080);
const shots = JSON.parse(readFileSync(new URL('../shots.json', import.meta.url), 'utf8'));
mkdirSync(new URL('../screenshots', import.meta.url), { recursive: true });

const cdp = new CDP(9223);
try {
  await cdp.launch('http://localhost:' + port + '/');
  for (const shot of shots) {
    const url = 'http://localhost:' + port + '/' + shot.query;
    await cdp.send('Page.navigate', { url });
    await cdp.waitFor('window.__shotDone === true', 60000, 250);
    // Let the frame settle, then capture.
    await new Promise((r) => setTimeout(r, 300));
    const out = new URL('../screenshots/' + shot.name, import.meta.url);
    await cdp.screenshot(out.pathname);
    console.log('SHOT ' + shot.name + ' done');
  }
} finally {
  cdp.close();
}
console.log('ALL SHOTS DONE');
