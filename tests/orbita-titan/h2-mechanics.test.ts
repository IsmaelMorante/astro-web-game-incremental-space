import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import {
  createBossTarget,
  createSectorContract,
  pickSectorMineralDrop,
} from '../../src/features/orbita-titan/game/entities';
import {
  getFormationModifiers,
  getSectorMasteryBonuses,
  getSectorMasteryRank,
  getShipStats,
  getSkillTreeBonuses,
  getStationTier,
} from '../../src/features/orbita-titan/game/formulas';
import { loadSaveData, validateSaveData } from '../../src/features/orbita-titan/game/storage';
import {
  FIEBRE_MINERAL_DURATION_SEC,
  FLEET_FORMATIONS,
  MINERALS,
  PLANETS,
  POINT_DEFENSE_INTERVAL_SEC,
  RESPAWN_DELAY_SEC,
  SECTOR_MASTERY_THRESHOLDS,
  SKILL_TREE_NODES,
  SKILL_TREE_NODES_MAP,
  STATION_TIERS,
  STORAGE_KEY,
  createInitialSaveData,
  type FleetFormation,
  type MejorasState,
  type PlanetId,
  type SaveDataV2,
  type SkillBranch,
  type SkillNodeId,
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

function makeMejorasWithTotal(total: number): MejorasState {
  const base = Math.floor(total / 5);
  const rem = total % 5;
  return {
    danoCanon: base + (rem > 0 ? 1 : 0),
    cadencia: base + (rem > 1 ? 1 : 0),
    cascoEscudo: base + (rem > 2 ? 1 : 0),
    dronApoyo: base + (rem > 3 ? 1 : 0),
    reactorIman: base,
  };
}

function summonSectorBoss(
  engine: SpaceGameEngine,
  saveOverrides?: Partial<SaveDataV2>
): SpaceGameEngine {
  const base = engine.exportSave();
  const next: SaveDataV2 = {
    ...base,
    ...saveOverrides,
  };
  const planet = PLANETS[next.planetaActual];
  next.objetivosPorPlaneta[next.planetaActual] = Math.max(
    next.objetivosPorPlaneta[next.planetaActual],
    planet.umbralJefe
  );
  const ready = new SpaceGameEngine(next);
  expect(ready.invocarJefe()).toBe(true);
  return ready;
}

describe('Órbita Titán v2 — Hito 2 (Tiers de estación, Árbol 24 nodos, Hooks, Modificadores, Jefes y Nova/Formaciones)', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('H2.1 — Tiers de estación T1–T5 y láser de defensa puntual T3+ cada 4,0 s', () => {
    it('H2.1: getStationTier respeta los umbrales 0–19, 20–49, 50–89, 90–139, 140+ y Prestigio >= 1', () => {
      expect(STATION_TIERS[1].minTotalLevels).toBe(0);
      expect(STATION_TIERS[2].minTotalLevels).toBe(20);
      expect(STATION_TIERS[3].minTotalLevels).toBe(50);
      expect(STATION_TIERS[4].minTotalLevels).toBe(90);
      expect(STATION_TIERS[5].minTotalLevels).toBe(140);

      expect(getStationTier(makeMejorasWithTotal(0), 0)).toBe(1);
      expect(getStationTier(makeMejorasWithTotal(19), 0)).toBe(1);
      expect(getStationTier(makeMejorasWithTotal(20), 0)).toBe(2);
      expect(getStationTier(makeMejorasWithTotal(49), 0)).toBe(2);
      expect(getStationTier(makeMejorasWithTotal(50), 0)).toBe(3);
      expect(getStationTier(makeMejorasWithTotal(89), 0)).toBe(3);
      expect(getStationTier(makeMejorasWithTotal(90), 0)).toBe(4);
      expect(getStationTier(makeMejorasWithTotal(139), 0)).toBe(4);
      expect(getStationTier(makeMejorasWithTotal(140), 0)).toBe(5);
      expect(getStationTier(makeMejorasWithTotal(220), 0)).toBe(5);
      expect(getStationTier(makeMejorasWithTotal(0), 1)).toBe(5);

      const saveT2 = createInitialSaveData();
      saveT2.mejoras = makeMejorasWithTotal(49);
      const engineT2 = new SpaceGameEngine(saveT2);
      expect(engineT2.getSnapshot().stationTier).toBe(2);
      expect(engineT2.getRenderFrameState().stationTier).toBe(2);

      const saveT3 = createInitialSaveData();
      saveT3.mejoras = makeMejorasWithTotal(50);
      const engineT3 = new SpaceGameEngine(saveT3);
      expect(engineT3.getSnapshot().stationTier).toBe(3);
      expect(engineT3.getRenderFrameState().stationTier).toBe(3);
    });

    it('H2.1: el láser de defensa puntual permanece inactivo en T1/T2 y dispara cada 4,0 s en T3+', () => {
      expect(POINT_DEFENSE_INTERVAL_SEC).toBe(4.0);

      // T2 (49 niveles): no activa defensa puntual
      const saveT2 = createInitialSaveData();
      saveT2.mejoras = makeMejorasWithTotal(49);
      const engineT2 = new SpaceGameEngine(saveT2);
      for (let i = 0; i < 45; i++) {
        engineT2.step(0.1);
      }
      expect(engineT2.getSnapshot().pointDefenseCooldown).toBe(4.0);

      // T3 (50 niveles): cuenta atrás de 4,0 s y dispara láser de defensa puntual
      const saveT3 = createInitialSaveData();
      saveT3.mejoras = {
        danoCanon: 10,
        cadencia: 10,
        cascoEscudo: 10,
        dronApoyo: 10,
        reactorIman: 10,
      };
      const engineT3 = new SpaceGameEngine(saveT3);
      expect(engineT3.getSnapshot().stationTier).toBe(3);
      expect(engineT3.getSnapshot().pointDefenseCooldown).toBe(4.0);

      // Avanzar 3,9 s (39 pasos de 0,1 s): todavía no dispara
      for (let i = 0; i < 39; i++) {
        engineT3.step(0.1);
      }
      expect(engineT3.getSnapshot().pointDefenseCooldown).toBeCloseTo(0.1, 4);

      // El paso 40 completa los 4,0 s: dispara el láser y reinicia el cooldown a 4,0 s
      engineT3.step(0.1);
      expect(engineT3.getSnapshot().pointDefenseCooldown).toBeCloseTo(4.0, 5);
      expect(engineT3.getRenderFrameState().beams.length).toBeGreaterThanOrEqual(1);

      // En Sector 2 un enemigo aguanta varios segundos y dispara proyectiles interceptables por T3+
      const interceptSave = createInitialSaveData();
      interceptSave.planetaActual = 2;
      interceptSave.planetasDesbloqueados = 2;
      interceptSave.mejoras = {
        danoCanon: 0,
        cadencia: 0,
        cascoEscudo: 25,
        dronApoyo: 0,
        reactorIman: 25,
      };
      // random = 0.85 -> fireCooldown ~1.84s; 2.º disparo a ~3.69s llega a 4.0s en pleno vuelo (0.31s < 0.69s)
      vi.spyOn(Math, 'random').mockReturnValue(0.85);
      const interceptEngine = new SpaceGameEngine(interceptSave);

      // Avanzar hasta acumular proyectiles enemigos y verificar interceptación en el pulso de 4,0 s
      let sawDeflected = false;
      for (let stepIdx = 0; stepIdx < 120; stepIdx++) {
        interceptEngine.step(0.1);
        if (interceptEngine.getSnapshot().estadisticas.proyectilesDeflectados > 0) {
          sawDeflected = true;
          break;
        }
      }
      expect(sawDeflected).toBe(true);
    });
  });

  describe('H2.2 — Árbol de habilidades de 24 nodos, costes multi-cuadrante y fijarObjetivoHabilidad', () => {
    it('H2.2: define exactamente 24 nodos (4 ramas × 6 tiers) con requisitos encadenados por rama', () => {
      expect(SKILL_TREE_NODES).toHaveLength(24);
      expect(Object.keys(SKILL_TREE_NODES_MAP)).toHaveLength(24);

      const branches: SkillBranch[] = ['armamento', 'defensa', 'flota', 'mineria'];
      for (const branch of branches) {
        const nodes = SKILL_TREE_NODES.filter((n) => n.branch === branch).sort(
          (a, b) => a.tier - b.tier
        );
        expect(nodes).toHaveLength(6);
        expect(nodes.map((n) => n.tier)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(nodes[0].requires).toBeUndefined();
        for (let i = 1; i < nodes.length; i++) {
          expect(nodes[i].requires).toBe(nodes[i - 1].id);
        }
      }
    });

    it('H2.2: comprarNodoHabilidad valida requisitos previos, créditos y minerales multi-cuadrante y aplica bonos', () => {
      const save = createInitialSaveData();
      save.creditos = 100_000;
      // Dar todos los minerales de arm_t1..arm_t3 excepto cobaltoPuro (Sector 2)
      save.minerales.hierro = 10;
      save.minerales.silicio = 10;
      save.minerales.ferroNucleo = 10;
      save.minerales.cobaltoPuro = 2; // arm_t3_critico exige 3 cobaltoPuro

      const engine = new SpaceGameEngine(save);

      // No permite comprar tier 2 sin tier 1
      expect(engine.comprarNodoHabilidad('arm_t2_cadencia')).toBe(false);
      expect(engine.getSnapshot().skillNodes.arm_t2_cadencia).toBe(false);

      // Compra tier 1 y tier 2 correctamente
      expect(engine.comprarNodoHabilidad('arm_t1_calibre')).toBe(true);
      expect(engine.getSnapshot().minerales.hierro).toBe(6);
      expect(engine.comprarNodoHabilidad('arm_t2_cadencia')).toBe(true);
      expect(engine.getSnapshot().minerales.silicio).toBe(4);
      expect(engine.getSnapshot().minerales.ferroNucleo).toBe(8);

      // Rechaza tier 3 si falta aunque sea 1 mineral de otro cuadrante (cobaltoPuro: tiene 2, pide 3)
      const creditsBeforeFail = engine.getSnapshot().creditos;
      expect(engine.comprarNodoHabilidad('arm_t3_critico')).toBe(false);
      expect(engine.getSnapshot().creditos).toBe(creditsBeforeFail);
      expect(engine.getSnapshot().minerales.ferroNucleo).toBe(8);
      expect(engine.getSnapshot().minerales.cobaltoPuro).toBe(2);

      // Completar el cobaltoPuro faltante y verificar compra + no recompra
      const updated = engine.exportSave();
      updated.minerales.cobaltoPuro = 3;
      const engineWithCobalt = new SpaceGameEngine(updated);
      expect(engineWithCobalt.comprarNodoHabilidad('arm_t3_critico')).toBe(true);
      expect(engineWithCobalt.getSnapshot().minerales.cobaltoPuro).toBe(0);
      expect(engineWithCobalt.getSnapshot().minerales.ferroNucleo).toBe(4);
      expect(engineWithCobalt.comprarNodoHabilidad('arm_t3_critico')).toBe(false);

      // Verificar efecto real en ShipStats y getSkillTreeBonuses
      const bonuses = getSkillTreeBonuses(engineWithCobalt.getSnapshot().skillNodes);
      expect(bonuses.cannonDamageMult).toBeCloseTo(1.15, 6);
      expect(bonuses.fireRateMult).toBeCloseTo(1.12, 6);
      expect(bonuses.critChanceBonus).toBeCloseTo(0.06, 6);

      const stats = engineWithCobalt.getSnapshot().stats;
      expect(stats.danoCanon).toBe(Math.round(10 * 1.15));
      expect(stats.cadencia).toBeCloseTo(1.12, 2);
      expect(stats.probCritico).toBeCloseTo(0.06, 6);

      // Defensa aumenta cascoActual/escudoActual al desbloquearse
      const defSave = createInitialSaveData();
      defSave.creditos = 5000;
      defSave.minerales.hierro = 4;
      const defEngine = new SpaceGameEngine(defSave);
      expect(defEngine.comprarNodoHabilidad('def_t1_blindaje')).toBe(true);
      expect(defEngine.getSnapshot().stats.cascoMax).toBe(96);
      expect(defEngine.getSnapshot().cascoActual).toBe(96);

      // Storage persiste skillNodes
      const rawStored = storage.getItem(STORAGE_KEY);
      expect(rawStored).not.toBeNull();
      expect(loadSaveData().data.skillNodes.def_t1_blindaje).toBe(true);
    });

    it('H2.2: fijarObjetivoHabilidad fija, persiste, limpia al comprar el nodo fijado e ignora IDs inválidos', () => {
      const save = createInitialSaveData();
      save.creditos = 1000;
      save.minerales.titanio = 4;
      const engine = new SpaceGameEngine(save);

      engine.fijarObjetivoHabilidad('min_t1_iman');
      expect(engine.getSnapshot().pinnedSkillNode).toBe('min_t1_iman');
      expect(loadSaveData().data.pinnedSkillNode).toBe('min_t1_iman');

      // Ignora un id inexistente sin borrar el actual
      engine.fijarObjetivoHabilidad('nodo_inexistente' as SkillNodeId);
      expect(engine.getSnapshot().pinnedSkillNode).toBe('min_t1_iman');

      // Al comprar el nodo fijado se limpia pinnedSkillNode automáticamente
      expect(engine.comprarNodoHabilidad('min_t1_iman')).toBe(true);
      expect(engine.getSnapshot().pinnedSkillNode).toBeNull();

      // Puede fijarse y limpiarse manualmente con null
      engine.fijarObjetivoHabilidad('flo_t1_drones');
      expect(engine.getSnapshot().pinnedSkillNode).toBe('flo_t1_drones');
      engine.fijarObjetivoHabilidad(null);
      expect(engine.getSnapshot().pinnedSkillNode).toBeNull();

      // validateSaveData rechaza pinnedSkillNode corrupto
      expect(
        validateSaveData({
          ...createInitialSaveData(),
          pinnedSkillNode: 'invalido',
        })
      ).toBeNull();
    });
  });

  describe('H2.3 — 3 Mecánicas gancho: Maestría de Sector, Fiebre Mineral y Contratos de Cuadrante', () => {
    it('H2.3: Maestría de Sector escala rangos 1–5, otorga bonos y persiste tras saltoHiperespacial', () => {
      expect(SECTOR_MASTERY_THRESHOLDS).toEqual([0, 25, 60, 120, 200]);
      expect(getSectorMasteryRank(0)).toBe(1);
      expect(getSectorMasteryRank(24)).toBe(1);
      expect(getSectorMasteryRank(25)).toBe(2);
      expect(getSectorMasteryRank(59)).toBe(2);
      expect(getSectorMasteryRank(60)).toBe(3);
      expect(getSectorMasteryRank(119)).toBe(3);
      expect(getSectorMasteryRank(120)).toBe(4);
      expect(getSectorMasteryRank(199)).toBe(4);
      expect(getSectorMasteryRank(200)).toBe(5);
      expect(getSectorMasteryRank(999)).toBe(5);

      const save = createInitialSaveData();
      save.planetasDesbloqueados = 5;
      save.sectorMastery[1] = { kills: 199, rank: 4 };
      save.sectorMastery[2] = { kills: 30, rank: 2 };
      save.mejoras.danoCanon = 40; // mata objetivos de Sector 1 en un golpe

      const engine = new SpaceGameEngine(save);
      const rank4Bonuses = getSectorMasteryBonuses(engine.getSnapshot().sectorMastery, 1);
      expect(rank4Bonuses.rareEpicDropMult).toBeCloseTo(1.45, 6);
      expect(rank4Bonuses.damageMult).toBeCloseTo(1.3, 6);
      expect(rank4Bonuses.lootMult).toBeCloseTo(1.3, 6);

      // Disparar manualmente hasta destruir al menos 1 objetivo en Sector 1 para subir a Rango 5 (200 kills)
      let reachedRank5 = false;
      for (let i = 0; i < 40; i++) {
        const target = engine.getRenderFrameState().targets[0];
        if (target) {
          engine.handlePointerDown(target.x, target.y);
        }
        engine.step(0.1);
        if (engine.getSnapshot().sectorMastery[1].rank === 5) {
          reachedRank5 = true;
          break;
        }
      }
      expect(reachedRank5).toBe(true);
      expect(engine.getSnapshot().sectorMastery[1].kills).toBeGreaterThanOrEqual(200);

      // En Rango 5 aplica bono de sector (+60% drop raro/épico, +40% daño/botín) + +15% global
      const rank5Bonuses = getSectorMasteryBonuses(engine.getSnapshot().sectorMastery, 1);
      expect(rank5Bonuses.rareEpicDropMult).toBeCloseTo(1.6, 6);
      expect(rank5Bonuses.damageMult).toBeCloseTo(1.55, 6);
      expect(rank5Bonuses.lootMult).toBeCloseTo(1.55, 6);

      const keptKillsS1 = engine.getSnapshot().sectorMastery[1].kills;
      expect(engine.saltoHiperespacial()).toBe(true);
      const afterPrestige = engine.getSnapshot();
      expect(afterPrestige.prestigioNivel).toBe(1);
      expect(afterPrestige.sectorMastery[1]).toEqual({ kills: keptKillsS1, rank: 5 });
      expect(afterPrestige.sectorMastery[2]).toEqual({ kills: 30, rank: 2 });
    });

    it('H2.3: Fiebre Mineral duplica la tasa de minerales raros/épicos (×2) y rota al expirar', () => {
      // Con roll = 0.15 en asteroide de Sector 1:
      // base (mult=1): epic=0.01, rare=0.10 => umbral 0.11 -> común
      // fiebre (mult=2): epic=0.02, rare=0.20 => umbral 0.22 -> raro (ferroNucleo)
      vi.spyOn(Math, 'random').mockReturnValue(0.15);
      expect(MINERALS[pickSectorMineralDrop(1, 'asteroide', undefined, 1)].rarity).toBe('common');
      expect(pickSectorMineralDrop(1, 'asteroide', undefined, 2)).toBe('ferroNucleo');

      const save = createInitialSaveData();
      save.mejoras.danoCanon = 20;
      save.fiebreMineral = { sectorId: 1, endsAt: FIEBRE_MINERAL_DURATION_SEC * 1000 };
      const engine = new SpaceGameEngine(save);

      // Forzar un asteroide de Sector 1 destruido por pulso manual mientras Fiebre está en Sector 1
      const asteroid = engine
        .getRenderFrameState()
        .targets.find((t) => t.kind === 'asteroide');
      expect(asteroid).toBeDefined();
      if (asteroid) {
        engine.handlePointerDown(asteroid.x, asteroid.y);
      }
      for (let i = 0; i < 15; i++) {
        engine.step(0.1);
        if (engine.getSnapshot().minerales.ferroNucleo > 0) break;
      }
      expect(engine.getSnapshot().minerales.ferroNucleo).toBeGreaterThanOrEqual(1);

      // Al superar endsAt (600 s), Fiebre Mineral rota al sector siguiente (1 -> 2)
      const rotateSave = createInitialSaveData();
      rotateSave.tiempoJugadoSegundos = 599.95;
      rotateSave.fiebreMineral = { sectorId: 1, endsAt: 600_000 };
      const rotateEngine = new SpaceGameEngine(rotateSave);
      rotateEngine.step(0.1);
      expect(rotateEngine.getSnapshot().fiebreMineral.sectorId).toBe(2);
      expect(rotateEngine.getSnapshot().fiebreMineral.endsAt).toBeGreaterThan(600_000);
    });

    it('H2.3: Contratos de Cuadrante otorgan créditos, núcleos y mineral raro del cuadrante al completarse y rotan al caducar', () => {
      const generated = createSectorContract(3, 4);
      expect(generated.sectorId).toBe(3);
      expect(generated.recompensaMineralId).toBe(PLANETS[3].rareMineral);
      expect(generated.recompensaMineralCantidad).toBeGreaterThanOrEqual(1);
      expect(generated.recompensaNucleos).toBe(1);

      // Contrato activo de tipo 'bajas_manuales' cerca de completarse
      const save = createInitialSaveData();
      save.planetasDesbloqueados = 3;
      save.contratoActivo = {
        id: 3,
        type: 'bajas_manuales',
        titulo: 'Lanza 2 pulsos manuales (clic/toque)',
        progreso: 1,
        meta: 2,
        recompensaCreditos: 500,
        recompensaNucleos: 1,
        sectorId: 2,
        recompensaMineralId: 'cobaltoPuro',
        recompensaMineralCantidad: 2,
        durationSec: 90,
        remainingSec: 45,
      };
      const engine = new SpaceGameEngine(save);
      const target = engine.getRenderFrameState().targets[0];
      expect(target).toBeDefined();

      engine.handlePointerDown(target.x, target.y);
      const afterComplete = engine.getSnapshot();
      expect(afterComplete.estadisticas.contratosCompletados).toBe(1);
      expect(afterComplete.creditos).toBe(500);
      expect(afterComplete.nucleos).toBe(1);
      expect(afterComplete.minerales.cobaltoPuro).toBe(2);
      expect(afterComplete.contratoActivo?.id).toBe(4);

      // Expiración por tiempo genera el siguiente contrato
      const expireSave = createInitialSaveData();
      expireSave.contratoActivo = {
        ...createSectorContract(1, 2),
        remainingSec: 0.05,
      };
      const expireEngine = new SpaceGameEngine(expireSave);
      expireEngine.step(0.1);
      expect(expireEngine.getSnapshot().contratoActivo?.id).toBe(2);
    });
  });

  describe('H2.4 — 6 Modificadores ambientales de sector y 2 Eventos tácticos', () => {
    it('H2.4: los 6 modificadores ambientales exponen sectorModifierState correcto y aplican sus efectos', () => {
      // S1: cinturonEstable (+15% asteroides, siempre activo)
      const s1 = createInitialSaveData();
      const e1 = new SpaceGameEngine(s1);
      expect(e1.getSnapshot().sectorModifierState.id).toBe('cinturonEstable');
      expect(e1.getSnapshot().sectorModifierState.phase).toBe('active');
      expect(e1.getSnapshot().sectorModifierState.activeEffectLabel).toBe('+15 % asteroides');

      // S2: vientoMagnetico (+15% radio imán)
      const s2 = createInitialSaveData();
      s2.planetaActual = 2;
      s2.planetasDesbloqueados = 2;
      const e2 = new SpaceGameEngine(s2);
      const baseStatsS1 = getShipStats(
        s2.mejoras,
        s2.sobremarcha,
        s2.flota,
        false,
        s2.tecnologia,
        s2.talentos,
        0,
        null,
        s2.prestigeNodes,
        s2.skillNodes,
        s2.sectorMastery,
        2,
        s2.fleetFormation
      );
      expect(e2.getSnapshot().sectorModifierState.id).toBe('vientoMagnetico');
      expect(e2.getSnapshot().sectorModifierState.phase).toBe('active');
      expect(e2.getSnapshot().stats.radioIman).toBe(Math.round(baseStatsS1.radioIman * 1.15));

      // S3: descargaEstatica (idle 11 s -> warning 1 s -> active 0,4 s)
      const s3 = createInitialSaveData();
      s3.planetaActual = 3;
      s3.planetasDesbloqueados = 3;
      s3.mejoras.cascoEscudo = 20;
      const e3 = new SpaceGameEngine(s3);
      expect(e3.getSnapshot().sectorModifierState.id).toBe('descargaEstatica');
      expect(e3.getSnapshot().sectorModifierState.phase).toBe('idle');
      for (let i = 0; i < 111; i++) e3.step(0.1);
      expect(e3.getSnapshot().sectorModifierState.phase).toBe('warning');
      expect(e3.getSnapshot().sectorModifierState.activeEffectLabel).toBe('Alerta ambiental');
      for (let i = 0; i < 11; i++) e3.step(0.1);
      expect(e3.getSnapshot().sectorModifierState.phase).toBe('active');
      expect(e3.getSnapshot().sectorModifierState.activeEffectLabel).toBe('Arco estático');

      // S4: llamaradaSolar (idle 14,5 s -> warning 1,5 s -> active 4 s con +25% daño cañón)
      const s4 = createInitialSaveData();
      s4.planetaActual = 4;
      s4.planetasDesbloqueados = 4;
      s4.mejoras.cascoEscudo = 20;
      const e4 = new SpaceGameEngine(s4);
      const baseDmgS4 = e4.getSnapshot().stats.danoCanon;
      expect(e4.getSnapshot().sectorModifierState.id).toBe('llamaradaSolar');
      expect(e4.getSnapshot().sectorModifierState.phase).toBe('idle');
      for (let i = 0; i < 146; i++) e4.step(0.1);
      expect(e4.getSnapshot().sectorModifierState.phase).toBe('warning');
      for (let i = 0; i < 16; i++) e4.step(0.1);
      expect(e4.getSnapshot().sectorModifierState.phase).toBe('active');
      expect(e4.getSnapshot().sectorModifierState.activeEffectLabel).toBe('+25 % daño cañón');
      expect(e4.getSnapshot().stats.danoCanon).toBe(Math.round(baseDmgS4 * 1.25));

      // S5: pozoGravedad (+15% botín, siempre activo)
      const s5 = createInitialSaveData();
      s5.planetaActual = 5;
      s5.planetasDesbloqueados = 5;
      s5.mejoras.cascoEscudo = 20;
      const e5 = new SpaceGameEngine(s5);
      expect(e5.getSnapshot().sectorModifierState.id).toBe('pozoGravedad');
      expect(e5.getSnapshot().sectorModifierState.phase).toBe('active');
      expect(e5.getSnapshot().sectorModifierState.activeEffectLabel).toBe('+15 % botín');
      expect(e5.getSnapshot().stats.multBotin).toBeCloseTo(1.15, 6);

      // S6: distorsionTemporal (idle 13 s -> warning 1 s -> active 4 s con ×1,25 cadencia)
      const s6 = createInitialSaveData();
      s6.planetaActual = 6;
      s6.planetasDesbloqueados = 6;
      s6.mejoras.cascoEscudo = 30;
      const e6 = new SpaceGameEngine(s6);
      const baseCadS6 = e6.getSnapshot().stats.cadencia;
      expect(e6.getSnapshot().sectorModifierState.id).toBe('distorsionTemporal');
      expect(e6.getSnapshot().sectorModifierState.phase).toBe('idle');
      for (let i = 0; i < 131; i++) e6.step(0.1);
      expect(e6.getSnapshot().sectorModifierState.phase).toBe('warning');
      for (let i = 0; i < 11; i++) e6.step(0.1);
      expect(e6.getSnapshot().sectorModifierState.phase).toBe('active');
      expect(e6.getSnapshot().sectorModifierState.activeEffectLabel).toBe('×1,25 cadencia');
      expect(e6.getSnapshot().stats.cadencia).toBeCloseTo(Number((baseCadS6 * 1.25).toFixed(2)), 2);

      // Verificar también el ciclo de respawn acelerado en S1 (RESPAWN_DELAY_SEC / 1.15)
      expect(RESPAWN_DELAY_SEC).toBe(0.6);
    });

    it('H2.4: convoyDorado otorga ráfaga de créditos + mineral raro/épico al destruirse', () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.2); // < 0.35 -> epicMineral de Sector 1 (corazonTitan)
      const save = createInitialSaveData();
      save.mejoras.danoCanon = 30;
      const engine = new SpaceGameEngine(save);

      expect(engine.triggerTacticalEvent('convoyDorado')).toBe(true);
      expect(engine.triggerTacticalEvent('nodosSobrecarga')).toBe(false); // ya hay evento táctico activo

      const snapStart = engine.getSnapshot();
      expect(snapStart.tacticalEvent?.type).toBe('convoyDorado');

      const convoy = engine
        .getRenderFrameState()
        .targets.find((t) => t.tacticalRole === 'convoy');
      expect(convoy).toBeDefined();
      const expectedCredits = Math.round(convoy!.reward * snapStart.stats.multBotin);

      const creditsBefore = engine.getSnapshot().creditos;
      for (let i = 0; i < 20; i++) {
        const curConvoy = engine
          .getRenderFrameState()
          .targets.find((t) => t.tacticalRole === 'convoy');
        if (!curConvoy) break;
        engine.handlePointerDown(curConvoy.x, curConvoy.y);
        engine.step(0.1);
      }

      const after = engine.getSnapshot();
      expect(after.tacticalEvent).toBeNull();
      expect(after.creditos - creditsBefore).toBeGreaterThanOrEqual(expectedCredits);
      expect(after.minerales.corazonTitan).toBe(1);
    });

    it('H2.4: nodosSobrecarga activa +40% Overdrive durante 10 s al destruir los 3 nodos', () => {
      const save = createInitialSaveData();
      save.mejoras.danoCanon = 12;
      const engine = new SpaceGameEngine(save);
      const baseDmg = engine.getSnapshot().stats.danoCanon;
      const baseFire = engine.getSnapshot().stats.cadencia;

      expect(engine.triggerTacticalEvent('nodosSobrecarga')).toBe(true);
      expect(engine.getSnapshot().tacticalEvent?.type).toBe('nodosSobrecarga');
      expect(engine.getSnapshot().tacticalEvent?.totalNodes).toBe(3);
      expect(engine.getSnapshot().tacticalEvent?.remainingNodes).toBe(3);

      // Destruir los 3 nodos con pulsos manuales (cooldown manual = 0,25 s)
      for (let i = 0; i < 30; i++) {
        const node = engine
          .getRenderFrameState()
          .targets.find((t) => t.tacticalRole === 'sobrecarga_node');
        if (!node) break;
        engine.handlePointerDown(node.x, node.y);
        engine.step(0.1);
      }

      const overdriveSnap = engine.getSnapshot();
      expect(overdriveSnap.tacticalEvent?.overdriveRemainingSec ?? 0).toBeGreaterThan(9.0);
      expect(overdriveSnap.tacticalEvent?.overdriveRemainingSec ?? 0).toBeLessThanOrEqual(10.0);
      expect(overdriveSnap.stats.danoCanon).toBe(Math.round(baseDmg * 1.4));
      expect(overdriveSnap.stats.cadencia).toBeCloseTo(Number((baseFire * 1.4).toFixed(2)), 2);

      // Tras 10 s completos, expira la Sobrecarga Táctica
      for (let i = 0; i < 101; i++) {
        engine.step(0.1);
      }
      const expired = engine.getSnapshot();
      expect(expired.tacticalEvent).toBeNull();
      expect(expired.stats.danoCanon).toBe(baseDmg);
      expect(expired.stats.cadencia).toBe(baseFire);
    });
  });

  describe('H2.5 — Puntos débiles de Jefe y Fase 2 (telegraph 1,2 s y contraataque ×3 Deflector)', () => {
    it('H2.5: jefes S1–S3 tienen 2 puntos débiles y S4–S6 tienen 3 al 25% PV; romper uno inflige 15% burst y 1,5 s aturdimiento', () => {
      for (const planetId of [1, 2, 3, 4, 5, 6] as PlanetId[]) {
        const bossTarget = createBossTarget({
          id: 1,
          spawnOrder: 1,
          planetId,
          isAnomalyBoss: false,
          oleadaAnomalia: 1,
        });
        const expectedCount = planetId <= 3 ? 2 : 3;
        expect(bossTarget.bossWeakpoints).toHaveLength(expectedCount);
        for (const wp of bossTarget.bossWeakpoints ?? []) {
          expect(wp.maxHp).toBe(Math.round(bossTarget.maxHp * 0.25));
          expect(wp.hp).toBe(wp.maxHp);
          expect(wp.destroyed).toBe(false);
        }
      }

      // Simulación real en Sector 1 con danoCanon = 4 (30 daño por disparo, 0% crítico)
      const initSave = createInitialSaveData();
      initSave.mejoras.danoCanon = 4;
      const engine = summonSectorBoss(new SpaceGameEngine(initSave));

      const bossStart = engine.getSnapshot().jefeActivo!;
      expect(bossStart.maxHp).toBe(1200);
      expect(bossStart.weakpoints).toHaveLength(2);
      expect(bossStart.weakpoints[0].maxHp).toBe(300);
      expect(bossStart.phase).toBe(1);

      // Disparar hasta que se rompa el primer punto débil y capturar el delta exacto de PV en ese impacto
      let prevHp = bossStart.hp;
      let prevDestroyed = 0;
      let burstObserved = false;

      for (let i = 0; i < 150; i++) {
        engine.step(0.1);
        const boss = engine.getSnapshot().jefeActivo;
        if (!boss) break;
        const destroyedCount = boss.weakpoints.filter((w) => w.destroyed).length;
        if (destroyedCount > prevDestroyed) {
          const hpDrop = prevHp - boss.hp;
          // El impacto normal es de 30 PV; el burst del punto débil suma 15% de 1200 = 180 PV (total >= 210 PV)
          expect(hpDrop).toBe(30 + Math.round(boss.maxHp * 0.15));
          expect(boss.stunRemaining).toBeCloseTo(1.5, 4);
          burstObserved = true;
          break;
        }
        prevHp = boss.hp;
        prevDestroyed = destroyedCount;
      }

      expect(burstObserved).toBe(true);
    });

    it('H2.5: al <= 50% PV entra en Fase 2 con barrido telegrafiado 1,2 s y contraataque ×3 con Pulso Deflector', () => {
      const initSave = createInitialSaveData();
      initSave.mejoras.danoCanon = 4; // 30 daño por disparo, 0% crítico
      initSave.mejoras.cascoEscudo = 10; // aguantar impactos mientras observamos el barrido

      // Caso A: dejar completar el barrido de 1,2 s en Fase 2
      const engineNoCounter = summonSectorBoss(new SpaceGameEngine(initSave));
      let enteredPhase2 = false;
      let sawTelegraph = false;

      for (let i = 0; i < 200; i++) {
        engineNoCounter.step(0.1);
        const boss = engineNoCounter.getSnapshot().jefeActivo;
        if (!boss) break;
        if (boss.phase === 2) enteredPhase2 = true;
        if (boss.phase === 2 && boss.sweepTelegraphRemaining > 0) {
          expect(boss.hp).toBeLessThanOrEqual(boss.maxHp * 0.5);
          expect(boss.sweepTelegraphRemaining).toBeCloseTo(1.2, 4);
          sawTelegraph = true;
          break;
        }
      }
      expect(enteredPhase2).toBe(true);
      expect(sawTelegraph).toBe(true);

      // Contraataque ×3 con triggerDeflectorPulse() durante el telegraph activo
      const bossBeforeCounter = engineNoCounter.getSnapshot().jefeActivo!;
      const statsBefore = engineNoCounter.getSnapshot().stats;
      expect(engineNoCounter.triggerDeflectorPulse()).toBe(true);
      const bossAfterCounter = engineNoCounter.getSnapshot().jefeActivo!;
      expect(bossAfterCounter.sweepTelegraphRemaining).toBe(0);
      expect(bossBeforeCounter.hp - bossAfterCounter.hp).toBe(Math.round(statsBefore.danoCanon * 3));

      // Caso B: si no se usa Deflector durante los 1,2 s de telegraph, el rayo impacta al jugador
      const engineSweepHits = summonSectorBoss(new SpaceGameEngine(initSave));
      let telegraphActive = false;
      for (let i = 0; i < 200; i++) {
        engineSweepHits.step(0.1);
        const boss = engineSweepHits.getSnapshot().jefeActivo;
        if (boss && boss.phase === 2 && boss.sweepTelegraphRemaining > 0) {
          telegraphActive = true;
          break;
        }
      }
      expect(telegraphActive).toBe(true);

      const shieldBeforeSweep = engineSweepHits.getSnapshot().escudoActual;
      for (let i = 0; i < 13; i++) {
        engineSweepHits.step(0.1);
      }
      const afterSweep = engineSweepHits.getSnapshot();
      expect(afterSweep.jefeActivo?.sweepTelegraphRemaining).toBe(0);
      expect(afterSweep.escudoActual).toBeLessThan(shieldBeforeSweep);
    });
  });

  describe('H2.6 — 3 Formaciones de Flota y Nova Orbital (0–100%, 8× onda, 3× imán, 0,6× cámara lenta 2,0 s)', () => {
    it('H2.6: cambiarFormacionFlota y ciclarFormacionFlota alternan vanguardia/escolta/enjambre y aplican modificadores reales', () => {
      expect(FLEET_FORMATIONS.map((f) => f.key)).toEqual(['vanguardia', 'escolta', 'enjambre']);
      expect(getFormationModifiers('vanguardia')).toEqual({
        droneDamageMult: 1.2,
        droneFireRateMult: 1,
        shieldRegenMult: 1,
        orbitRadiusMult: 1,
      });
      expect(getFormationModifiers('escolta')).toEqual({
        droneDamageMult: 1,
        droneFireRateMult: 1,
        shieldRegenMult: 1.25,
        orbitRadiusMult: 0.78,
      });
      expect(getFormationModifiers('enjambre')).toEqual({
        droneDamageMult: 1,
        droneFireRateMult: 1.25,
        shieldRegenMult: 1,
        orbitRadiusMult: 1.22,
      });

      const save = createInitialSaveData();
      save.mejoras.dronApoyo = 1; // 12 daño base de dron, 1,0/s cadencia
      const engine = new SpaceGameEngine(save);

      // Inicia en vanguardia (+20% daño de drones -> round(12 * 1.2) = 14)
      expect(engine.getSnapshot().fleetFormation).toBe('vanguardia');
      expect(engine.cambiarFormacionFlota('vanguardia')).toBe(false);
      expect(engine.getSnapshot().stats.danoDron).toBe(14);
      const vanguardRegen = engine.getSnapshot().stats.regenFueraCombatePorSeg;

      // ciclarFormacionFlota -> escolta (+25% regen escudo)
      const second: FleetFormation = engine.ciclarFormacionFlota();
      expect(second).toBe('escolta');
      expect(engine.getSnapshot().fleetFormation).toBe('escolta');
      expect(engine.getSnapshot().stats.danoDron).toBe(12);
      expect(engine.getSnapshot().stats.regenFueraCombatePorSeg).toBeCloseTo(
        vanguardRegen * 1.25,
        5
      );

      // ciclarFormacionFlota -> enjambre (+25% cadencia de drones)
      const third = engine.ciclarFormacionFlota();
      expect(third).toBe('enjambre');
      expect(engine.getSnapshot().fleetFormation).toBe('enjambre');
      expect(engine.getSnapshot().stats.cadenciaDron).toBeCloseTo(1.25, 2);

      // ciclarFormacionFlota -> vuelve a vanguardia
      expect(engine.ciclarFormacionFlota()).toBe('vanguardia');
      expect(loadSaveData().data.fleetFormation).toBe('vanguardia');
    });

    it('H2.6: Nova Orbital carga de 0 a 100%, inflige onda 8×, imán ×3 y cámara lenta 0,6× durante 2,0 s', () => {
      const save = createInitialSaveData();
      save.planetasDesbloqueados = 4;
      save.mejoras.danoCanon = 4; // 30 daño base -> onda Nova = 240
      save.mejoras.cadencia = 10; // 7,0 disp/s para cargar rápidamente con bajas en S1
      save.mejoras.cascoEscudo = 20;
      const novaEngine = new SpaceGameEngine(save);

      expect(novaEngine.getSnapshot().novaCharge).toBe(0);
      expect(novaEngine.getSnapshot().novaActiveRemaining).toBe(0);
      expect(novaEngine.getRenderFrameState().timeScale).toBe(1);
      expect(novaEngine.activarNovaOrbital()).toBe(false);

      // Avanzar combate en S1 hasta alcanzar 100% de carga Nova
      for (let i = 0; i < 300; i++) {
        novaEngine.step(0.1);
        if (novaEngine.getSnapshot().novaCharge >= 100) break;
      }
      expect(novaEngine.getSnapshot().novaCharge).toBe(100);

      // Cambiar a Sector 4 (conserva novaCharge = 100 y todos los objetivos tienen > 2000 PV > 240 onda Nova)
      expect(novaEngine.selectPlanet(4)).toBe(true);
      const frameBefore = novaEngine.getRenderFrameState();
      const enemyBefore = frameBefore.targets.find(
        (t) => t.kind === 'enemigo' && t.hp > frameBefore.stats.danoCanon * 8
      );
      expect(enemyBefore).toBeDefined();
      const enemyId = enemyBefore!.id;
      const enemyHpBefore = enemyBefore!.hp;
      const expectedNovaWaveDmg = Math.round(frameBefore.stats.danoCanon * 8);

      expect(novaEngine.activarNovaOrbital()).toBe(true);

      const afterActivate = novaEngine.getSnapshot();
      const renderAfterActivate = novaEngine.getRenderFrameState();
      expect(afterActivate.novaCharge).toBe(0);
      expect(afterActivate.novaActiveRemaining).toBe(2.0);
      expect(renderAfterActivate.timeScale).toBe(0.6);

      const enemyAfter = renderAfterActivate.targets.find((t) => t.id === enemyId);
      expect(enemyAfter).toBeDefined();
      expect(enemyHpBefore - enemyAfter!.hp).toBe(expectedNovaWaveDmg);

      // worldDt = dt * 0.6 ralentiza el cooldown enemigo durante cámara lenta
      const enemyCooldownBefore = enemyAfter!.fireCooldown;
      novaEngine.step(0.1);

      const midRender = novaEngine.getRenderFrameState();
      expect(midRender.timeScale).toBe(0.6);
      expect(midRender.novaActiveRemaining).toBeCloseTo(1.9, 5);

      const enemyMid = midRender.targets.find((t) => t.id === enemyId);
      expect(enemyMid).toBeDefined();
      if (enemyCooldownBefore > 0.1) {
        expect(enemyCooldownBefore - enemyMid!.fireCooldown).toBeCloseTo(0.06, 5);
      }

      // Cambiar a S1 mientras Nova sigue activa y destruir 1 asteroide para comprobar imán ×3 en sus orbes
      expect(novaEngine.selectPlanet(1)).toBe(true);
      const ast = novaEngine
        .getRenderFrameState()
        .targets.find((t) => t.kind === 'asteroide');
      expect(ast).toBeDefined();
      novaEngine.handlePointerDown(ast!.x, ast!.y);
      let orbsAfterAst = novaEngine.getRenderFrameState().orbs;
      let extraSteps = 0;
      for (let i = 0; i < 8; i++) {
        novaEngine.step(0.1);
        extraSteps += 1;
        orbsAfterAst = novaEngine.getRenderFrameState().orbs;
        if (orbsAfterAst.length > 0) break;
      }
      expect(orbsAfterAst.length).toBeGreaterThan(0);
      for (const orb of orbsAfterAst) {
        expect(orb.magnetized).toBe(true);
      }

      // Completar los 2,0 s totales
      for (let i = 0; i < 20 - extraSteps; i++) {
        novaEngine.step(0.1);
      }
      expect(novaEngine.getSnapshot().novaActiveRemaining).toBe(0);
      expect(novaEngine.getRenderFrameState().timeScale).toBe(1);
    });
  });
});
