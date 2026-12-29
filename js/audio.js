export class Sfx {
  constructor() {
    this.ctx = null;
  }

  ensure() {
    // 音频失败绝不能连带阻止开局：创建/恢复全程容错
    try {
      if (!this.ctx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) this.ctx = new Ctx();
      }
      if (this.ctx && this.ctx.state !== "running") {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch {
      this.ctx = null;
    }
  }

  beep(freq, duration, type = "square", gain = 0.04) {
    if (!this.ctx) return;
    try {
      this._beep(freq, duration, type, gain);
    } catch {
      // 单次发声失败忽略，不影响游戏逻辑
    }
  }

  _beep(freq, duration, type = "square", gain = 0.04) {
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
