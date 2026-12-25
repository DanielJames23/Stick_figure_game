export class Sfx {
  constructor() {
    this.ctx = null;
  }

  ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }

  beep(freq, duration, type = "square", gain = 0.04) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  punch() {
    this.beep(180, 0.08, "square", 0.03);
  }

  hit() {
    this.beep(120, 0.1, "sawtooth", 0.035);
  }

  shoot() {
    this.beep(420, 0.06, "square", 0.025);
  }

  pickup() {
    this.beep(620, 0.08, "triangle", 0.03);
  }

  win() {
    this.beep(520, 0.12, "triangle", 0.04);
    setTimeout(() => this.beep(700, 0.16, "triangle", 0.04), 90);
  }

  die() {
    this.beep(90, 0.2, "sawtooth", 0.04);
  }
}
