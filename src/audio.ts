// Tiny synthesized sound engine. Everything is generated with Web Audio,
// so the game has no audio downloads and works offline.

type Win = Window & { webkitAudioContext?: typeof AudioContext };

export class AudioFx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as Win).webkitAudioContext;
      if (!AC) return;
      let ctx: AudioContext;
      try {
        ctx = new AC();
      } catch {
        return;
      }
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.8;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 22;
      comp.ratio.value = 7;
      comp.attack.value = 0.002;
      comp.release.value = 0.16;
      master.connect(comp);
      comp.connect(ctx.destination);

      const len = Math.floor(ctx.sampleRate * 1.2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this.ctx = ctx;
      this.master = master;
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.02);
    }
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    delay = 0,
    attack = 0.004,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private hush(
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    type: BiquadFilterType = 'bandpass',
    q = 1,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(30, f0), t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t, Math.random() * 0.05);
    src.stop(t + dur + 0.03);
  }

  swing(step: number): void {
    if (!this.ctx) return;
    const base = 700 + step * 260;
    this.hush(base, base * 2.6, 0.11 + step * 0.02, 0.16, 'bandpass', 1.1);
    this.hush(base * 2.6, base * 0.8, 0.09, 0.07, 'bandpass', 1.4, 0.02);
  }

  hit(step: number, heavy: boolean, crit: boolean): void {
    if (!this.ctx) return;
    const detune = 0.94 + Math.random() * 0.12;
    this.tone('sine', (185 + step * 18) * detune, 46 * detune, heavy ? 0.14 : 0.1, heavy ? 1.05 : 0.85, 0, 0.002);
    this.hush(2600, 700, heavy ? 0.1 : 0.07, heavy ? 0.62 : 0.46, 'bandpass', 0.9);
    this.hush(5200, 2600, 0.035, 0.2, 'highpass', 0.7);
    if (heavy || crit) {
      this.tone('triangle', 1250 * detune, 640 * detune, 0.07, 0.2);
      this.tone('square', 320 * detune, 120 * detune, 0.1, 0.14, 0.012);
    }
  }

  deflect(): void {
    if (!this.ctx) return;
    this.tone('triangle', 1800, 2500, 0.05, 0.28);
    this.hush(3200, 1400, 0.05, 0.18, 'highpass', 0.8);
  }

  kill(heavy = false): void {
    if (!this.ctx) return;
    this.tone('sine', 130, 38, heavy ? 0.24 : 0.17, 0.9, 0, 0.003);
    this.hush(1700, 180, heavy ? 0.3 : 0.2, heavy ? 0.52 : 0.4, 'lowpass', 0.8);
    if (heavy) this.tone('sawtooth', 110, 45, 0.22, 0.14, 0.01);
  }

  hurt(): void {
    if (!this.ctx) return;
    this.tone('sawtooth', 210, 68, 0.24, 0.34, 0, 0.003);
    this.tone('square', 92, 46, 0.2, 0.2);
    this.hush(1400, 240, 0.22, 0.36, 'lowpass', 0.9);
  }

  dash(): void {
    if (!this.ctx) return;
    this.hush(280, 1700, 0.14, 0.26, 'bandpass', 1.4);
    this.hush(1500, 400, 0.1, 0.12, 'bandpass', 1.2, 0.07);
  }

  warn(): void {
    if (!this.ctx) return;
    this.tone('triangle', 520, 390, 0.08, 0.07);
  }

  cast(): void {
    if (!this.ctx) return;
    this.tone('triangle', 360, 760, 0.18, 0.16);
    this.hush(500, 1800, 0.2, 0.08, 'bandpass', 1.6);
  }

  pickup(): void {
    if (!this.ctx) return;
    this.tone('sine', 660, 880, 0.1, 0.2);
    this.tone('sine', 990, 1320, 0.14, 0.17, 0.07);
  }

  coin(): void {
    if (!this.ctx) return;
    this.tone('triangle', 1240, 1560, 0.05, 0.09);
    this.tone('sine', 1860, 2100, 0.07, 0.055, 0.028);
  }

  slam(): void {
    if (!this.ctx) return;
    this.tone('sine', 95, 27, 0.34, 1.1, 0, 0.003);
    this.hush(520, 70, 0.34, 0.6, 'lowpass', 0.8);
    this.hush(2200, 500, 0.08, 0.26, 'bandpass', 0.8);
    this.tone('square', 140, 42, 0.18, 0.22);
  }

  waveStart(boss = false): void {
    if (!this.ctx) return;
    if (boss) {
      this.bossRoar();
      return;
    }
    this.tone('sawtooth', 98, 96, 0.5, 0.2, 0, 0.05);
    this.tone('sawtooth', 147, 145, 0.5, 0.14, 0.04, 0.05);
    this.tone('triangle', 294, 290, 0.42, 0.11, 0.16, 0.04);
    this.hush(260, 620, 0.45, 0.08, 'bandpass', 1.2, 0.05);
  }

  upgrade(): void {
    if (!this.ctx) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => {
      this.tone('triangle', n, n, 0.24, 0.2, i * 0.065, 0.005);
      this.tone('sine', n * 2, n * 2, 0.16, 0.08, i * 0.065 + 0.01, 0.005);
    });
  }

  select(): void {
    if (!this.ctx) return;
    this.tone('square', 620, 760, 0.06, 0.09);
    this.tone('triangle', 930, 1240, 0.12, 0.17, 0.05);
    this.hush(1800, 3600, 0.12, 0.06, 'highpass', 0.8, 0.03);
  }

  start(): void {
    if (!this.ctx) return;
    this.tone('triangle', 392, 392, 0.2, 0.2, 0, 0.01);
    this.tone('triangle', 523, 523, 0.22, 0.2, 0.09, 0.01);
    this.tone('triangle', 784, 784, 0.34, 0.22, 0.18, 0.01);
    this.hush(300, 1400, 0.3, 0.1, 'bandpass', 1.2, 0.05);
  }

  bossRoar(): void {
    if (!this.ctx) return;
    this.tone('sawtooth', 74, 38, 1.05, 0.5, 0, 0.08);
    this.tone('sawtooth', 55, 30, 1.1, 0.34, 0.05, 0.08);
    this.tone('square', 110, 46, 0.7, 0.17, 0.12, 0.06);
    this.hush(340, 120, 1.0, 0.36, 'lowpass', 1.2);
    this.hush(1500, 300, 0.5, 0.16, 'bandpass', 0.8, 0.05);
  }

  bossDeath(): void {
    if (!this.ctx) return;
    this.tone('sawtooth', 190, 32, 1.2, 0.44, 0, 0.01);
    this.tone('sine', 105, 24, 1.0, 0.85, 0.08, 0.005);
    this.hush(1900, 90, 1.1, 0.55, 'lowpass', 0.8);
    this.hush(4200, 600, 0.35, 0.3, 'bandpass', 0.7, 0.04);
    this.tone('triangle', 720, 190, 0.6, 0.2, 0.12);
  }

  victory(): void {
    if (!this.ctx) return;
    const melody = [392, 523, 659, 784, 1047, 1319];
    melody.forEach((n, i) => {
      this.tone('triangle', n, n, 0.36, 0.2, i * 0.11, 0.008);
      this.tone('sine', n / 2, n / 2, 0.3, 0.1, i * 0.11, 0.008);
    });
  }

  gameover(): void {
    if (!this.ctx) return;
    const notes = [392, 330, 262, 196];
    notes.forEach((n, i) => {
      this.tone('triangle', n, n * 0.97, 0.36, 0.2, i * 0.17, 0.01);
      this.tone('sawtooth', n / 2, n / 2, 0.34, 0.07, i * 0.17, 0.02);
    });
  }
}
