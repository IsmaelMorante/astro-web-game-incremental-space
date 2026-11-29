import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AudioChannel, AudioMixSettings } from '../../src/features/orbita-titan/game/audio';

class MemoryStorage {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

interface ParamCall {
  readonly method: 'setValueAtTime' | 'setTargetAtTime';
  readonly value: number;
}

class MockAudioParam {
  readonly calls: ParamCall[] = [];

  setValueAtTime(value: number): void {
    this.calls.push({ method: 'setValueAtTime', value });
  }

  exponentialRampToValueAtTime(): void {}

  linearRampToValueAtTime(): void {}

  setTargetAtTime(value: number): void {
    this.calls.push({ method: 'setTargetAtTime', value });
  }
}

class MockGainNode {
  readonly gain = new MockAudioParam();

  connect(): void {}
}

class MockOscillatorNode {
  type: OscillatorType = 'sine';
  readonly frequency = new MockAudioParam();
  onended: (() => void) | null = null;

  connect(): void {}
  start(): void {}
  stop(): void {}
}

class MockAudioContext {
  currentTime = 1.0;
  state: AudioContextState = 'running';
  readonly destination = {};
  readonly gainNodes: MockGainNode[] = [];
  readonly oscillators: MockOscillatorNode[] = [];

  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  createDynamicsCompressor() {
    const param = new MockAudioParam();
    return {
      threshold: param,
      knee: param,
      ratio: param,
      attack: param,
      release: param,
      connect(): void {},
    };
  }

  createGain(): MockGainNode {
    const node = new MockGainNode();
    this.gainNodes.push(node);
    return node;
  }

  createBiquadFilter() {
    return {
      type: 'lowpass',
      frequency: new MockAudioParam(),
      connect(): void {},
    };
  }

  createOscillator(): MockOscillatorNode {
    const osc = new MockOscillatorNode();
    this.oscillators.push(osc);
    return osc;
  }
}

async function loadAudioModule(options: {
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  throwingStorageGetter?: boolean;
  withAudioContext?: boolean;
} = {}) {
  vi.resetModules();
  const mockCtx = options.withAudioContext ? new MockAudioContext() : null;
  const windowStub: Record<string, unknown> = {};

  if (options.throwingStorageGetter) {
    Object.defineProperty(windowStub, 'localStorage', {
      get() {
        throw new Error('localStorage blocked');
      },
    });
  } else if (options.storage) {
    windowStub.localStorage = options.storage;
  }

  if (mockCtx) {
    windowStub.AudioContext = function MockAudioContextCtor() {
      return mockCtx;
    };
  }

  vi.stubGlobal('window', windowStub);
  const audioModule = await import('../../src/features/orbita-titan/game/audio');
  return { ...audioModule, mockCtx };
}

describe('Órbita Titán — H9.2 (Mezclador de audio de 3 canales y persistencia)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('H9.2-1: getMixSettings() devuelve los valores por defecto (masterVolume=1, muted=false y 3 canales a 1/false)', async () => {
    const storage = new MemoryStorage();
    const {
      spaceAudio,
      AUDIO_CHANNELS,
      AUDIO_MIX_STORAGE_KEY,
      createDefaultAudioMixSettings,
    } = await loadAudioModule({ storage });

    expect(AUDIO_MIX_STORAGE_KEY).toBe('orbita-titan-audio-mix-v1');
    expect(AUDIO_CHANNELS).toEqual(['ambient', 'combat', 'ui']);

    const expectedDefaults: AudioMixSettings = {
      masterVolume: 1,
      muted: false,
      channels: {
        ambient: { volume: 1, muted: false },
        combat: { volume: 1, muted: false },
        ui: { volume: 1, muted: false },
      },
    };

    expect(createDefaultAudioMixSettings()).toEqual(expectedDefaults);
    expect(spaceAudio.getMixSettings()).toEqual(expectedDefaults);
    expect(spaceAudio.isMuted()).toBe(false);

    // Mutar la copia devuelta no debe alterar el estado interno del motor.
    const snapshot = spaceAudio.getMixSettings();
    Reflect.set(snapshot.channels.combat, 'volume', 0.1);
    expect(spaceAudio.getMixSettings().channels.combat.volume).toBe(1);
  });

  it('H9.2-2: setChannelVolume, setChannelMuted y toggleChannelMuted operan por canal sin mutar canales hermanos y acotan volumen a [0, 1]', async () => {
    const storage = new MemoryStorage();
    const { spaceAudio, mockCtx } = await loadAudioModule({
      storage,
      withAudioContext: true,
    });
    spaceAudio.unlockFromUserGesture();

    const channels: readonly AudioChannel[] = ['ambient', 'combat', 'ui'];
    expect(channels).toHaveLength(3);

    spaceAudio.setChannelVolume('ambient', 0.45);
    expect(spaceAudio.getMixSettings().channels).toEqual({
      ambient: { volume: 0.45, muted: false },
      combat: { volume: 1, muted: false },
      ui: { volume: 1, muted: false },
    });

    spaceAudio.setChannelVolume('combat', -0.5);
    expect(spaceAudio.getMixSettings().channels).toEqual({
      ambient: { volume: 0.45, muted: false },
      combat: { volume: 0, muted: false },
      ui: { volume: 1, muted: false },
    });

    spaceAudio.setChannelVolume('ui', 1.8);
    expect(spaceAudio.getMixSettings().channels).toEqual({
      ambient: { volume: 0.45, muted: false },
      combat: { volume: 0, muted: false },
      ui: { volume: 1, muted: false },
    });

    spaceAudio.setChannelVolume('ambient', Number.NaN);
    spaceAudio.setChannelVolume('ambient', Number.POSITIVE_INFINITY);
    expect(spaceAudio.getMixSettings().channels.ambient.volume).toBe(0.45);

    spaceAudio.setChannelMuted('ui', true);
    expect(spaceAudio.getMixSettings().channels).toEqual({
      ambient: { volume: 0.45, muted: false },
      combat: { volume: 0, muted: false },
      ui: { volume: 1, muted: true },
    });

    expect(spaceAudio.toggleChannelMuted('combat')).toBe(true);
    expect(spaceAudio.getMixSettings().channels.combat.muted).toBe(true);
    expect(spaceAudio.getMixSettings().channels.ambient.muted).toBe(false);
    expect(spaceAudio.getMixSettings().channels.ui.muted).toBe(true);

    expect(spaceAudio.toggleChannelMuted('combat')).toBe(false);
    expect(spaceAudio.getMixSettings().channels.combat.muted).toBe(false);

    // Mutear 'ui' suprime UI mientras el canal hermano 'combat' sigue emitiendo.
    spaceAudio.setChannelVolume('combat', 0.6);
    const oscBeforeUi = mockCtx?.oscillators.length ?? 0;
    spaceAudio.playUiClick();
    expect(mockCtx?.oscillators.length).toBe(oscBeforeUi);

    spaceAudio.playManualPulse();
    expect(mockCtx?.oscillators.length).toBe(oscBeforeUi + 1);
  });

  it('H9.2-3: setMasterVolume y setMuted controlan el maestro global, acotan [0, 1] y preservan los canales', async () => {
    const storage = new MemoryStorage();
    const { spaceAudio, mockCtx } = await loadAudioModule({
      storage,
      withAudioContext: true,
    });
    spaceAudio.unlockFromUserGesture();

    spaceAudio.setChannelVolume('ambient', 0.5);
    spaceAudio.setChannelVolume('combat', 0.8);
    spaceAudio.setChannelMuted('ui', true);

    spaceAudio.setMasterVolume(-0.2);
    expect(spaceAudio.getMixSettings().masterVolume).toBe(0);

    spaceAudio.setMasterVolume(2.5);
    expect(spaceAudio.getMixSettings().masterVolume).toBe(1);

    spaceAudio.setMasterVolume(Number.NaN);
    spaceAudio.setMasterVolume(Number.NEGATIVE_INFINITY);
    expect(spaceAudio.getMixSettings().masterVolume).toBe(1);

    spaceAudio.setMasterVolume(0.5);
    expect(spaceAudio.getMixSettings().masterVolume).toBe(0.5);
    // Orden de creación en initAudioGraph: 0=master, 1=combat, 2=ambientDuck, 3=ambient, 4=ui
    const masterGainNode = mockCtx?.gainNodes[0];
    expect(masterGainNode?.gain.calls.at(-1)?.value).toBeCloseTo(0.9 * 0.5 * 0.5, 6);

    spaceAudio.setMuted(true);
    expect(spaceAudio.isMuted()).toBe(true);
    expect(spaceAudio.getMixSettings()).toEqual({
      masterVolume: 0.5,
      muted: true,
      channels: {
        ambient: { volume: 0.5, muted: false },
        combat: { volume: 0.8, muted: false },
        ui: { volume: 1, muted: true },
      },
    });
    expect(masterGainNode?.gain.calls.at(-1)?.value).toBe(0);

    const oscBeforeMuted = mockCtx?.oscillators.length ?? 0;
    spaceAudio.playManualPulse();
    expect(mockCtx?.oscillators.length).toBe(oscBeforeMuted);

    spaceAudio.setMuted(false);
    expect(spaceAudio.isMuted()).toBe(false);
    expect(spaceAudio.getMixSettings().channels.ui.muted).toBe(true);
    expect(masterGainNode?.gain.calls.at(-1)?.value).toBeCloseTo(0.9 * 0.5 * 0.5, 6);

    spaceAudio.playManualPulse();
    expect(mockCtx?.oscillators.length).toBe(oscBeforeMuted + 1);
  });

  it('H9.2-4a: persiste y recarga la mezcla completa en localStorage bajo orbita-titan-audio-mix-v1', async () => {
    const storage = new MemoryStorage();
    const first = await loadAudioModule({ storage });

    first.spaceAudio.setMasterVolume(0.7);
    first.spaceAudio.setMuted(true);
    first.spaceAudio.setChannelVolume('ambient', 0.35);
    first.spaceAudio.setChannelVolume('combat', 0.9);
    first.spaceAudio.setChannelMuted('combat', true);
    first.spaceAudio.toggleChannelMuted('ui');

    const persistedRaw = storage.getItem(first.AUDIO_MIX_STORAGE_KEY);
    expect(persistedRaw).not.toBeNull();
    const persistedJson: unknown = JSON.parse(persistedRaw ?? '');
    expect(persistedJson).toEqual({
      masterVolume: 0.7,
      muted: true,
      channels: {
        ambient: { volume: 0.35, muted: false },
        combat: { volume: 0.9, muted: true },
        ui: { volume: 1, muted: true },
      },
    });

    const reloaded = await loadAudioModule({ storage });
    expect(reloaded.spaceAudio.getMixSettings()).toEqual(persistedJson);
    expect(reloaded.spaceAudio.isMuted()).toBe(true);
  });

  it('H9.2-4b: hace fallback limpio a defaults cuando localStorage tiene JSON corrupto o inválido', async () => {
    const storage = new MemoryStorage();
    storage.setItem('orbita-titan-audio-mix-v1', '{malformed-json: [');

    const fromMalformed = await loadAudioModule({ storage });
    expect(fromMalformed.spaceAudio.getMixSettings()).toEqual(
      fromMalformed.createDefaultAudioMixSettings()
    );

    // JSON válido pero con estructura inválida o valores fuera de rango
    storage.setItem(
      'orbita-titan-audio-mix-v1',
      JSON.stringify({
        masterVolume: 4,
        muted: 'yes',
        channels: {
          ambient: { volume: -3, muted: true },
          combat: 'bad',
        },
      })
    );
    const fromPartial = await loadAudioModule({ storage });
    expect(fromPartial.spaceAudio.getMixSettings()).toEqual({
      masterVolume: 1,
      muted: false,
      channels: {
        ambient: { volume: 0, muted: true },
        combat: { volume: 1, muted: false },
        ui: { volume: 1, muted: false },
      },
    });
  });

  it('H9.2-4c: opera sin lanzar errores cuando localStorage lanza excepciones al leer o escribir', async () => {
    const throwingStorage: Pick<Storage, 'getItem' | 'setItem'> = {
      getItem() {
        throw new Error('Quota or security error on getItem');
      },
      setItem() {
        throw new Error('Quota or security error on setItem');
      },
    };

    const withThrowingMethods = await loadAudioModule({ storage: throwingStorage });
    expect(withThrowingMethods.spaceAudio.getMixSettings()).toEqual(
      withThrowingMethods.createDefaultAudioMixSettings()
    );

    expect(() => {
      withThrowingMethods.spaceAudio.setMasterVolume(0.4);
      withThrowingMethods.spaceAudio.setChannelVolume('ambient', 0.2);
      withThrowingMethods.spaceAudio.setChannelMuted('ui', true);
      withThrowingMethods.spaceAudio.setMuted(true);
    }).not.toThrow();

    expect(withThrowingMethods.spaceAudio.getMixSettings()).toEqual({
      masterVolume: 0.4,
      muted: true,
      channels: {
        ambient: { volume: 0.2, muted: false },
        combat: { volume: 1, muted: false },
        ui: { volume: 1, muted: true },
      },
    });

    const withBlockedGetter = await loadAudioModule({ throwingStorageGetter: true });
    expect(withBlockedGetter.spaceAudio.getMixSettings()).toEqual(
      withBlockedGetter.createDefaultAudioMixSettings()
    );
    expect(() => withBlockedGetter.spaceAudio.toggleChannelMuted('combat')).not.toThrow();
    expect(withBlockedGetter.spaceAudio.getMixSettings().channels.combat.muted).toBe(true);
  });
});
