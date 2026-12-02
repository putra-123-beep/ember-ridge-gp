// All sound is WebAudio synthesis — no audio files. Engine hum pitched by
// speed, tyre skid noise, countdown beeps, lap chime, finish fanfare.
// Lazily unlocked on the first user gesture.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidGain = null;
    this.skidSrc = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    try {
      this.ctx = new AudioContext();
    } catch (e) { this.ctx = null; return; }
    const ctx = this.ctx;
    // Engine: two detuned saws through a lowpass.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'square';
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = 900; filt.Q.value = 2;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filt);
    this.engineOsc2.connect(filt);
    filt.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);
    this.engineOsc.start();
    this.engineOsc2.start();
    // Skid: looped noise through a bandpass.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.skidSrc = ctx.createBufferSource();
    this.skidSrc.buffer = buf;
    this.skidSrc.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.2;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSrc.connect(bp);
    bp.connect(this.skidGain);
    this.skidGain.connect(ctx.destination);
    this.skidSrc.start();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEngine(speedFrac, skidding) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 55 + speedFrac * 165;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.05);
    const g = this.muted ? 0 : 0.045 + speedFrac * 0.05;
    this.engineGain.gain.setTargetAtTime(g, t, 0.08);
    const sg = (this.muted || !skidding) ? 0 : 0.06;
    this.skidGain.gain.setTargetAtTime(sg, t, 0.05);
  }

  beep(freq, dur, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  countBeep(go) { this.beep(go ? 1320 : 880, go ? 0.35 : 0.16, 0.18); }
  lapChime() { this.beep(1046, 0.12, 0.15); this.beep(1318, 0.2, 0.15, 0.11); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.beep(f, 0.28, 0.16, i * 0.13));
  }
}
