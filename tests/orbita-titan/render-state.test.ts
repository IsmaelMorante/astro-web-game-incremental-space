import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import {
  DEFLECTOR_PULSE_COOLDOWN_SEC,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MANUAL_PULSE_COOLDOWN_SEC,
  MAX_SIM_DT_SEC,
  MAX_SIMULTANEOUS_TARGETS,
  PALETTE,
  PLANETS,
  SHIP_X,
  SHIP_Y,
  type CombatTarget,
  type PlanetId,
  type RenderFrameState,
  createInitialSaveData,
} from '../../src/features/orbita-titan/game/types';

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

function createDeterministicRandom(initialSeed = 0x1a2b3c4d): () => number {
  let state = initialSeed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function assertRenderFrameHasNoNaN(frame: RenderFrameState): void {
  expect(Number.isFinite(frame.visualTime)).toBe(true);
  expect(Number.isFinite(frame.hitstopTimer)).toBe(true);
  expect(Number.isFinite(frame.shakeIntensity)).toBe(true);
  expect(Number.isFinite(frame.shipAngle)).toBe(true);
  expect(Number.isFinite(frame.escudoActual)).toBe(true);
  expect(Number.isFinite(frame.cascoActual)).toBe(true);
  expect(Number.isFinite(frame.droneOrbitAngle)).toBe(true);
  expect(Number.isFinite(frame.deflectorCooldown)).toBe(true);

  for (const s of frame.stars) {
    expect(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.alpha)).toBe(true);
  }
  for (const m of frame.ambientMotes) {
    expect(Number.isFinite(m.x) && Number.isFinite(m.y) && Number.isFinite(m.alpha)).toBe(true);
  }
  for (const node of frame.warpGrid) {
    expect(Number.isFinite(node.x) && Number.isFinite(node.y)).toBe(true);
  }
  for (const t of frame.targets) {
    expect(Number.isFinite(t.x) && Number.isFinite(t.y) && Number.isFinite(t.hp)).toBe(true);
  }
  for (const p of frame.projectiles) {
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.damage)).toBe(true);
  }
  for (const orb of frame.orbs) {
    expect(Number.isFinite(orb.x) && Number.isFinite(orb.y) && Number.isFinite(orb.age)).toBe(true);
  }
  for (const pt of frame.particles) {
    expect(Number.isFinite(pt.x) && Number.isFinite(pt.y) && Number.isFinite(pt.life)).toBe(true);
  }
  for (const sw of frame.shockwaves) {
    expect(Number.isFinite(sw.x) && Number.isFinite(sw.y) && Number.isFinite(sw.radius)).toBe(true);
  }
  for (const ft of frame.floatingTexts) {
    expect(Number.isFinite(ft.x) && Number.isFinite(ft.y) && Number.isFinite(ft.life)).toBe(true);
  }
}

function findEmptyArenaPoint(targets: readonly CombatTarget[]): { x: number; y: number } {
  const candidates: ReadonlyArray<{ x: number; y: number }> = [
    { x: 20, y: 20 },
    { x: LOGICAL_WIDTH - 20, y: 20 },
    { x: 20, y: LOGICAL_HEIGHT - 20 },
    { x: LOGICAL_WIDTH - 20, y: LOGICAL_HEIGHT - 20 },
  ];
  for (const pt of candidates) {
    const hitsAny = targets.some((t) => Math.hypot(pt.x - t.x, pt.y - t.y) <= t.radius + 20);
    if (!hitsAny) return pt;
  }
  return { x: 2, y: 2 };
}

describe('Órbita Titán — RenderFrameState y paridad de combate (R2, R4, R5, R6)', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    vi.spyOn(Math, 'random').mockImplementation(createDeterministicRandom());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('R4: getRenderFrameState() expone 115 estrellas, 36 motas, rejilla 19x13, nave, paletas y colecciones sin mutación corrupta', () => {
    const initial = createInitialSaveData();
    initial.planetasDesbloqueados = 4;
    const engine = new SpaceGameEngine(initial);

    const frame = engine.getRenderFrameState();

    expect(LOGICAL_WIDTH).toBe(900);
    expect(LOGICAL_HEIGHT).toBe(600);
    expect(SHIP_X).toBe(450);
    expect(SHIP_Y).toBe(300);

    expect(frame.stars).toHaveLength(115);
    expect(frame.ambientMotes).toHaveLength(36);
    expect(frame.warpGrid).toHaveLength(19 * 13);

    expect(frame.planetaActual).toBe(1);
    expect(PLANETS[frame.planetaActual].theme).toMatchObject({
      bgCenter: expect.any(String),
      bgEdge: expect.any(String),
      asteroidBase: expect.any(String),
      enemyAccent: expect.any(String),
      particleColor: expect.any(String),
    });

    const planetIds: readonly PlanetId[] = [2, 3, 4];
    for (const pid of planetIds) {
      expect(engine.selectPlanet(pid)).toBe(true);
      const nextFrame = engine.getRenderFrameState();
      expect(nextFrame.planetaActual).toBe(pid);
      expect(PLANETS[pid].theme.bgCenter).not.toBe(PLANETS[1].theme.bgCenter);
    }

    expect(frame.targets.length).toBeGreaterThan(0);
    expect(frame.targets.length).toBeLessThanOrEqual(MAX_SIMULTANEOUS_TARGETS);
    expect(frame.activeTarget).not.toBeNull();
    expect(frame.escudoActual).toBe(frame.stats.escudoMax);
    expect(frame.cascoActual).toBe(frame.stats.cascoMax);

    // Mutar estadísticas del snapshot de render no debe corromper al motor
    frame.stats.danoCanon = 99999;
    expect(engine.getRenderFrameState().stats.danoCanon).toBe(10);

    assertRenderFrameHasNoNaN(engine.getRenderFrameState());
  });

  it('R2, R4: step(dt) avanza simulación, combate automático y efectos VFX sin NaN ni excepciones', () => {
    const initial = createInitialSaveData();
    initial.mejoras.danoCanon = 8;
    initial.mejoras.cadencia = 4;
    initial.mejoras.dronApoyo = 2;
    const engine = new SpaceGameEngine(initial);

    const before = engine.getRenderFrameState();
    const initialTarget = before.targets[0];
    expect(initialTarget).toBeDefined();
    const initialAngle = initialTarget.orbitAngle;

    let observedProjectile = false;
    let observedVfx = false;

    for (let i = 0; i < 40; i++) {
      engine.step(0.05);
      const current = engine.getRenderFrameState();
      assertRenderFrameHasNoNaN(current);

      if (current.projectiles.some((p) => p.fromPlayer)) {
        observedProjectile = true;
      }
      if (current.particles.length > 0 || current.shockwaves.length > 0) {
        observedVfx = true;
      }
    }

    const after = engine.getRenderFrameState();
    expect(after.visualTime).toBeCloseTo(2.0, 5);
    expect(engine.getSnapshot().tiempoJugadoSegundos).toBeCloseTo(2.0, 5);
    expect(observedProjectile).toBe(true);
    expect(observedVfx).toBe(true);

    const sameTargetAfter = after.targets.find((t) => t.id === initialTarget.id);
    if (sameTargetAfter) {
      expect(sameTargetAfter.orbitAngle).not.toBe(initialAngle);
    } else {
      expect(engine.getSnapshot().estadisticas.objetivosDestruidos).toBeGreaterThan(0);
    }

    // stepTitleBackdrop solo avanza visuales de fondo, sin sumar tiempo jugado ni disparar
    const beforeTitleTime = engine.getSnapshot().tiempoJugadoSegundos;
    const beforeTitleVisual = after.visualTime;
    engine.stepTitleBackdrop(0.05);
    expect(engine.getSnapshot().tiempoJugadoSegundos).toBe(beforeTitleTime);
    expect(engine.getRenderFrameState().visualTime).toBeGreaterThan(beforeTitleVisual);
  });

  it('R5: fijación por puntero dispara pulso crítico manual con cooldown de 0.25s', () => {
    const initial = createInitialSaveData();
    initial.mejoras.danoCanon = 2;
    const engine = new SpaceGameEngine(initial);

    const frame0 = engine.getRenderFrameState();
    expect(frame0.targets.length).toBeGreaterThanOrEqual(2);
    const targetA = frame0.targets[0];
    const targetB = frame0.targets[1];

    // Primer clic: fija objetivo A y dispara proyectil manual crítico
    engine.handlePointerDown(targetA.x, targetA.y);

    const frame1 = engine.getRenderFrameState();
    expect(frame1.lockedTargetId).toBe(targetA.id);
    expect(frame1.activeTarget?.id).toBe(targetA.id);

    const manualProjectiles1 = frame1.projectiles.filter(
      (p) => p.fromPlayer && p.sourceKind === 'manual'
    );
    expect(manualProjectiles1).toHaveLength(1);
    expect(manualProjectiles1[0].isCrit).toBe(true);
    expect(manualProjectiles1[0].targetId).toBe(targetA.id);
    expect(manualProjectiles1[0].damage).toBe(Math.round(frame1.stats.danoCanon * 1.45));
    expect(engine.getSnapshot().manualPulseCooldown).toBeCloseTo(MANUAL_PULSE_COOLDOWN_SEC, 6);
    expect(engine.getSnapshot().estadisticas.pulsosManuales).toBe(1);

    // Segundo clic durante cooldown (< 0.25s): re-fija a B pero NO dispara otro pulso
    engine.step(0.1);
    const targetBAfterStep = engine.getRenderFrameState().targets.find((t) => t.id === targetB.id);
    expect(targetBAfterStep).toBeDefined();
    engine.handlePointerDown(targetBAfterStep!.x, targetBAfterStep!.y);

    expect(engine.getRenderFrameState().lockedTargetId).toBe(targetB.id);
    expect(engine.getSnapshot().estadisticas.pulsosManuales).toBe(1);

    // Superado el cooldown de 0.25s, vuelve a disparar pulso manual
    engine.step(MAX_SIM_DT_SEC);
    engine.step(MAX_SIM_DT_SEC);
    expect(engine.getSnapshot().manualPulseCooldown).toBe(0);

    const targetBAfterCd = engine.getRenderFrameState().targets.find((t) => t.id === targetB.id);
    expect(targetBAfterCd).toBeDefined();
    engine.handlePointerDown(targetBAfterCd!.x, targetBAfterCd!.y);

    expect(engine.getSnapshot().estadisticas.pulsosManuales).toBe(2);
  });

  it('R5: setPointerPosition magnetiza orbes cercanos al puntero y acelera su recogida', () => {
    const initial = createInitialSaveData();
    initial.mejoras.danoCanon = 20; // > 60 dmg para destruir asteroide rápidamente y soltar orbes
    const engine = new SpaceGameEngine(initial);

    const target = engine.getRenderFrameState().targets[0];
    expect(target).toBeDefined();
    engine.handlePointerDown(target.x, target.y);

    // Simular hasta que se genere algún orbe tras destruir el objetivo
    for (let i = 0; i < 30; i++) {
      engine.step(0.05);
      if (engine.getRenderFrameState().orbs.length > 0) break;
    }

    const orbsBefore = engine.getRenderFrameState().orbs;
    expect(orbsBefore.length).toBeGreaterThan(0);

    const targetOrb = orbsBefore.find((o) => !o.magnetized) ?? orbsBefore[0];
    expect(targetOrb.magnetized).toBe(false);

    // Colocar el puntero sobre el orbe y avanzar un paso activa imán por puntero
    engine.setPointerPosition(targetOrb.x, targetOrb.y);
    const frameWithPointer = engine.getRenderFrameState();
    expect(frameWithPointer.pointerLogicalX).toBe(targetOrb.x);
    expect(frameWithPointer.pointerLogicalY).toBe(targetOrb.y);

    engine.step(0.05);
    const trackedOrb = engine.getRenderFrameState().orbs.find((o) => o.id === targetOrb.id);
    expect(trackedOrb?.magnetized).toBe(true);

    // Continuar pasos hasta que los orbes magnetizados alcancen la nave
    for (let i = 0; i < 40; i++) {
      engine.step(0.05);
    }

    const snapAfter = engine.getSnapshot();
    expect(snapAfter.bodega.unidades + snapAfter.estadisticas.creditosTotalesGanados).toBeGreaterThan(
      0
    );

    engine.setPointerPosition(null, null);
    expect(engine.getRenderFrameState().pointerLogicalX).toBeNull();
    expect(engine.getRenderFrameState().pointerLogicalY).toBeNull();
  });

  it('R5, R6: cambio de postura, deflector y alternancia de modo de apuntado se reflejan en getRenderFrameState()', () => {
    const engine = new SpaceGameEngine(createInitialSaveData());

    // 1. Cambio de postura (equilibrada -> asalto -> escudo)
    const baseFrame = engine.getRenderFrameState();
    expect(baseFrame.postura).toBe('equilibrada');

    engine.setStance('asalto');
    const assaultFrame = engine.getRenderFrameState();
    expect(assaultFrame.postura).toBe('asalto');
    expect(assaultFrame.stats.danoCanon).toBeGreaterThan(baseFrame.stats.danoCanon);
    expect(assaultFrame.shockwaves.some((sw) => sw.color === PALETTE.enemy)).toBe(true);

    engine.setStance('escudo');
    const shieldFrame = engine.getRenderFrameState();
    expect(shieldFrame.postura).toBe('escudo');
    expect(shieldFrame.stats.regenCombatePorSeg).toBeGreaterThan(
      baseFrame.stats.regenCombatePorSeg
    );
    expect(shieldFrame.stats.regenFueraCombatePorSeg).toBeGreaterThan(
      baseFrame.stats.regenFueraCombatePorSeg
    );
    expect(shieldFrame.stats.radioIman).toBe(baseFrame.stats.radioIman + 90);
    expect(shieldFrame.stats.reduccionDano).toBeCloseTo(baseFrame.stats.reduccionDano + 0.1, 6);

    // 2. Activación del pulso deflector y respeto de cooldown
    expect(shieldFrame.deflectorCooldown).toBe(0);
    expect(engine.triggerDeflectorPulse()).toBe(true);

    const postDeflectorFrame = engine.getRenderFrameState();
    expect(postDeflectorFrame.deflectorCooldown).toBe(DEFLECTOR_PULSE_COOLDOWN_SEC);
    expect(postDeflectorFrame.deflectorMaxCooldown).toBe(DEFLECTOR_PULSE_COOLDOWN_SEC);
    expect(postDeflectorFrame.floatingTexts.some((ft) => ft.text.includes('Pulso deflector'))).toBe(
      true
    );
    expect(engine.triggerDeflectorPulse()).toBe(false);

    // 3. Alternancia de modo de apuntado (automático <-> fijado)
    expect(postDeflectorFrame.lockedTargetId).toBeNull();
    expect(engine.cycleTarget()).toBe(true);
    const firstLockId = engine.getRenderFrameState().lockedTargetId;
    expect(firstLockId).not.toBeNull();

    expect(engine.cycleTarget()).toBe(true);
    const secondLockId = engine.getRenderFrameState().lockedTargetId;
    expect(secondLockId).not.toBeNull();
    expect(secondLockId).not.toBe(firstLockId);

    const emptyPoint = findEmptyArenaPoint(engine.getRenderFrameState().targets);
    engine.handlePointerDown(emptyPoint.x, emptyPoint.y);
    expect(engine.getRenderFrameState().lockedTargetId).toBeNull();
  });
});
