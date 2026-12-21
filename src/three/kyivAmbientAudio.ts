export class KyivAmbientAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private bellTimer = 4.0;
  private chordTimer = 2.0;
  private metroTimer = 3.0;
  private jetTimer = 6.0;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.25;
      this.masterGain.connect(this.ctx.destination);

      // Soft gentle winter wind bed (filtered white noise)
      const bufSize = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 280;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.04;
      src.connect(filter);
      filter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      src.start();
      this.unlocked = true;
    } catch {
      // Ignore blocked audio contexts
    }
  }

  private playTone(freq: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  playFireworkPop(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.25);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private geigerTimer = 0.25;

  private playGeigerClick(vol: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1600 + Math.random() * 1400, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.016);
  }

  update(
    dt: number,
    x: number,
    z: number,
    enabled: boolean,
    ambientVol = 0.7,
    sfxVol = 0.85,
    geigerEnabled = true,
  ): void {
    if (!this.ctx || !this.masterGain) return;
    if (!enabled) {
      this.masterGain.gain.value = 0;
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    const ambGain = Math.max(0, Math.min(1, ambientVol));
    const sfxGain = Math.max(0, Math.min(1, sfxVol));
    this.masterGain.gain.value = 0.26;
    if (this.windGain) {
      this.windGain.gain.value = 0.045 * ambGain;
    }

    // Church bells near St. Nicholas, Lavra, St. Michael, St. Andrew, Sofia, Kirillivska
    const nearChurch =
      Math.hypot(x + 86, z + 454) < 55 ||
      Math.hypot(x - 62, z + 304) < 50 ||
      Math.hypot(x + 94, z - 4) < 42 ||
      Math.hypot(x + 282, z - 374) < 48;
    if (nearChurch && ambGain > 0.01) {
      this.bellTimer -= dt;
      if (this.bellTimer <= 0) {
        this.playTone(392, 2.8, 0.08 * ambGain, 'sine');
        this.playTone(784, 1.9, 0.035 * ambGain, 'triangle');
        this.bellTimer = 4.5 + Math.random() * 2.5;
      }
    }

    // Warm opera chord shimmer inside National Opera
    const insideOpera = x >= -144 && x <= -96 && z >= -260 && z <= -228;
    if (insideOpera && ambGain > 0.01) {
      this.chordTimer -= dt;
      if (this.chordTimer <= 0) {
        this.playTone(261.6, 2.6, 0.05 * ambGain, 'triangle');
        this.playTone(329.6, 2.4, 0.04 * ambGain, 'sine');
        this.playTone(392.0, 2.5, 0.035 * ambGain, 'sine');
        this.chordTimer = 3.2;
      }
    }

    // Subtle metro rumble near tracks/stations
    const nearMetro =
      Math.hypot(x - 47, z - 34) < 35 ||
      Math.hypot(x + 62, z + 242) < 30 ||
      Math.hypot(x + 18, z + 540) < 30;
    if (nearMetro && ambGain > 0.01) {
      this.metroTimer -= dt;
      if (this.metroTimer <= 0) {
        this.playTone(68, 1.8, 0.06 * ambGain, 'sawtooth');
        this.metroTimer = 5.0;
      }
    }

    // Distant aircraft whoosh near Zhuliany / Boryspil / Aviation Museum
    const nearAirport =
      Math.hypot(x + 330, z + 270) < 95 ||
      Math.hypot(x - 340, z - 186) < 90 ||
      Math.hypot(x + 466, z + 268) < 58;
    if (nearAirport && ambGain > 0.01) {
      this.jetTimer -= dt;
      if (this.jetTimer <= 0) {
        this.playTone(110, 3.0, 0.045 * ambGain, 'sawtooth');
        this.jetTimer = 7.5;
      }
    }

    // Chornobyl Geiger counter crackling (intensifies closer to the Sarcophagus at -546, 432!)
    if (geigerEnabled && sfxGain > 0.01) {
      const distCz = Math.hypot(x + 508, z - 468);
      if (distCz < 130) {
        const distArch = Math.hypot(x + 546, z - 432);
        const radIntensity = Math.max(0.15, Math.min(1.0, 1.15 - distArch / 120));
        this.geigerTimer -= dt;
        if (this.geigerTimer <= 0) {
          this.playGeigerClick((0.08 + radIntensity * 0.14) * sfxGain);
          if (radIntensity > 0.65 && Math.random() < 0.45) {
            this.playGeigerClick(0.09 * sfxGain);
          }
          const minInterval = 0.045 + (1 - radIntensity) * 0.24;
          const jitter = Math.random() * (0.14 + (1 - radIntensity) * 0.35);
          this.geigerTimer = minInterval + jitter;
        }
      }
    }
  }

  private lastHornAt = 0;

  playCarHorn(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const nowMs = performance.now();
    if (nowMs - this.lastHornAt < 2600) return;
    this.lastHornAt = nowMs;
    const now = this.ctx.currentTime;
    [415, 523].forEach((freq) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.03);
      g.gain.setValueAtTime(0.055, now + 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 0.35);
    });
  }

  playSoftGuitarChord(): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [220.0, 261.6, 329.6, 392.0].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      const st = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.045, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 1.3);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(st);
      osc.stop(st + 1.35);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
