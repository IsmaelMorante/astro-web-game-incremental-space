import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import {
  getPrestigeCoreReward,
  getXpForNextRank,
} from '../../src/features/orbita-titan/game/formulas';
import {
  exportSaveJson,
  parseAndValidateSaveJson,
} from '../../src/features/orbita-titan/game/storage';
import {
  PLANETS,
  TALENT_DEFINITIONS,
  createInitialSaveData,
} from '../../src/features/orbita-titan/game/types';
import { routeKeyInput } from '../../src/features/orbita-titan/phaser/InputRouter';
import { SceneBridge } from '../../src/features/orbita-titan/phaser/sceneBridge';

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

function createDeterministicRandom(initialSeed = 0x51a7b2c3): () => number {
  let state = initialSeed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Órbita Titán — Paridad funcional 1:1 del port Phaser (R8, R9, R11)', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
    vi.spyOn(Math, 'random').mockImplementation(createDeterministicRandom());
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('R8: Salto Hiperespacial bloqueado sin Anomalía, incrementa prestigioNivel, reinicia mejoras/planeta y conserva Anomalía Infinita', () => {
    const lockedInitial = createInitialSaveData();
    lockedInitial.anomaliaDesbloqueada = false;
    const lockedEngine = new SpaceGameEngine(lockedInitial);
    expect(lockedEngine.performPrestige()).toBe(false);
    expect(lockedEngine.getSnapshot().prestigioNivel).toBe(0);

    const initial = createInitialSaveData();
    initial.anomaliaDesbloqueada = true;
    initial.maxOleadaAnomalia = 4;
    initial.planetaActual = 4;
    initial.planetasDesbloqueados = 4;
    initial.creditos = 12500;
    initial.nucleos = 5;
    initial.rango = 6;
    initial.xp = 90;
    initial.mejoras.danoCanon = 12;
    initial.mejoras.cadencia = 8;
    initial.mejoras.autoventa = true;
    initial.flota.caza = 3;
    initial.talentos.calibrePesado = 2;
    initial.tecnologia.imanCuantico = true;
    initial.silencio = true;
    initial.tiempoJugadoSegundos = 420;
    initial.estadisticas.creditosTotalesGanados = 35000;
    initial.estadisticas.nucleosTotalesGanados = 10;

    const engine = new SpaceGameEngine(initial);
    const expectedReward = getPrestigeCoreReward(0, 4);

    expect(engine.performPrestige()).toBe(true);
    const after = engine.getSnapshot();

    // Incrementa prestigio y suma núcleos de recompensa
    expect(after.prestigioNivel).toBe(1);
    expect(after.nucleos).toBe(5 + expectedReward);
    expect(after.estadisticas.nucleosTotalesGanados).toBe(10 + expectedReward);

    // Reinicia progresión de run según diseño
    expect(after.planetaActual).toBe(1);
    expect(after.planetasDesbloqueados).toBe(1);
    expect(after.creditos).toBe(0);
    expect(after.rango).toBe(1);
    expect(after.xp).toBe(0);
    expect(after.mejoras).toEqual(createInitialSaveData().mejoras);
    expect(after.flota).toEqual(createInitialSaveData().flota);
    expect(after.talentos).toEqual(createInitialSaveData().talentos);
    expect(after.bodega).toEqual({ unidades: 0, valorCreditos: 0 });

    // Conserva acceso a Anomalía Infinita, tecnología, silencio, récord y estadísticas
    expect(after.anomaliaDesbloqueada).toBe(true);
    expect(after.maxOleadaAnomalia).toBe(4);
    expect(after.tecnologia.imanCuantico).toBe(true);
    expect(after.silencio).toBe(true);
    expect(after.tiempoJugadoSegundos).toBe(420);
    expect(after.estadisticas.creditosTotalesGanados).toBe(35000);

    // Sigue siendo posible entrar a la Anomalía Infinita tras hacer prestigio
    expect(engine.toggleAnomaly()).toBe(true);
    expect(engine.getSnapshot().anomaliaActiva).toBe(true);
  });

  it('R11: respaldo JSON realiza round-trip íntegro de SaveDataV1 y rechaza JSON malformado, versión desconocida o tipos inválidos', () => {
    const initial = createInitialSaveData();
    initial.creditos = 8450;
    initial.nucleos = 11;
    initial.planetaActual = 3;
    initial.planetasDesbloqueados = 4;
    initial.objetivosPorPlaneta = { 1: 25, 2: 35, 3: 18, 4: 0 };
    initial.mejoras.danoCanon = 9;
    initial.mejoras.autoventa = true;
    initial.flota = { caza: 2, corbeta: 1, fragata: 1 };
    initial.tecnologia.imanCuantico = true;
    initial.tecnologia.rebotes = true;
    initial.talentos.calibrePesado = 2;
    initial.rango = 4;
    initial.prestigioNivel = 2;
    initial.anomaliaDesbloqueada = true;
    initial.maxOleadaAnomalia = 6;
    initial.postura = 'asalto';
    initial.silencio = true;
    initial.estadisticas.jefesDerrotados = 3;

    const sourceEngine = new SpaceGameEngine(initial);
    const exported = sourceEngine.exportSave();
    const json = exportSaveJson(exported);

    // Mutar el objeto exportado no altera al motor origen
    exported.creditos = 0;
    expect(sourceEngine.exportSave().creditos).toBe(8450);

    const validated = parseAndValidateSaveJson(json);
    expect(validated).not.toBeNull();
    expect(validated).toEqual(sourceEngine.exportSave());

    if (!validated) {
      throw new Error('Se esperaba un SaveDataV1 válido');
    }

    const targetEngine = new SpaceGameEngine(createInitialSaveData());
    targetEngine.importSave(validated);
    const importedSnap = targetEngine.getSnapshot();
    expect(importedSnap.creditos).toBe(8450);
    expect(importedSnap.nucleos).toBe(11);
    expect(importedSnap.prestigioNivel).toBe(2);
    expect(importedSnap.anomaliaDesbloqueada).toBe(true);
    expect(importedSnap.maxOleadaAnomalia).toBe(6);
    expect(importedSnap.tecnologia.imanCuantico).toBe(true);
    expect(importedSnap.talentos.calibrePesado).toBe(2);
    expect(importedSnap.postura).toBe('asalto');
    expect(importedSnap.silencio).toBe(true);

    // Rechazo de JSON malformado, versión desconocida y tipos inválidos
    const validObj = sourceEngine.exportSave();
    const invalidPayloads: readonly string[] = [
      '',
      '{json-malformado',
      'null',
      '[]',
      JSON.stringify({ ...validObj, version: 2 }),
      JSON.stringify({ ...validObj, version: '1' }),
      JSON.stringify({ ...validObj, creditos: '8450' }),
      JSON.stringify({ ...validObj, nucleos: '11' }),
      JSON.stringify({ ...validObj, mejoras: { ...validObj.mejoras, danoCanon: '9' } }),
      JSON.stringify({ ...validObj, mejoras: { ...validObj.mejoras, autoventa: 'true' } }),
      JSON.stringify({ ...validObj, tecnologia: { ...validObj.tecnologia, imanCuantico: 1 } }),
      JSON.stringify({ ...validObj, silencio: 'sí' }),
      JSON.stringify({ ...validObj, anomaliaDesbloqueada: 'true' }),
    ];

    for (const payload of invalidPayloads) {
      expect(parseAndValidateSaveJson(payload)).toBeNull();
    }

    // Postura desconocida se sanea de forma segura al valor por defecto 'equilibrada'
    const sanitizedPostura = parseAndValidateSaveJson(
      JSON.stringify({ ...validObj, postura: 'berserk' })
    );
    expect(sanitizedPostura?.postura).toBe('equilibrada');
  });

  it('R8, R9: subida de rango genera talentDraft con 3 opciones, aplica talento y respeta precedencia de modales', () => {
    const bridge = new SceneBridge();
    const draftEvents: Array<{ choices: readonly string[]; newRank: number }> = [];
    bridge.on('talent:draft', (payload) => draftEvents.push(payload));

    const initial = createInitialSaveData();
    initial.mejoras.danoCanon = 20; // Destruye asteroide rápido para soltar orbe con XP
    initial.xp = getXpForNextRank(1) - 1;
    const engine = bridge.initEngine(initial);
    bridge.setScreen('PLAYING');

    // Derribar objetivo y magnetizar orbes con puntero hasta recoger XP y subir a rango 2
    const target = engine.getRenderFrameState().targets[0];
    expect(target).toBeDefined();
    engine.handlePointerDown(target.x, target.y);

    for (let i = 0; i < 40; i++) {
      const frame = engine.getRenderFrameState();
      if (frame.orbs.length > 0) {
        engine.setPointerPosition(frame.orbs[0].x, frame.orbs[0].y);
      }
      engine.step(0.05);
      if (bridge.getTalentDraft() !== null) break;
    }

    const draft = bridge.getTalentDraft();
    expect(draft).not.toBeNull();
    expect(draftEvents).toHaveLength(1);
    expect(draft?.newRank).toBe(2);
    expect(draft?.choices).toHaveLength(3);
    expect(new Set(draft?.choices).size).toBe(3);

    const validTalentKeys = new Set(TALENT_DEFINITIONS.map((t) => t.key));
    for (const key of draft?.choices ?? []) {
      expect(validTalentKeys.has(key)).toBe(true);
    }
    expect(bridge.getActiveModal()).toBe('TALENT_DRAFT');

    // En TALENT_DRAFT: 1/2/3 selecciona talento; Escape y demás atajos quedan bloqueados
    const draftCtx = bridge.getInputContext();
    expect(routeKeyInput({ code: 'Escape' }, draftCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Space' }, draftCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyM' }, draftCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit1', altKey: true }, draftCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit2' }, draftCtx)).toEqual({ type: 'SELECT_TALENT', index: 1 });

    // Precedencia: RESET_CONFIRM / PRESTIGE_CONFIRM prevalecen incluso si talentDraft está abierto
    bridge.setActiveModal('RESET_CONFIRM');
    expect(routeKeyInput({ code: 'Digit1' }, bridge.getInputContext())).toBeNull();
    expect(routeKeyInput({ code: 'Escape' }, bridge.getInputContext())).toEqual({
      type: 'CANCEL_MODAL',
    });

    bridge.setActiveModal('PRESTIGE_CONFIRM');
    expect(routeKeyInput({ code: 'Digit2' }, bridge.getInputContext())).toBeNull();
    expect(routeKeyInput({ code: 'Escape' }, bridge.getInputContext())).toEqual({
      type: 'CANCEL_MODAL',
    });

    // Restaurar TALENT_DRAFT, elegir la opción 2 (índice 1) y limpiar el draft
    bridge.setActiveModal('TALENT_DRAFT');
    if (!draft) {
      throw new Error('Se esperaba talentDraft activo');
    }
    const chosenTalent = draft.choices[1];
    engine.chooseTalent(chosenTalent);
    bridge.clearTalentDraft();

    expect(bridge.getTalentDraft()).toBeNull();
    expect(bridge.getActiveModal()).toBeNull();
    expect(engine.getSnapshot().talentos[chosenTalent]).toBe(1);
    expect(engine.getSnapshot().rango).toBe(2);

    // PAUSE acepta Escape para reanudar
    bridge.setScreen('PAUSED');
    bridge.setActiveModal('PAUSE');
    expect(routeKeyInput({ code: 'Escape' }, bridge.getInputContext())).toEqual({
      type: 'RESUME_FROM_PAUSE',
    });
    expect(routeKeyInput({ code: 'Digit1' }, bridge.getInputContext())).toBeNull();

    // VICTORY real al derrotar a Guardián Solar (Planeta 4)
    bridge.setActiveModal(null);
    bridge.setScreen('PLAYING');
    const victorySave = createInitialSaveData();
    victorySave.planetaActual = 4;
    victorySave.planetasDesbloqueados = 4;
    victorySave.objetivosPorPlaneta[4] = PLANETS[4].umbralJefe;
    victorySave.mejoras.danoCanon = 20;
    victorySave.sobremarcha.danoCanon = 40;
    victorySave.prestigioNivel = 50;

    const victoryEngine = bridge.initEngine(victorySave);
    expect(victoryEngine.challengeBoss()).toBe(true);
    const boss = victoryEngine.getRenderFrameState().targets.find((t) => t.kind === 'jefe');
    expect(boss).toBeDefined();
    if (!boss) {
      throw new Error('Se esperaba jefe activo en Planeta 4');
    }

    victoryEngine.handlePointerDown(boss.x, boss.y);
    for (let i = 0; i < 30; i++) {
      victoryEngine.step(0.05);
      if (bridge.getScreen() === 'VICTORY') break;
    }

    expect(bridge.getScreen()).toBe('VICTORY');
    expect(bridge.getActiveModal()).toBe('VICTORY');
    expect(victoryEngine.getSnapshot().anomaliaDesbloqueada).toBe(true);
    expect(routeKeyInput({ code: 'Escape' }, bridge.getInputContext())).toEqual({
      type: 'RESUME_FROM_VICTORY',
    });
    expect(routeKeyInput({ code: 'Space' }, bridge.getInputContext())).toBeNull();
  });
});
