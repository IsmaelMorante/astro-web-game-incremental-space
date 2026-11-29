export const PENTATONIC_FREQS = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
] as const;

export const MAX_SHOOT_POLYPHONY = 4;
export const DUCKING_DB = -4;
export const DUCKING_GAIN = Math.pow(10, DUCKING_DB / 20); // ~0.630957
export const AUDIO_MIX_STORAGE_KEY = 'orbita-titan-audio-mix-v1';
export const AUDIO_CHANNELS = ['ambient', 'combat', 'ui'] as const;

export type AudioChannel = (typeof AUDIO_CHANNELS)[number];

export interface AudioChannelSettings {
  readonly volume: number;
  readonly muted: boolean;
}

export interface AudioMixSettings {
  readonly masterVolume: number;
  readonly muted: boolean;
  readonly channels: Readonly<Record<AudioChannel, AudioChannelSettings>>;
}

const BOSS_ALERT_DUCK_SEC = 2.4;

const MASTER_GAIN = 0.9;
const AMBIENT_FILTER_HZ = 460;
const AMBIENT_SWELL_ATTACK_SEC = 2.4;
const AMBIENT_SWELL_HOLD_SEC = 2.2;
const AMBIENT_SWELL_RELEASE_SEC = 3.4;
const AMBIENT_SWELL_DURATION_SEC =
  AMBIENT_SWELL_ATTACK_SEC + AMBIENT_SWELL_HOLD_SEC + AMBIENT_SWELL_RELEASE_SEC;
const AMBIENT_SWELL_INTERVAL_MS = 9600;
const MAX_ACTIVE_AMBIENT_VOICES = 8;

const AMBIENT_CHORDS: readonly (readonly number[])[] = [
  [130.81, 196.0, 293.66], // C3 - G3 - D4 (Cmaj9)
  [110.0, 164.81, 261.63], // A2 - E3 - C4 (Am7)
  [174.61, 261.63, 329.63], // F3 - C4 - E4 (Fmaj9)
  [146.83, 220.0, 329.63], // D3 - A3 - E4 (Dsus2)
];

const AMBIENT_SHIMMER_NOTES = [523.25, 659.25, 587.33, 783.99] as const;
const AMBIENT_VOICE_GAINS = [0.013, 0.01, 0.0075] as const;

export type DuckingSource = 'bossAlert' | 'nova';

interface AmbientVoice {
  readonly osc: OscillatorNode;
  readonly gain: GainNode;
  readonly stopAt: number;
}

interface ToneOptions {
  readonly type: OscillatorType;
  readonly startFreq: number;
  readonly endFreq?: number;
  readonly freqRamp?: 'exponential' | 'linear';
  readonly peakGain: number;
  readonly startTime: number;
  readonly duration: number;
  readonly attackSec?: number;
  readonly stopDelaySec?: number;
  readonly filterStartHz?: number;
  readonly filterEndHz?: number;
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function toPerceptualGain(volume: number): number {
  const safe = clampVolume(volume);
  return safe <= 0 ? 0 : safe * safe;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createDefaultAudioMixSettings(): AudioMixSettings {
  return {
    masterVolume: 1,
    muted: false,
    channels: {
      ambient: { volume: 1, muted: false },
      combat: { volume: 1, muted: false },
      ui: { volume: 1, muted: false },
    },
  };
}

function cloneAudioMixSettings(mix: AudioMixSettings): AudioMixSettings {
  return {
    masterVolume: mix.masterVolume,
    muted: mix.muted,
    channels: {
      ambient: { ...mix.channels.ambient },
      combat: { ...mix.channels.combat },
      ui: { ...mix.channels.ui },
    },
  };
}

function parseChannelSettings(
  raw: unknown,
  fallback: AudioChannelSettings
): AudioChannelSettings {
  if (!isRecord(raw)) return fallback;
  const volume =
    typeof raw.volume === 'number' && Number.isFinite(raw.volume)
      ? clampVolume(raw.volume)
      : fallback.volume;
  const muted = typeof raw.muted === 'boolean' ? raw.muted : fallback.muted;
  return { volume, muted };
}

function validateAudioMixSettings(raw: unknown): AudioMixSettings | null {
  if (!isRecord(raw)) return null;
  const defaults = createDefaultAudioMixSettings();
  const masterVolume =
    typeof raw.masterVolume === 'number' && Number.isFinite(raw.masterVolume)
      ? clampVolume(raw.masterVolume)
      : defaults.masterVolume;
  const muted = typeof raw.muted === 'boolean' ? raw.muted : defaults.muted;
  const rawChannels = isRecord(raw.channels) ? raw.channels : {};
  return {
    masterVolume,
    muted,
    channels: {
      ambient: parseChannelSettings(rawChannels.ambient, defaults.channels.ambient),
      combat: parseChannelSettings(rawChannels.combat, defaults.channels.combat),
      ui: parseChannelSettings(rawChannels.ui, defaults.channels.ui),
    },
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    if (
      !storage ||
      typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function'
    ) {
      return null;
    }
    return storage;
  } catch {
    return null;
  }
}

function loadAudioMixSettings(): AudioMixSettings {
  const storage = getSafeStorage();
  if (!storage) return createDefaultAudioMixSettings();
  try {
    const raw = storage.getItem(AUDIO_MIX_STORAGE_KEY);
    if (!raw) return createDefaultAudioMixSettings();
    const parsed: unknown = JSON.parse(raw);
    return validateAudioMixSettings(parsed) ?? createDefaultAudioMixSettings();
  } catch {
    return createDefaultAudioMixSettings();
  }
}

function persistAudioMixSettings(settings: AudioMixSettings): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(AUDIO_MIX_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}

export function getPentatonicFrequency(comboStep: number): number {
  const safeStep = Number.isFinite(comboStep) ? Math.floor(comboStep) : 0;
  const clampedIndex = Math.max(0, Math.min(PENTATONIC_FREQS.length - 1, safeStep));
  return PENTATONIC_FREQS[clampedIndex];
}

class SpaceAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private combatGain: GainNode | null = null;
  private ambientDuckGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientStarted = false;
  private ambientChordIndex = 0;
  private ambientTimerId: ReturnType<typeof globalThis.setInterval> | null = null;
  private readonly activeAmbientVoices = new Set<AmbientVoice>();

  private mix: AudioMixSettings = loadAudioMixSettings();
  private destroyed = false;
  private lastShootAt = 0;
  private lastLaserAt = 0;
  private lastHitAt = 0;
  private lastOrbAt = 0;
  private activeShootEndTimes: number[] = [];
  private readonly duckingSources = new Set<DuckingSource>();
  private bossAlertDuckUntil = 0;

  getMixSettings(): AudioMixSettings {
    return cloneAudioMixSettings(this.mix);
  }

  setMasterVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    const nextVolume = clampVolume(volume);
    if (this.mix.masterVolume === nextVolume) return;
    this.mix = { ...this.mix, masterVolume: nextVolume };
    persistAudioMixSettings(this.mix);
    this.applyMixGains(0.025);
    this.ensureAmbientSwellIfAudible();
  }

  setChannelVolume(channel: AudioChannel, volume: number): void {
    if (!Number.isFinite(volume)) return;
    const nextVolume = clampVolume(volume);
    if (this.mix.channels[channel].volume === nextVolume) return;
    this.mix = {
      ...this.mix,
      channels: {
        ...this.mix.channels,
        [channel]: { ...this.mix.channels[channel], volume: nextVolume },
      },
    };
    persistAudioMixSettings(this.mix);
    this.applyMixGains(0.025);
    if (channel === 'ambient') {
      this.ensureAmbientSwellIfAudible();
    }
  }

  setChannelMuted(channel: AudioChannel, muted: boolean): void {
    if (this.mix.channels[channel].muted === muted) return;
    this.mix = {
      ...this.mix,
      channels: {
        ...this.mix.channels,
        [channel]: { ...this.mix.channels[channel], muted },
      },
    };
    persistAudioMixSettings(this.mix);
    this.applyMixGains(0.03);
    if (channel === 'ambient') {
      this.ensureAmbientSwellIfAudible();
    }
  }

  toggleChannelMuted(channel: AudioChannel): boolean {
    const nextMuted = !this.mix.channels[channel].muted;
    this.setChannelMuted(channel, nextMuted);
    return nextMuted;
  }

  setMuted(muted: boolean): void {
    const changed = this.mix.muted !== muted;
    this.mix = { ...this.mix, muted };
    if (changed) {
      persistAudioMixSettings(this.mix);
    }
    this.applyMixGains(0.025, 0.06);
    if (!muted) {
      this.ensureAmbientSwellIfAudible();
    }
  }

  isMuted(): boolean {
    return this.mix.muted;
  }

  getActiveShootVoiceCount(): number {
    if (!this.ctx) return this.activeShootEndTimes.length;
    this.pruneShootVoices(this.ctx.currentTime);
    return this.activeShootEndTimes.length;
  }

  isDuckingActive(): boolean {
    if (this.duckingSources.size > 0) return true;
    return this.ctx !== null && this.ctx.currentTime < this.bossAlertDuckUntil;
  }

  getAmbientDuckMultiplier(): number {
    return this.isDuckingActive() ? DUCKING_GAIN : 1;
  }

  setDuckingState(source: DuckingSource, active: boolean): void {
    const hadSource = this.duckingSources.has(source);
    if (active) {
      this.duckingSources.add(source);
    } else {
      this.duckingSources.delete(source);
    }
    if (hadSource !== active) {
      this.applyAmbientDucking();
    }
  }

  unlockFromUserGesture(): void {
    if (typeof window === 'undefined') return;
    this.destroyed = false;
    if (!this.ctx) {
      this.initAudioGraph();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.ctx && !this.ambientStarted) {
      this.startAmbientBed();
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.ambientStarted = false;
    if (this.ambientTimerId !== null) {
      globalThis.clearInterval(this.ambientTimerId);
      this.ambientTimerId = null;
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      const fadeEnd = now + 0.08;
      if (this.ambientGain) {
        this.setGainSmooth(this.ambientGain.gain, 0, now, 0.02);
      }
      if (this.masterGain) {
        this.setGainSmooth(this.masterGain.gain, 0, now, 0.02);
      }
      for (const voice of this.activeAmbientVoices) {
        this.setGainSmooth(voice.gain.gain, 0, now, 0.018);
        try {
          voice.osc.stop(fadeEnd);
        } catch {
          // Ignore voices already stopped by the Web Audio runtime.
        }
      }
    }

    this.activeAmbientVoices.clear();
    this.activeShootEndTimes = [];
    this.duckingSources.clear();
    this.bossAlertDuckUntil = 0;
    this.ambientFilter = null;
  }

  private getEffectiveMasterGain(): number {
    if (this.mix.muted || this.mix.masterVolume <= 0) return 0;
    return MASTER_GAIN * toPerceptualGain(this.mix.masterVolume);
  }

  private getEffectiveChannelGain(channel: AudioChannel): number {
    const ch = this.mix.channels[channel];
    if (this.mix.muted || ch.muted || ch.volume <= 0) return 0;
    return toPerceptualGain(ch.volume);
  }

  private isAmbientAudible(): boolean {
    const ambient = this.mix.channels.ambient;
    return (
      !this.destroyed &&
      !this.mix.muted &&
      this.mix.masterVolume > 0 &&
      !ambient.muted &&
      ambient.volume > 0
    );
  }

  private applyMixGains(masterTc = 0.025, ambientTc = masterTc): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      this.setGainSmooth(this.masterGain.gain, this.getEffectiveMasterGain(), now, masterTc);
    }
    if (this.combatGain) {
      this.setGainSmooth(
        this.combatGain.gain,
        this.getEffectiveChannelGain('combat'),
        now,
        masterTc
      );
    }
    if (this.ambientGain) {
      this.setGainSmooth(
        this.ambientGain.gain,
        this.getEffectiveChannelGain('ambient'),
        now,
        ambientTc
      );
    }
    if (this.uiGain) {
      this.setGainSmooth(this.uiGain.gain, this.getEffectiveChannelGain('ui'), now, masterTc);
    }
  }

  private ensureAmbientSwellIfAudible(): void {
    if (!this.ctx || !this.ambientStarted || !this.isAmbientAudible()) return;
    this.pruneAmbientVoices(this.ctx.currentTime);
    if (this.activeAmbientVoices.size === 0) {
      this.scheduleAmbientSwell();
    }
  }

  private initAudioGraph(): void {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.004, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);

    // Keep gain node creation order (master, combat, ambientDuck, ambient, ui) stable for audio tests.
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.getEffectiveMasterGain(), ctx.currentTime);
    master.connect(compressor);
    compressor.connect(ctx.destination);

    const combat = ctx.createGain();
    combat.gain.setValueAtTime(this.getEffectiveChannelGain('combat'), ctx.currentTime);
    combat.connect(master);

    const ambientDuck = ctx.createGain();
    ambientDuck.gain.setValueAtTime(this.getAmbientDuckMultiplier(), ctx.currentTime);
    ambientDuck.connect(master);

    const ambient = ctx.createGain();
    ambient.gain.setValueAtTime(0, ctx.currentTime);
    ambient.connect(ambientDuck);

    const ui = ctx.createGain();
    ui.gain.setValueAtTime(this.getEffectiveChannelGain('ui'), ctx.currentTime);
    ui.connect(master);

    this.ctx = ctx;
    this.masterGain = master;
    this.combatGain = combat;
    this.ambientDuckGain = ambientDuck;
    this.ambientGain = ambient;
    this.uiGain = ui;
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.ambientGain || this.ambientStarted || this.destroyed) return;
    this.ambientStarted = true;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(AMBIENT_FILTER_HZ, now);
    filter.connect(this.ambientGain);
    this.ambientFilter = filter;

    this.setGainSmooth(
      this.ambientGain.gain,
      this.getEffectiveChannelGain('ambient'),
      now,
      0.35
    );
    if (this.isAmbientAudible()) {
      this.scheduleAmbientSwell();
    }

    if (this.ambientTimerId !== null) {
      globalThis.clearInterval(this.ambientTimerId);
    }
    this.ambientTimerId = globalThis.setInterval(() => {
      if (!this.isAmbientAudible() || !this.ctx || this.ctx.state !== 'running') return;
      this.scheduleAmbientSwell();
    }, AMBIENT_SWELL_INTERVAL_MS);
  }

  private pruneAmbientVoices(now: number): void {
    for (const voice of this.activeAmbientVoices) {
      if (voice.stopAt <= now) {
        this.activeAmbientVoices.delete(voice);
      }
    }
  }

  private scheduleAmbientSwell(): void {
    if (!this.ctx || !this.ambientFilter || this.destroyed) return;
    const now = this.ctx.currentTime;
    this.pruneAmbientVoices(now);
    if (this.activeAmbientVoices.size >= MAX_ACTIVE_AMBIENT_VOICES) return;

    const chordIdx = this.ambientChordIndex % AMBIENT_CHORDS.length;
    const chord = AMBIENT_CHORDS[chordIdx];
    this.ambientChordIndex += 1;

    chord.forEach((freq, idx) => {
      const peakGain = AMBIENT_VOICE_GAINS[idx] ?? 0.0075;
      this.spawnAmbientVoice(freq, peakGain, now + idx * 0.16, AMBIENT_SWELL_DURATION_SEC);
    });

    if (chordIdx % 2 === 1) {
      const shimmerFreq = AMBIENT_SHIMMER_NOTES[(chordIdx - 1) % AMBIENT_SHIMMER_NOTES.length];
      this.spawnAmbientVoice(shimmerFreq, 0.0032, now + 1.2, AMBIENT_SWELL_DURATION_SEC - 1.6);
    }
  }

  private spawnAmbientVoice(
    freq: number,
    peakGain: number,
    startTime: number,
    duration: number
  ): void {
    if (!this.ctx || !this.ambientFilter) return;

    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const attackEnd = startTime + AMBIENT_SWELL_ATTACK_SEC;
    const releaseStart = startTime + Math.max(AMBIENT_SWELL_ATTACK_SEC + 0.4, duration - AMBIENT_SWELL_RELEASE_SEC);
    const stopAt = startTime + duration;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, attackEnd);
    gain.gain.setValueAtTime(peakGain, releaseStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, Math.max(releaseStart + 0.1, stopAt - 0.12));
    gain.gain.linearRampToValueAtTime(0, stopAt);

    const voice: AmbientVoice = { osc, gain, stopAt };
    this.activeAmbientVoices.add(voice);
    osc.onended = () => {
      this.activeAmbientVoices.delete(voice);
    };

    osc.connect(gain);
    gain.connect(this.ambientFilter);
    osc.start(startTime);
    osc.stop(stopAt);
  }

  private setGainSmooth(
    param: AudioParam,
    target: number,
    now: number,
    timeConstant: number
  ): void {
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(target, now, timeConstant);
    } else {
      param.setValueAtTime(target, now);
    }
  }

  private applyAmbientDucking(): void {
    if (!this.ctx || !this.ambientDuckGain) return;
    const now = this.ctx.currentTime;
    const active = this.isDuckingActive();
    const target = active ? DUCKING_GAIN : 1.0;
    this.setGainSmooth(this.ambientDuckGain.gain, target, now, active ? 0.035 : 0.14);
  }

  private getReadyOutput(channel: 'combat' | 'ui'): { ctx: AudioContext; out: AudioNode } | null {
    if (this.destroyed || this.mix.muted || this.mix.masterVolume <= 0 || !this.ctx) return null;
    if (this.ctx.state === 'suspended') return null;
    const channelMix = this.mix.channels[channel];
    if (channelMix.muted || channelMix.volume <= 0) return null;
    const out = channel === 'combat' ? this.combatGain : this.uiGain;
    if (!out) return null;
    this.applyAmbientDucking();
    return { ctx: this.ctx, out };
  }

  private pruneShootVoices(now: number): void {
    this.activeShootEndTimes = this.activeShootEndTimes.filter((endAt) => endAt > now);
  }

  private playTone(ctx: AudioContext, out: AudioNode, opts: ToneOptions): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const attackSec = opts.attackSec ?? 0.004;
    const fadeStart = opts.startTime + Math.min(attackSec, opts.duration * 0.25);
    const decayEnd = opts.startTime + opts.duration;
    const stopAt = decayEnd + (opts.stopDelaySec ?? 0.01);

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.startFreq, opts.startTime);
    if (opts.endFreq !== undefined && opts.endFreq !== opts.startFreq) {
      if (opts.freqRamp === 'linear') {
        osc.frequency.linearRampToValueAtTime(Math.max(20, opts.endFreq), decayEnd);
      } else {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), decayEnd);
      }
    }

    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(opts.peakGain, fadeStart);
    gain.gain.exponentialRampToValueAtTime(0.0001, decayEnd);

    if (opts.filterStartHz !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(opts.filterStartHz, opts.startTime);
      if (opts.filterEndHz !== undefined && opts.filterEndHz !== opts.filterStartHz) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.filterEndHz), decayEnd);
      }
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(out);
    osc.start(opts.startTime);
    osc.stop(stopAt);
  }

  private playSequence(
    ctx: AudioContext,
    out: AudioNode,
    notes: readonly number[],
    stepSec: number,
    baseOpts: Omit<ToneOptions, 'startFreq' | 'startTime'>
  ): void {
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      this.playTone(ctx, out, {
        ...baseOpts,
        startFreq: freq,
        startTime: now + i * stepSec,
      });
    });
  }

  playShoot(isDrone = false): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime;
    this.pruneShootVoices(now);
    if (this.activeShootEndTimes.length >= MAX_SHOOT_POLYPHONY) return;

    const minInterval = isDrone ? 0.09 : 0.065;
    if (now - this.lastShootAt < minInterval) return;
    this.lastShootAt = now;

    const stopAt = now + 0.07;
    this.activeShootEndTimes.push(stopAt);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isDrone ? 'triangle' : 'sine';
    const startFreq = isDrone ? 740 : 540;
    const endFreq = isDrone ? 340 : 210;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.06);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(isDrone ? 0.022 : 0.032, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.onended = () => {
      const idx = this.activeShootEndTimes.indexOf(stopAt);
      if (idx !== -1) this.activeShootEndTimes.splice(idx, 1);
    };

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(stopAt);
  }

  playManualPulse(): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: 'sawtooth',
      startFreq: 920,
      endFreq: 280,
      peakGain: 0.044,
      startTime: ctx.currentTime,
      duration: 0.11,
      stopDelaySec: 0.005,
      filterStartHz: 2200,
      filterEndHz: 700,
    });
  }

  playLaserBeam(): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime;
    if (now - this.lastLaserAt < 0.045) return;
    this.lastLaserAt = now;

    this.playTone(ctx, out, {
      type: 'sawtooth',
      startFreq: 1180,
      endFreq: 190,
      peakGain: 0.045,
      startTime: now,
      duration: 0.18,
      filterStartHz: 2400,
      filterEndHz: 620,
    });
  }

  playHit(isCrit = false): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime;
    if (now - this.lastHitAt < (isCrit ? 0.035 : 0.06)) return;
    this.lastHitAt = now;

    this.playTone(ctx, out, {
      type: isCrit ? 'square' : 'triangle',
      startFreq: isCrit ? 320 : 185,
      endFreq: isCrit ? 120 : 85,
      peakGain: isCrit ? 0.032 : 0.02,
      startTime: now,
      duration: 0.058,
      attackSec: 0.003,
      stopDelaySec: 0.007,
      filterStartHz: isCrit ? 1600 : undefined,
      filterEndHz: isCrit ? 600 : undefined,
    });
  }

  playDestroy(isEnemyOrBoss = false): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: isEnemyOrBoss ? 'sawtooth' : 'triangle',
      startFreq: isEnemyOrBoss ? 220 : 165,
      endFreq: 42,
      peakGain: isEnemyOrBoss ? 0.056 : 0.044,
      startTime: ctx.currentTime,
      duration: 0.19,
      filterStartHz: isEnemyOrBoss ? 850 : 950,
      filterEndHz: 150,
    });
  }

  playOrbCollect(comboStep: number, isCore = false): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime;
    if (!isCore && now - this.lastOrbAt < 0.045) return;
    this.lastOrbAt = now;

    const baseFreq = getPentatonicFrequency(comboStep);
    this.playTone(ctx, out, {
      type: isCore ? 'triangle' : 'sine',
      startFreq: baseFreq,
      endFreq: baseFreq * (isCore ? 1.5 : 1.12),
      peakGain: isCore ? 0.058 : 0.036,
      startTime: now,
      duration: isCore ? 0.18 : 0.1,
      attackSec: 0.003,
    });
  }

  playRankUp(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [440, 554.37, 659.25, 880], 0.055, {
      type: 'triangle',
      peakGain: 0.06,
      duration: 0.24,
    });
  }

  playPrestige(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [261.63, 392.0, 523.25, 659.25, 783.99, 1046.5], 0.065, {
      type: 'sine',
      peakGain: 0.065,
      duration: 0.42,
      stopDelaySec: 0.02,
    });
  }

  playEmp(): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: 'sine',
      startFreq: 440,
      endFreq: 48,
      peakGain: 0.095,
      startTime: ctx.currentTime,
      duration: 0.45,
      attackSec: 0.005,
    });
  }

  playDeflectorPulse(): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: 'triangle',
      startFreq: 320,
      endFreq: 980,
      peakGain: 0.065,
      startTime: ctx.currentTime,
      duration: 0.18,
    });
  }

  playContractComplete(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [587.33, 783.99, 1174.66], 0.05, {
      type: 'triangle',
      peakGain: 0.058,
      duration: 0.22,
    });
  }

  playPlayerHit(): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: 'square',
      startFreq: 140,
      endFreq: 70,
      peakGain: 0.04,
      startTime: ctx.currentTime,
      duration: 0.13,
      filterStartHz: 650,
      filterEndHz: 260,
    });
  }

  playSell(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [523.25, 659.25, 783.99], 0.05, {
      type: 'sine',
      peakGain: 0.05,
      duration: 0.14,
    });
  }

  playUpgrade(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [392.0, 523.25, 659.25], 0.045, {
      type: 'triangle',
      peakGain: 0.054,
      duration: 0.12,
    });
  }

  playMilestone(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [523.25, 659.25, 783.99, 1046.5], 0.055, {
      type: 'sine',
      peakGain: 0.064,
      duration: 0.25,
    });
  }

  playBossAlert(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime;
    this.bossAlertDuckUntil = Math.max(this.bossAlertDuckUntil, now + BOSS_ALERT_DUCK_SEC);
    this.applyAmbientDucking();

    [0, 0.22].forEach((offset) => {
      this.playTone(ctx, out, {
        type: 'sawtooth',
        startFreq: 196,
        endFreq: 146.83,
        freqRamp: 'linear',
        peakGain: 0.06,
        startTime: now + offset,
        duration: 0.19,
        attackSec: 0.005,
        filterStartHz: 1100,
      });
    });
  }

  playVictory(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    this.playSequence(ready.ctx, ready.out, [523.25, 659.25, 783.99, 1046.5], 0.08, {
      type: 'triangle',
      peakGain: 0.062,
      duration: 0.45,
    });
  }

  playEventStart(isInterference = false): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    const notes = isInterference ? [659.25, 493.88, 659.25] : [440, 659.25, 880];
    this.playSequence(ready.ctx, ready.out, notes, 0.065, {
      type: isInterference ? 'sawtooth' : 'sine',
      peakGain: isInterference ? 0.046 : 0.052,
      duration: 0.22,
      stopDelaySec: 0.02,
      filterStartHz: isInterference ? 1500 : undefined,
    });
  }

  playBossPhase2(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    const { ctx, out } = ready;

    const now = ctx.currentTime;
    this.bossAlertDuckUntil = Math.max(this.bossAlertDuckUntil, now + 1.8);
    this.applyAmbientDucking();

    [220, 311.13, 440].forEach((freq, i) => {
      this.playTone(ctx, out, {
        type: 'sawtooth',
        startFreq: freq,
        endFreq: freq * 1.12,
        peakGain: 0.052,
        startTime: now + i * 0.055,
        duration: 0.16,
        filterStartHz: 1350,
      });
    });
  }

  playDeflectorCounter(): void {
    const ready = this.getReadyOutput('combat');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: 'triangle',
      startFreq: 980,
      endFreq: 420,
      peakGain: 0.054,
      startTime: ctx.currentTime,
      duration: 0.12,
    });
  }

  playUiClick(): void {
    const ready = this.getReadyOutput('ui');
    if (!ready) return;
    const { ctx, out } = ready;

    this.playTone(ctx, out, {
      type: 'sine',
      startFreq: 760,
      endFreq: 520,
      peakGain: 0.025,
      startTime: ctx.currentTime,
      duration: 0.045,
      attackSec: 0.002,
      stopDelaySec: 0.005,
    });
  }
}

export const spaceAudio = new SpaceAudioEngine();
