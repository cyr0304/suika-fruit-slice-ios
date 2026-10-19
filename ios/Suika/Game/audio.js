export class Sound {
  constructor() { this.volume = .65; this.muted = false; this.ctx = null; this.lastWhoosh = 0; }
  unlock() {
    if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination); this.setVolume(this.volume); const b = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noiseBuffer = b; }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = this.muted ? 0 : v * .48; }
  mute(v) { this.muted = v; this.setVolume(this.volume); }
  noise(duration, frequency, amount = .4, type = 'lowpass') {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain(); src.buffer = this.noiseBuffer; filter.type = type; filter.frequency.setValueAtTime(frequency, t); filter.frequency.exponentialRampToValueAtTime(Math.max(60, frequency * .22), t + duration); gain.gain.setValueAtTime(amount, t); gain.gain.exponentialRampToValueAtTime(.001, t + duration); src.connect(filter).connect(gain).connect(this.master); src.start(t, Math.random() * .3, duration); src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); };
  }
  tone(frequency, duration = .12, amount = .12, offset = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + offset, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(frequency, t); o.frequency.exponentialRampToValueAtTime(frequency * .72, t + duration); g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(amount, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + duration); o.connect(g).connect(this.master); o.start(t); o.stop(t + duration); o.onended = () => { o.disconnect(); g.disconnect(); };
  }
  slice(type, combo = 1) { this.noise(.16, type === 'watermelon' ? 1900 : 3200, .7); this.noise(.09, 6500, .19, 'highpass'); this.tone(type === 'watermelon' ? 115 : 200, .15, .26); if (combo > 1) this.tone(340 * Math.pow(1.12, Math.min(combo, 12)), .13, .12); }
  combo(n) { [0, 4, 7, 12].forEach((step, i) => this.tone((n >= 5 ? 440 : 330) * 2 ** (step / 12), .22, .12, i * .045)); }
  whoosh(speed) { if (!this.ctx || this.ctx.currentTime - this.lastWhoosh < .13 || speed < .6) return; this.lastWhoosh = this.ctx.currentTime; this.noise(.10, 1300 + speed * 80, .08, 'bandpass'); }
  bomb() { this.noise(.55, 750, 1); this.tone(65, .5, .5); }
  miss() { this.tone(200, .15, .08); this.tone(140, .18, .08, .09); }
  start() { [330, 440, 660].forEach((n, i) => this.tone(n, .2, .1, i * .08)); }
}
