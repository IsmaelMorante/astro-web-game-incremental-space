import { afterEach, describe, expect, it, vi } from 'vitest';
import { getShipStats } from '../../src/features/orbita-titan/game/formulas';
import {
  PALETTE,
  PLANETS,
  SHIP_X,
  SHIP_Y,
  createInitialSaveData,
  type CombatTarget,
  type FloatingText,
  type Projectile,
  type RenderFrameState,
} from '../../src/features/orbita-titan/game/types';
import {
  GameFeelController,
  HITSTOP_DURATIONS_SEC,
  MAX_SHAKE_OFFSET_PX,
  RECOIL_SPRING_D,
  RECOIL_SPRING_K,
  SCREEN_SHAKE_STORAGE_KEY,
  TRAUMA_DECAY_PER_SEC,
  isScreenShakeEnabled,
  setScreenShakeEnabled,
} from '../../src/features/orbita-titan/phaser/GameFeelController';

function createBaseRenderFrameState(
  overrides: Partial<RenderFrameState> = {}
): RenderFrameState {
  const save = createInitialSaveData();
  const stats = getShipStats(save.mejoras, save.sobremarcha, save.flota);

  return {
    planetaActual: 1,
    objetivosPorPlaneta: { ...save.objetivosPorPlaneta },
    stationTier: 1,
    fleetFormation: 'vanguardia',
    novaCharge: 0,
    novaActiveRemaining: 0,
    timeScale: 1,
    sectorModifierState: {
      id: 'cinturonEstable',
      phase: 'idle',
      timerSec: 0,
      durationSec: 0,
      activeEffectLabel: null,
    },
    tacticalEvent: null,
    anomaliaActiva: false,
    oleadaAnomalia: 0,
    anomalyWaveKills: 0,
    stars: [],
    ambientMotes: [],
    warpGrid: [],
    meteorStreaks: [],
    activeEvent: null,
    visualTime: 0,
    hitstopTimer: 0,
    shakeIntensity: 0,
    orbs: [],
    targets: [],
    beams: [],
    projectiles: [],
    particles: [],
    shockwaves: [],
    floatingTexts: [],
    shipAngle: 0,
    shipHitFlash: 0,
    sobrecargaTimer: 0,
    escudoActual: stats.escudoMax,
    cascoActual: stats.cascoMax,
    stats,
    mejoras: { ...save.mejoras },
    tecnologia: { ...save.tecnologia },
    deflectorCooldown: 0,
    deflectorMaxCooldown: 8,
    droneOrbitAngle: 0,
    fleetUnits: [],
    activeTarget: null,
    lockedTargetId: null,
    pointerLogicalX: null,
    pointerLogicalY: null,
    orbCombo: 0,
    orbComboTimer: 0,
    alertaTexto: null,
    sectorTransitionFlash: 0,
    sectorTransitionColor: PLANETS[1].theme.enemyAccent,
    disintegratorProgress: 0,
    ...overrides,
  };
}

function makeProjectile(overrides: Partial<Projectile> = {}): Projectile {
  return {
    id: 1,
    x: SHIP_X,
    y: SHIP_Y,
    vx: 740,
    vy: 0,
    damage: 10,
    isCrit: false,
    fromPlayer: true,
    sourceKind: 'manual',
    targetId: null,
    color: PALETTE.shipAndDrone,
    radius: 3,
    life: 1,
    ...overrides,
  };
}

function makeBossTarget(destroyedWeakpoint: boolean): CombatTarget {
  return {
    id: 99,
    spawnOrder: 1,
    kind: 'jefe',
    name: 'Titán Prueba',
    x: SHIP_X + 180,
    y: SHIP_Y,
    vx: 0,
    vy: 0,
    orbitAngle: 0,
    orbitRadius: 180,
    desiredOrbitRadius: 180,
    orbitSpeed: 0,
    radius: 36,
    hp: 400,
    maxHp: 500,
    damage: 15,
    fireInterval: 2,
    fireCooldown: 1,
    empStunTimer: 0,
    reward: 100,
    coreDropCount: 1,
    xpValue: 50,
    hitFlash: 0,
    telegraph: 0,
    rotation: 0,
    rotSpeed: 0,
    vertices: [1, 1, 1, 1, 1, 1, 1, 1],
    bossPhase: 1,
    bossWeakpoints: [
      {
        id: 1,
        offsetAngle: 0,
        offsetDist: 28,
        hp: destroyedWeakpoint ? 0 : 125,
        maxHp: 125,
        destroyed: destroyedWeakpoint,
      },
    ],
  };
}

function makeFloatingText(text: string): FloatingText {
  return {
    x: SHIP_X + 40,
    y: SHIP_Y - 20,
    text,
    color: PALETTE.mineralGold,
    life: 0.7,
    maxLife: 0.7,
    vy: -25,
    scale: 1,
  };
}

interface RecordedAudioParamCall {
  readonly method: 'setValueAtTime' | 'exponentialRampToValueAtTime' | 'linearRampToValueAtTime' | 'setTargetAtTime';
  readonly value: number;
  readonly time: number;
  readonly timeConstant?: number;
}

class MockAudioParam {
  readonly calls: RecordedAudioParamCall[] = [];

  setValueAtTime(value: number, time: number): void {
    this.calls.push({ method: 'setValueAtTime', value, time });
  }

  exponentialRampToValueAtTime(value: number, time: number): void {
    this.calls.push({ method: 'exponentialRampToValueAtTime', value, time });
  }

  linearRampToValueAtTime(value: number, time: number): void {
    this.calls.push({ method: 'linearRampToValueAtTime', value, time });
  }

  setTargetAtTime(value: number, time: number, timeConstant: number): void {
    this.calls.push({ method: 'setTargetAtTime', value, time, timeConstant });
  }
}

class MockGainNode {
  readonly gain = new MockAudioParam();

  connect(): void {}
}

class MockBiquadFilterNode {
  type = 'lowpass';
  readonly frequency = new MockAudioParam();

  connect(): void {}
}

class MockDynamicsCompressorNode {
  readonly threshold = new MockAudioParam();
  readonly knee = new MockAudioParam();
  readonly ratio = new MockAudioParam();
  readonly attack = new MockAudioParam();
  readonly release = new MockAudioParam();

  connect(): void {}
}

class MockOscillatorNode {
  type: OscillatorType = 'sine';
  readonly frequency = new MockAudioParam();
  onended: (() => void) | null = null;
  startedAt: number | null = null;
  stoppedAt: number | null = null;

  connect(): void {}

  start(when = 0): void {
    this.startedAt = when;
  }

  stop(when = 0): void {
    this.stoppedAt = when;
  }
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

  createDynamicsCompressor(): MockDynamicsCompressorNode {
    return new MockDynamicsCompressorNode();
  }

  createGain(): MockGainNode {
    const node = new MockGainNode();
    this.gainNodes.push(node);
    return node;
  }

  createBiquadFilter(): MockBiquadFilterNode {
    return new MockBiquadFilterNode();
  }

  createOscillator(): MockOscillatorNode {
    const osc = new MockOscillatorNode();
    this.oscillators.push(osc);
    return osc;
  }
}

async function createFreshAudioHarness() {
  vi.resetModules();
  const mockCtx = new MockAudioContext();
  vi.stubGlobal('window', {
    AudioContext: function MockAudioContextCtor() {
      return mockCtx;
    },
  });

  const audioModule = await import('../../src/features/orbita-titan/game/audio');
  audioModule.spaceAudio.unlockFromUserGesture();
  return { ...audioModule, mockCtx };
}

describe('Órbita Titán — Hito 4 (GameFeelController y audio)', () => {
  afterEach(() => {
    setScreenShakeEnabled(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setScreenShakeEnabled(true);
  });

  describe('H4.1 & H4.2 — GameFeelController', () => {
    it('H4.1: acota trauma a [0, 1] e ignora valores no finitos o no positivos', () => {
      const feel = new GameFeelController();
      expect(feel.getTrauma()).toBe(0);

      feel.addTrauma(0);
      feel.addTrauma(-0.5);
      feel.addTrauma(Number.NaN);
      feel.addTrauma(Number.POSITIVE_INFINITY);
      expect(feel.getTrauma()).toBe(0);

      feel.addTrauma(0.65);
      expect(feel.getTrauma()).toBeCloseTo(0.65, 6);

      feel.addTrauma(0.8);
      expect(feel.getTrauma()).toBe(1);
    });

    it('H4.1: aplica sacudido cuadrático (trauma^2) y decae a 1.8 / s hasta 0', () => {
      expect(TRAUMA_DECAY_PER_SEC).toBe(1.8);
      expect(MAX_SHAKE_OFFSET_PX).toBe(14);

      const base = createBaseRenderFrameState();

      // Dos controladores en el mismo shakeClock (dt = 0.05 => clock = 1.5)
      // para aislar la relación cuadrática (0.5^2 / 0.25^2 === 4).
      const high = new GameFeelController();
      high.update(base, 0);
      high.addTrauma(0.5 + TRAUMA_DECAY_PER_SEC * 0.05);
      const outHigh = high.update(base, 0.05);

      const low = new GameFeelController();
      low.update(base, 0);
      low.addTrauma(0.25 + TRAUMA_DECAY_PER_SEC * 0.05);
      const outLow = low.update(base, 0.05);

      expect(high.getTrauma()).toBeCloseTo(0.5, 6);
      expect(low.getTrauma()).toBeCloseTo(0.25, 6);

      const clock = 0.05 * 30;
      expect(outHigh.shakeOffsetX).toBeCloseTo(
        MAX_SHAKE_OFFSET_PX * 0.25 * Math.sin(clock * 1.7),
        6
      );
      expect(outHigh.shakeOffsetY).toBeCloseTo(
        MAX_SHAKE_OFFSET_PX * 0.25 * Math.sin(clock * 2.3),
        6
      );
      expect(outHigh.shakeOffsetX / outLow.shakeOffsetX).toBeCloseTo(4, 6);
      expect(outHigh.shakeOffsetY / outLow.shakeOffsetY).toBeCloseTo(4, 6);

      // Decaimiento lineal a 1.8 / s desde trauma = 1 hasta 0 en ~0.556 s
      const decayFeel = new GameFeelController();
      decayFeel.update(base, 0);
      decayFeel.addTrauma(1);
      decayFeel.update(base, 0.1);
      expect(decayFeel.getTrauma()).toBeCloseTo(1 - 1.8 * 0.1, 6);

      for (let i = 0; i < 5; i++) {
        decayFeel.update(base, 0.1);
      }
      expect(decayFeel.getTrauma()).toBe(0);
      const settled = decayFeel.update(base, 0.016);
      expect(settled.shakeOffsetX).toBe(0);
      expect(settled.shakeOffsetY).toBe(0);
    });

    it('H4.1: soporta duraciones hit-stop de 28, 55, 65 y 95 ms, escalado y recuperación a 0', () => {
      expect(HITSTOP_DURATIONS_SEC).toEqual({
        minorCritOrElite: 0.028,
        weakpointBreak: 0.055,
        deflectorCounter: 0.065,
        bossKillOrNova: 0.095,
      });

      const base = createBaseRenderFrameState();
      const durations = [
        HITSTOP_DURATIONS_SEC.minorCritOrElite,
        HITSTOP_DURATIONS_SEC.weakpointBreak,
        HITSTOP_DURATIONS_SEC.deflectorCounter,
        HITSTOP_DURATIONS_SEC.bossKillOrNova,
      ];

      for (const duration of durations) {
        const feel = new GameFeelController();
        feel.update(base, 0);
        feel.triggerHitStop(duration);
        expect(feel.isHitStopped()).toBe(true);

        const mid = feel.update(base, duration - 0.002);
        expect(mid.hitStopActive).toBe(true);
        expect(feel.isHitStopped()).toBe(true);

        const done = feel.update(base, 0.003);
        expect(done.hitStopActive).toBe(false);
        expect(feel.isHitStopped()).toBe(false);
      }

      // allowEscalate=false no sobrescribe un hit-stop activo; true sí escala
      const escalateFeel = new GameFeelController();
      escalateFeel.update(base, 0);
      escalateFeel.triggerHitStop(HITSTOP_DURATIONS_SEC.minorCritOrElite, false);
      escalateFeel.triggerHitStop(HITSTOP_DURATIONS_SEC.bossKillOrNova, false);
      expect(escalateFeel.update(base, 0.03).hitStopActive).toBe(false);

      escalateFeel.triggerHitStop(HITSTOP_DURATIONS_SEC.minorCritOrElite, false);
      escalateFeel.triggerHitStop(HITSTOP_DURATIONS_SEC.bossKillOrNova, true);
      expect(escalateFeel.update(base, 0.06).hitStopActive).toBe(true);
      expect(escalateFeel.update(base, 0.04).hitStopActive).toBe(false);
    });

    it('H4.1: eventos de combate disparan hit-stop de 28, 55, 65 y 95 ms y recuperan a 0', () => {
      const base = createBaseRenderFrameState();

      // 28 ms: nuevo texto crítico
      const critFeel = new GameFeelController();
      critFeel.update(base, 0);
      const critOut = critFeel.update(
        createBaseRenderFrameState({ floatingTexts: [makeFloatingText('¡120!')] }),
        0.01
      );
      expect(critOut.hitStopActive).toBe(true);
      expect(critFeel.update(base, 0.025).hitStopActive).toBe(true);
      expect(critFeel.update(base, 0.005).hitStopActive).toBe(false);

      // 55 ms: rotura de punto débil de jefe (el jefe sigue presente tras la rotura)
      const wpFeel = new GameFeelController();
      const bossBeforeWp = createBaseRenderFrameState({ targets: [makeBossTarget(false)] });
      const bossAfterWp = createBaseRenderFrameState({ targets: [makeBossTarget(true)] });
      wpFeel.update(bossBeforeWp, 0);
      const wpOut = wpFeel.update(bossAfterWp, 0.01);
      expect(wpOut.hitStopActive).toBe(true);
      expect(wpFeel.update(bossAfterWp, 0.05).hitStopActive).toBe(true);
      expect(wpFeel.update(bossAfterWp, 0.006).hitStopActive).toBe(false);

      // 65 ms: contraataque con Pulso Deflector
      const defFeel = new GameFeelController();
      defFeel.update(base, 0);
      const defOut = defFeel.update(
        createBaseRenderFrameState({
          deflectorCooldown: 8,
          floatingTexts: [makeFloatingText('CONTRAATAQUE ×3!')],
        }),
        0.01
      );
      expect(defOut.hitStopActive).toBe(true);
      expect(defOut.deflectorImplosion).toBe(true);
      expect(defFeel.update(base, 0.06).hitStopActive).toBe(true);
      expect(defFeel.update(base, 0.006).hitStopActive).toBe(false);

      // 95 ms: activación de Nova Orbital
      const novaFeel = new GameFeelController();
      novaFeel.update(base, 0);
      const novaOut = novaFeel.update(
        createBaseRenderFrameState({ novaActiveRemaining: 2.0 }),
        0.01
      );
      expect(novaOut.hitStopActive).toBe(true);
      expect(novaFeel.update(base, 0.09).hitStopActive).toBe(true);
      expect(novaFeel.update(base, 0.006).hitStopActive).toBe(false);
    });

    it('H4.2: el resorte de retroceso (k = 180, d = 18) aplica impulso opuesto y amortigua hasta 0', () => {
      expect(RECOIL_SPRING_K).toBe(180);
      expect(RECOIL_SPRING_D).toBe(18);

      const feel = new GameFeelController();
      const base = createBaseRenderFrameState({ shipAngle: 0 });
      feel.update(base, 0);

      // Disparo manual con shipAngle = 0 rad genera impulso -145 en Vx
      const shotFrame = createBaseRenderFrameState({
        shipAngle: 0,
        projectiles: [makeProjectile({ id: 101, sourceKind: 'manual' })],
      });
      const triggerFrame = feel.update(shotFrame, 0.016);
      expect(triggerFrame.recoilOffsetX).toBe(0);
      expect(triggerFrame.recoilOffsetY).toBe(0);

      // Paso de integración exacto del resorte (k=180, d=18) en dt = 0.016
      const dt = 0.016;
      const expectedVx = -145 + (-RECOIL_SPRING_K * 0 - RECOIL_SPRING_D * -145) * dt;
      const expectedX = expectedVx * dt;

      const step1 = feel.update(shotFrame, dt);
      expect(step1.recoilOffsetX).toBeCloseTo(expectedX, 6);
      expect(step1.recoilOffsetX).toBeLessThan(0);
      expect(step1.recoilOffsetY).toBe(0);

      let maxAbsRecoil = Math.abs(step1.recoilOffsetX);
      let settled = step1;
      for (let i = 0; i < 90; i++) {
        settled = feel.update(shotFrame, 0.02);
        maxAbsRecoil = Math.max(maxAbsRecoil, Math.hypot(settled.recoilOffsetX, settled.recoilOffsetY));
      }

      expect(maxAbsRecoil).toBeGreaterThan(1);
      expect(maxAbsRecoil).toBeLessThanOrEqual(12);
      expect(settled.recoilOffsetX).toBe(0);
      expect(settled.recoilOffsetY).toBe(0);
    });

    it('H12.6: isScreenShakeEnabled / setScreenShakeEnabled persiste y fuerza shakeOffsetX === 0 && shakeOffsetY === 0 al desactivar', () => {
      const store = new Map<string, string>();
      vi.stubGlobal('window', {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
          setItem: (key: string, value: string) => {
            store.set(key, value);
          },
        },
      });

      expect(SCREEN_SHAKE_STORAGE_KEY).toBe('orbita-titan-screen-shake-v1');
      expect(isScreenShakeEnabled()).toBe(true);

      const base = createBaseRenderFrameState();
      const feel = new GameFeelController();
      feel.update(base, 0);

      setScreenShakeEnabled(false);
      expect(isScreenShakeEnabled()).toBe(false);
      expect(store.get(SCREEN_SHAKE_STORAGE_KEY)).toBe('false');

      feel.addTrauma(0.8);
      const disabledOut = feel.update(base, 0.05);
      expect(feel.getTrauma()).toBeGreaterThan(0);
      expect(disabledOut.shakeOffsetX).toBe(0);
      expect(disabledOut.shakeOffsetY).toBe(0);

      setScreenShakeEnabled(true);
      expect(isScreenShakeEnabled()).toBe(true);
      expect(store.get(SCREEN_SHAKE_STORAGE_KEY)).toBe('true');

      const enabledOut = feel.update(base, 0.05);
      expect(Math.abs(enabledOut.shakeOffsetX)).toBeGreaterThan(0);
      expect(Math.abs(enabledOut.shakeOffsetY)).toBeGreaterThan(0);
    });
  });

  describe('H4.3 — audio.ts', () => {
    it('H4.3: playShoot mantiene la polifonía acotada a MAX_SHOOT_POLYPHONY (<= 4) y libera voces al finalizar', async () => {
      const { spaceAudio, MAX_SHOOT_POLYPHONY, mockCtx } = await createFreshAudioHarness();
      expect(MAX_SHOOT_POLYPHONY).toBe(4);

      const initialOscCount = mockCtx.oscillators.length;

      // Ráfaga en el mismo instante: solo dispara 1 voz por intervalo mínimo
      for (let i = 0; i < 10; i++) {
        spaceAudio.playShoot(false);
        expect(spaceAudio.getActiveShootVoiceCount()).toBeLessThanOrEqual(MAX_SHOOT_POLYPHONY);
      }
      expect(mockCtx.oscillators.length - initialOscCount).toBe(1);
      expect(spaceAudio.getActiveShootVoiceCount()).toBe(1);

      // Disparos escalonados en el tiempo nunca superan MAX_SHOOT_POLYPHONY
      for (let step = 0; step < 20; step++) {
        mockCtx.currentTime += 0.02;
        spaceAudio.playShoot(false);
        expect(spaceAudio.getActiveShootVoiceCount()).toBeLessThanOrEqual(MAX_SHOOT_POLYPHONY);
      }

      // Al dispararse onended de los osciladores de disparo, las voces activas caen a 0
      for (const osc of mockCtx.oscillators.slice(initialOscCount)) {
        osc.onended?.();
      }
      expect(spaceAudio.getActiveShootVoiceCount()).toBe(0);
    });

    it('H4.3: getPentatonicFrequency y playOrbCollect progresan en escala pentatónica y acotan extremos', async () => {
      const { spaceAudio, PENTATONIC_FREQS, getPentatonicFrequency, mockCtx } =
        await createFreshAudioHarness();

      expect(PENTATONIC_FREQS).toHaveLength(10);
      for (let i = 1; i < PENTATONIC_FREQS.length; i++) {
        expect(PENTATONIC_FREQS[i]).toBeGreaterThan(PENTATONIC_FREQS[i - 1]);
      }

      expect(getPentatonicFrequency(-5)).toBe(PENTATONIC_FREQS[0]);
      expect(getPentatonicFrequency(Number.NaN)).toBe(PENTATONIC_FREQS[0]);
      expect(getPentatonicFrequency(Number.POSITIVE_INFINITY)).toBe(PENTATONIC_FREQS[0]);
      expect(getPentatonicFrequency(3.9)).toBe(PENTATONIC_FREQS[3]);
      expect(getPentatonicFrequency(99)).toBe(PENTATONIC_FREQS[PENTATONIC_FREQS.length - 1]);

      const steps = [0, 1, 2, 5, 9] as const;
      for (const step of steps) {
        mockCtx.currentTime += 0.05;
        const prevCount = mockCtx.oscillators.length;
        spaceAudio.playOrbCollect(step, false);
        expect(mockCtx.oscillators.length).toBe(prevCount + 1);

        const osc = mockCtx.oscillators[mockCtx.oscillators.length - 1];
        const expectedFreq = PENTATONIC_FREQS[step];
        expect(osc.frequency.calls[0]).toEqual({
          method: 'setValueAtTime',
          value: expectedFreq,
          time: mockCtx.currentTime,
        });
        expect(osc.frequency.calls[1]?.method).toBe('exponentialRampToValueAtTime');
        expect(osc.frequency.calls[1]?.value).toBeCloseTo(expectedFreq * 1.12, 4);
      }
    });

    it('H4.3: ducking aplica -4 dB (~0.631) en Nova y alertas de jefe y restaura 1.0 al terminar', async () => {
      const { spaceAudio, DUCKING_DB, DUCKING_GAIN, mockCtx } = await createFreshAudioHarness();

      expect(DUCKING_DB).toBe(-4);
      expect(DUCKING_GAIN).toBeCloseTo(Math.pow(10, -4 / 20), 8);
      expect(DUCKING_GAIN).toBeCloseTo(0.631, 3);

      expect(spaceAudio.isDuckingActive()).toBe(false);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBe(1);

      const ambientDuckNode = mockCtx.gainNodes[2];
      expect(ambientDuckNode).toBeDefined();

      // Estado Nova activa ducking -4 dB
      spaceAudio.setDuckingState('nova', true);
      expect(spaceAudio.isDuckingActive()).toBe(true);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBeCloseTo(0.631, 3);

      const duckCall = ambientDuckNode.gain.calls.at(-1);
      expect(duckCall?.method).toBe('setTargetAtTime');
      expect(duckCall?.value).toBeCloseTo(0.631, 3);

      // Combinación de fuentes: quitar 'nova' mientras 'bossAlert' sigue activo mantiene ducking
      spaceAudio.setDuckingState('bossAlert', true);
      spaceAudio.setDuckingState('nova', false);
      expect(spaceAudio.isDuckingActive()).toBe(true);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBeCloseTo(0.631, 3);

      spaceAudio.setDuckingState('bossAlert', false);
      expect(spaceAudio.isDuckingActive()).toBe(false);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBe(1);

      const restoreCall = ambientDuckNode.gain.calls.at(-1);
      expect(restoreCall?.method).toBe('setTargetAtTime');
      expect(restoreCall?.value).toBe(1);

      // playBossAlert() activa ducking temporal de 2.4 s
      spaceAudio.playBossAlert();
      expect(spaceAudio.isDuckingActive()).toBe(true);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBeCloseTo(0.631, 3);

      mockCtx.currentTime += 2.3;
      expect(spaceAudio.isDuckingActive()).toBe(true);

      mockCtx.currentTime += 0.2;
      expect(spaceAudio.isDuckingActive()).toBe(false);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBe(1);

      // playBossPhase2() activa ducking temporal de 1.8 s
      spaceAudio.playBossPhase2();
      expect(spaceAudio.isDuckingActive()).toBe(true);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBeCloseTo(0.631, 3);

      mockCtx.currentTime += 1.9;
      expect(spaceAudio.isDuckingActive()).toBe(false);
      expect(spaceAudio.getAmbientDuckMultiplier()).toBe(1);
    });
  });
});
