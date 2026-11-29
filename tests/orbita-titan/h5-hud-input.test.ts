import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import { PLANETS, createInitialSaveData } from '../../src/features/orbita-titan/game/types';
import {
  HUD_TICK_INTERVAL_MS,
  HUD_TICK_INTERVAL_SEC,
  HudEventBridge,
  type BossUpdatedPayload,
  type CooldownsTickPayload,
  type DrawerState,
  type ResourcesChangedPayload,
} from '../../src/features/orbita-titan/phaser/hudEvents';
import {
  routeKeyInput,
  type InputAction,
  type InputContext,
} from '../../src/features/orbita-titan/phaser/InputRouter';
import { computeGameLayout } from '../../src/features/orbita-titan/phaser/layout';

class MemoryStorage {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

function createTestEngine(bossReady = false): SpaceGameEngine {
  const save = createInitialSaveData();
  save.silencio = true;
  if (bossReady) {
    save.objetivosPorPlaneta[1] = PLANETS[1].umbralJefe;
  }
  return new SpaceGameEngine(save);
}

describe('Órbita Titán — H5.2 HudEventBridge (10 Hz) y H5.3 InputRouter', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: new MemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('H5.2: define intervalo de 100 ms (10 Hz) y throttlea stepAndEmit hasta alcanzar 100 ms', () => {
    expect(HUD_TICK_INTERVAL_MS).toBe(100);
    expect(HUD_TICK_INTERVAL_SEC).toBeCloseTo(0.1, 6);

    const engine = createTestEngine(true);
    const bridge = new HudEventBridge();
    const cooldowns: CooldownsTickPayload[] = [];
    const resources: ResourcesChangedPayload[] = [];
    const bosses: BossUpdatedPayload[] = [];

    bridge.on('cooldowns:tick', (payload) => cooldowns.push(payload));
    bridge.on('resources:changed', (payload) => resources.push(payload));
    bridge.on('boss:updated', (payload) => bosses.push(payload));

    expect(bridge.emitImmediate(engine)).toBe(true);
    expect(cooldowns).toHaveLength(1);
    expect(resources).toHaveLength(1);
    expect(bosses).toHaveLength(1);
    expect(bosses[0]?.boss).toBeNull();

    expect(engine.triggerDeflectorPulse()).toBe(true);
    engine.toggleMute();
    expect(engine.challengeBoss()).toBe(true);

    expect(bridge.stepAndEmit(engine, -0.5)).toBe(false);
    expect(bridge.stepAndEmit(engine, 0.05)).toBe(false);
    expect(bridge.stepAndEmit(engine, 0.049)).toBe(false);
    expect(cooldowns).toHaveLength(1);
    expect(resources).toHaveLength(1);
    expect(bosses).toHaveLength(1);

    expect(bridge.stepAndEmit(engine, 0.002)).toBe(true);
    expect(cooldowns).toHaveLength(2);
    expect(resources).toHaveLength(2);
    expect(bosses).toHaveLength(2);
    expect(cooldowns[1]?.deflectorCooldown).toBeGreaterThan(0);
    expect(resources[1]?.silencio).toBe(false);
    expect(bosses[1]?.boss).not.toBeNull();

    expect(bridge.stepAndEmit(engine, 0.1)).toBe(false);
    expect(cooldowns).toHaveLength(2);
    expect(resources).toHaveLength(2);
    expect(bosses).toHaveLength(2);
  });

  it('H5.2: emite cada canal solo cuando cambia su firma (cooldowns:tick, resources:changed, boss:updated)', () => {
    const engine = createTestEngine(true);
    const bridge = new HudEventBridge();
    const cooldowns: CooldownsTickPayload[] = [];
    const resources: ResourcesChangedPayload[] = [];
    const bosses: BossUpdatedPayload[] = [];

    bridge.on('cooldowns:tick', (payload) => cooldowns.push(payload));
    bridge.on('resources:changed', (payload) => resources.push(payload));
    bridge.on('boss:updated', (payload) => bosses.push(payload));

    bridge.emitImmediate(engine);

    expect(engine.triggerDeflectorPulse()).toBe(true);
    expect(bridge.stepAndEmit(engine, 0.1)).toBe(true);
    expect(cooldowns).toHaveLength(2);
    expect(cooldowns[1]?.deflectorCooldown).toBeGreaterThan(0);
    expect(resources).toHaveLength(1);
    expect(bosses).toHaveLength(1);

    engine.toggleMute();
    expect(bridge.stepAndEmit(engine, 0.1)).toBe(true);
    expect(cooldowns).toHaveLength(2);
    expect(resources).toHaveLength(2);
    expect(resources[1]?.silencio).toBe(false);
    expect(bosses).toHaveLength(1);

    expect(engine.challengeBoss()).toBe(true);
    expect(bridge.stepAndEmit(engine, 0.1)).toBe(true);
    expect(resources).toHaveLength(2);
    expect(bosses).toHaveLength(2);
    expect(bosses[1]?.boss?.phase).toBe(1);
    expect(bosses[1]?.boss?.maxHp).toBeGreaterThan(0);
  });

  it('H5.2: gestiona el toggle del drawer, espejo de eventos, desuscripción y computeEffectiveLayout', () => {
    const bridge = new HudEventBridge();
    const drawerChanges: DrawerState[] = [];
    const mirrored: Array<{ event: string | symbol; args: unknown[] }> = [];

    bridge.attachMirrorEmitter({
      emit(event, ...args) {
        mirrored.push({ event, args });
      },
    });

    const unsub = bridge.on('drawer:changed', (state) => drawerChanges.push(state));

    expect(bridge.getDrawerState()).toEqual({
      drawerOpen: true,
      portraitDrawerExpanded: false,
    });

    expect(bridge.toggleDrawerOpen()).toBe(false);
    bridge.setDrawerOpen(false);
    expect(drawerChanges).toEqual([{ drawerOpen: false, portraitDrawerExpanded: false }]);

    expect(bridge.togglePortraitDrawerExpanded()).toBe(true);
    bridge.setPortraitDrawerExpanded(true);
    expect(drawerChanges).toEqual([
      { drawerOpen: false, portraitDrawerExpanded: false },
      { drawerOpen: false, portraitDrawerExpanded: true },
    ]);

    const landscapeFull = bridge.computeEffectiveLayout(computeGameLayout(1280, 720, false));
    expect(landscapeFull.panelRect).toBeNull();
    expect(landscapeFull.arenaRect.width).toBe(1280);

    const portraitExpanded = bridge.computeEffectiveLayout(computeGameLayout(390, 844, false));
    expect(portraitExpanded.portraitDrawerExpanded).toBe(true);
    expect(portraitExpanded.panelRect?.height).toBe(549);

    unsub();
    expect(bridge.toggleDrawerOpen()).toBe(true);
    expect(drawerChanges).toHaveLength(2);
    expect(mirrored.filter((entry) => entry.event === 'drawer:changed')).toHaveLength(3);
  });

  it('H5.3: InputRouter emite TRIGGER_DEFLECTOR (Space), ACTIVATE_NOVA (KeyR) y CYCLE_FLEET_FORMATION (KeyF)', () => {
    const playingCtx: InputContext = { screen: 'PLAYING', activeModal: null };

    expect(routeKeyInput({ code: 'Space' }, playingCtx)).toEqual({ type: 'TRIGGER_DEFLECTOR' });
    expect(routeKeyInput({ code: 'KeyR' }, playingCtx)).toEqual({ type: 'ACTIVATE_NOVA' });
    expect(routeKeyInput({ code: 'KeyF' }, playingCtx)).toEqual({
      type: 'CYCLE_FLEET_FORMATION',
    });

    expect(routeKeyInput({ code: 'KeyR', altKey: true }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyF', altKey: true }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyR', repeat: true }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyF', ctrlKey: true }, playingCtx)).toBeNull();

    const blockedContexts: readonly InputContext[] = [
      { screen: 'TITLE', activeModal: null },
      { screen: 'PAUSED', activeModal: null },
      { screen: 'VICTORY', activeModal: null },
      { screen: 'TALENT_DRAFT', activeModal: null },
      { screen: 'PLAYING', activeModal: 'RESET_CONFIRM' },
      { screen: 'PLAYING', activeModal: 'PRESTIGE_CONFIRM' },
    ];

    for (const ctx of blockedContexts) {
      expect(routeKeyInput({ code: 'KeyR' }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'KeyF' }, ctx)).toBeNull();
    }
  });

  it('H5.3: InputRouter no emite ningún evento de stance en teclas de combate ni modificadores', () => {
    const playingCtx: InputContext = { screen: 'PLAYING', activeModal: null };
    const candidateKeys = [
      'KeyZ',
      'KeyX',
      'KeyC',
      'KeyV',
      'KeyB',
      'KeyS',
      'KeyA',
      'KeyD',
      'Digit1',
      'Digit2',
      'Digit3',
      'Digit4',
      'Space',
      'KeyR',
      'KeyF',
      'KeyQ',
      'KeyW',
      'KeyE',
      'Tab',
      'KeyM',
      'Escape',
    ] as const;

    const emittedTypes: InputAction['type'][] = [];
    for (const code of candidateKeys) {
      const action = routeKeyInput({ code }, playingCtx);
      if (action) emittedTypes.push(action.type);
      const altAction = routeKeyInput({ code, altKey: true }, playingCtx);
      if (altAction) emittedTypes.push(altAction.type);
    }

    expect(emittedTypes.some((type) => /stance|posture/i.test(type))).toBe(false);
    expect(routeKeyInput({ code: 'KeyZ' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyX' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyC' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit1' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit2' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit3' }, playingCtx)).toBeNull();
  });
});
