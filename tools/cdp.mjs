// Minimal CDP driver — Node built-in WebSocket only, no dependencies.
// Spawns headless shell with remote debugging and drives one page tab.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const SHELL = process.env.CHROME_HEADLESS_SHELL ||
  (process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');

export class CDP {
  constructor(port) {
    this.port = port;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    this.consoleErrors = [];
    this.exceptions = [];
  }

  async launch(url) {
    this.proc = spawn(SHELL, [
      '--headless', '--disable-gpu', '--no-sandbox',
      '--remote-debugging-port=' + this.port,
      '--window-size=1280,480', 'about:blank',
    ], { stdio: 'ignore' });
    // Wait for the DevTools HTTP endpoint.
    const deadline = Date.now() + 20000;
    let version = null;
    while (Date.now() < deadline) {
      try {
        const res = await fetch('http://127.0.0.1:' + this.port + '/json/version');
        if (res.ok) { version = await res.json(); break; }
      } catch (e) { /* not up yet */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!version) throw new Error('headless shell did not start on port ' + this.port);
    // Attach to the first page target, then navigate it to the URL
    // (PUT /json/new in this shell build opens a blank tab and ignores
    // the url query, so navigate explicitly instead).
    let target = null;
    const deadline2 = Date.now() + 10000;
    while (Date.now() < deadline2 && !target) {
      try {
        const res = await fetch('http://127.0.0.1:' + this.port + '/json/list');
        if (res.ok) {
          const list = await res.json();
          target = list.find((t) => t.type === 'page');
          if (target) break;
        }
      } catch (e) { /* retry */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    if (!target) throw new Error('no page target on port ' + this.port);
    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
        if (msg.method === 'Runtime.exceptionThrown') {
          this.exceptions.push(msg.params.exceptionDetails);
        }
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          this.consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
        }
      }
    };
    await this.send('Page.enable');
    await this.send('Runtime.enable');
    await this.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
    await this.send('Page.navigate', { url });
    await this.waitFor('document.readyState === "complete"', 15000, 250);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  }

  async waitFor(expr, timeoutMs = 30000, pollMs = 200) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const v = await this.eval(expr);
        if (v) return v;
      } catch (e) { /* page not ready yet */ }
      await new Promise((r) => setTimeout(r, pollMs));
    }
    throw new Error('timeout waiting for: ' + expr);
  }

  async key(type, key, code, vk) {
    await this.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: vk });
  }

  async keyDown(key, code, vk) { await this.key('keyDown', key, code, vk); }
  async keyUp(key, code, vk) { await this.key('keyUp', key, code, vk); }
  async keyPress(key, code, vk) {
    await this.keyDown(key, code, vk);
    await new Promise((r) => setTimeout(r, 60));
    await this.keyUp(key, code, vk);
  }

  async screenshot(path) {
    const r = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    writeFileSync(path, Buffer.from(r.data, 'base64'));
  }

  close() {
    try { if (this.ws) this.ws.close(); } catch (e) { /* ignore */ }
    try { if (this.proc) this.proc.kill(); } catch (e) { /* ignore */ }
  }
}
