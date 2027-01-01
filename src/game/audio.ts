import type { SimSoundEvent } from './matchSim';

export type UiSfxType = 'hover' | 'click' | 'switch' | 'confirm' | 'start' | 'back';

class StadiumAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private uiSfx = true;
  private volume = 0.85;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private weatherGain: GainNode | null = null;
  private weatherFilter: BiquadFilterNode | null = null;
  private weatherCondition: 'clear' | 'rain' | 'snow' | 'wind' = 'clear';
  private weatherIntensity = 0;
  private crowdHostility = 0;
  private crowdStarted = false;
  private lastCrowdIntensity = 0.25;
  private narratorDuck = 1.0;

  private applyCrowdGain(timeConstant = 0.16): void {
    if (!this.crowdGain || !this.ctx) return;
    if (this.muted) {
      this.crowdGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      if (this.weatherGain) this.weatherGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const base = 0.032 + this.lastCrowdIntensity * 0.095 + this.crowdHostility * 0.025;
    this.crowdGain.gain.setTargetAtTime(base * this.volume * this.narratorDuck, this.ctx.currentTime, timeConstant);
    if (this.crowdFilter) {
      const targetFreq = 520 + this.crowdHostility * 420;
      this.crowdFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.28);
    }
    this.applyWeatherGain(0.22);
  }

  private applyWeatherGain(timeConstant = 0.25): void {
    if (!this.weatherGain || !this.weatherFilter || !this.ctx) return;
    if (this.muted || this.weatherCondition === 'clear' || this.weatherIntensity <= 0.02) {
      this.weatherGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      return;
    }
    const volScale = this.weatherCondition === 'rain' ? 0.055 : this.weatherCondition === 'wind' ? 0.042 : 0.018;
    const freq = this.weatherCondition === 'rain' ? 1950 : this.weatherCondition === 'wind' ? 420 : 900;
    this.weatherFilter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.25);
    this.weatherGain.gain.setTargetAtTime(
      volScale * this.weatherIntensity * this.volume * (this.narratorDuck * 0.65 + 0.35),
      this.ctx.currentTime,
      timeConstant,
    );
  }

  public setWeatherAudio(condition: 'clear' | 'rain' | 'snow' | 'wind', intensity: number): void {
    this.weatherCondition = condition;
    this.weatherIntensity = Math.max(0, Math.min(1, intensity));
    this.applyWeatherGain(0.3);
  }

  public setCrowdHostility(level: number): void {
    const next = Math.max(0, Math.min(1, level));
    if (Math.abs(next - this.crowdHostility) < 0.04) return;
    this.crowdHostility = next;
    this.applyCrowdGain(0.25);
  }

  public setNarratorDucking(active: boolean): void {
    this.narratorDuck = active ? 0.38 : 1.0;
    this.applyCrowdGain(active ? 0.09 : 0.26);
  }

  public unlock(): void {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.startCrowdAmbience();
  }
  public isMuted(): boolean { return this.muted; }
  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyCrowdGain(0.08);
  }
  public toggleMute(): boolean { this.setMuted(!this.muted); return this.muted; }
  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyCrowdGain(0.08);
  }
  public setUiSfx(enabled: boolean): void { this.uiSfx = enabled; }

  private startCrowdAmbience(): void {
    if (!this.ctx || this.crowdStarted) return;
    this.crowdStarted = true;
    const len = this.ctx.sampleRate * 2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048;
      d[i] = (b0 + b1 + b2) * 0.35;
    }
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.7;
    this.crowdFilter = f;
    this.crowdGain = this.ctx.createGain(); this.crowdGain.gain.value = this.muted ? 0 : 0.035 * this.volume;
    src.connect(f); f.connect(this.crowdGain); this.crowdGain.connect(this.ctx.destination); src.start();

    // Subtle weather ambience noise source (rain/wind/snow)
    const wSrc = this.ctx.createBufferSource(); wSrc.buffer = buf; wSrc.loop = true;
    const wf = this.ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1600; wf.Q.value = 0.85;
    this.weatherFilter = wf;
    this.weatherGain = this.ctx.createGain(); this.weatherGain.gain.value = 0;
    wSrc.connect(wf); wf.connect(this.weatherGain); this.weatherGain.connect(this.ctx.destination); wSrc.start();
    this.applyWeatherGain(0.15);
  }

  public playUi(type: UiSfxType): void {
    if (this.muted || !this.uiSfx || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, v = this.volume;
    const tone = (osc: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = osc; o.frequency.setValueAtTime(f0, now + delay); o.frequency.exponentialRampToValueAtTime(f1, now + delay + dur);
      g.gain.setValueAtTime(Math.max(0.0001, vol * v), now + delay); g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      o.connect(g); g.connect(this.ctx.destination); o.start(now + delay); o.stop(now + delay + dur + 0.01);
    };
    if (type === 'hover') tone('sine', 520, 620, 0.04, 0.02);
    else if (type === 'click') tone('triangle', 680, 420, 0.06, 0.06);
    else if (type === 'switch') tone('triangle', 480, 740, 0.075, 0.065);
    else if (type === 'back') tone('sine', 420, 260, 0.08, 0.055);
    else if (type === 'confirm') { tone('triangle', 523, 523, 0.07, 0.06); tone('triangle', 659, 659, 0.09, 0.06, 0.06); }
    else if (type === 'start') { tone('sawtooth', 330, 440, 0.1, 0.04); tone('triangle', 523, 784, 0.18, 0.07, 0.07); }
  }

  public setCrowdIntensity(level: number): void {
    if (!this.crowdGain || !this.ctx || this.muted) return;
    this.lastCrowdIntensity = Math.max(0, Math.min(1, level));
    this.applyCrowdGain(0.22);
  }

  public play(event: SimSoundEvent): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime, p = Math.max(0.2, Math.min(1, event.power ?? 0.6)) * this.volume;
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) => {
      if (!this.ctx) return;
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, now + delay); o.frequency.exponentialRampToValueAtTime(f1, now + delay + dur);
      g.gain.setValueAtTime(Math.max(0.0001, vol), now + delay); g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      o.connect(g); g.connect(this.ctx.destination); o.start(now + delay); o.stop(now + delay + dur + 0.01);
    };
    if (event.type === 'kick') tone('triangle', (145 + p * 75) * (0.92 + Math.random() * 0.16), 42, 0.1, 0.25 * p);
    else if (event.type === 'tackle') tone('sawtooth', 120, 48, 0.09, 0.14 * p);
    else if (event.type === 'bounce') tone('sine', 115, 52, 0.07, 0.11 * p);
    else if (event.type === 'post') tone('square', 620, 240, 0.25, 0.14 * p);
    else if (event.type === 'save') {
      tone('sine', 190, 75, 0.11, 0.16 * p);
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setValueAtTime(0.045 * this.volume, now);
        this.crowdGain.gain.linearRampToValueAtTime(0.14 * this.volume, now + 0.16);
        this.crowdGain.gain.exponentialRampToValueAtTime(0.04 * this.volume, now + 1.1);
      }
    } else if (event.type === 'card') {
      tone('sawtooth', 440, 320, 0.12, 0.08 * p);
      tone('triangle', 320, 220, 0.22, 0.07 * p, 0.08);
    } else if (event.type === 'sub_board') {
      tone('triangle', 587, 880, 0.1, 0.06 * p);
      tone('triangle', 880, 1046, 0.12, 0.055 * p, 0.09);
    } else if (event.type === 'cheer') {
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setValueAtTime(0.04 * this.volume, now);
        this.crowdGain.gain.linearRampToValueAtTime(0.16 * this.volume, now + 0.22);
        this.crowdGain.gain.exponentialRampToValueAtTime(0.04 * this.volume, now + 1.6);
      }
    } else if (event.type === 'boo') {
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setValueAtTime(0.04 * this.volume, now);
        this.crowdGain.gain.linearRampToValueAtTime(0.13 * this.volume, now + 0.15);
        this.crowdGain.gain.exponentialRampToValueAtTime(0.038 * this.volume, now + 1.3);
      }
      tone('sawtooth', 160, 128, 0.35, 0.03 * p);
    } else if (event.type === 'whistle') {
      const o = this.ctx.createOscillator(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(), g = this.ctx.createGain();
      o.frequency.setValueAtTime(2650, now); lfo.frequency.value = 34; lg.gain.value = 90; lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.09 * p, now + 0.02); g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      o.connect(g); g.connect(this.ctx.destination); o.start(now); lfo.start(now); o.stop(now + 0.35); lfo.stop(now + 0.35);
    } else if (event.type === 'goal') {
      if (this.crowdGain) {
        this.crowdGain.gain.cancelScheduledValues(now);
        this.crowdGain.gain.setValueAtTime(0.04 * this.volume, now);
        this.crowdGain.gain.linearRampToValueAtTime(0.26 * this.volume, now + 0.25);
        this.crowdGain.gain.exponentialRampToValueAtTime(0.045 * this.volume, now + 3.0);
      }
      for (const freq of [261.63, 329.63, 392.0]) tone('sawtooth', freq, freq, 1.15, 0.035 * this.volume);
    }
  }
}

export const stadiumAudio = new StadiumAudioEngine();
