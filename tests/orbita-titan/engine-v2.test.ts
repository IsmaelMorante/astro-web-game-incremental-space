import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import { pickSectorMineralDrop } from '../../src/features/orbita-titan/game/entities';
import {
  canHyperspaceJump,
  getAutoRefinadoValue,
  getCannonDamage,
  getDroneDamage,
  getFireRate,
  getMagnetRadiusBonus,
  getMaxHull,
  getMaxShield,
  getMilestoneMultiplier,
  getMineralSellValue,
  getPrestigeCoreReward,
  getPrestigeNodeCost,
  getReactorLootMultiplier,
  getShipStats,
  getSingularityFragmentsEarned,
  getUpgradeCost,
  isAutoRefinadoUnlocked,
} from '../../src/features/orbita-titan/game/formulas';
import {
  exportSaveJson,
  loadSaveData,
  parseAndValidateSaveJson,
  persistSaveData,
  validateSaveData,
} from '../../src/features/orbita-titan/game/storage';
import {
  MINERALS,
  MINERAL_LIST,
  PLANETS,
  PLANET_LIST,
  PRESTIGE_NODES,
  PRESTIGE_NODE_LIST,
  STORAGE_KEY,
  UPGRADE_DEFINITIONS,
  createInitialMineralProtection,
  createInitialSaveData,
  type PlanetId,
  type UpgradeKey,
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

describe('Órbita Titán v2 — Hito 1 (progresión infinita, reactorIman, minerales, 6 sectores, prestigio y storage v2)', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('H1.1 — Mejoras exponenciales sin límite y hitos ×2,0 cada 10 niveles', () => {
    it('aplica costes exponenciales round(baseCost * growth^lv) con growth 1.18 y 1.16 sin tope', () => {
      const growthByKey: Record<UpgradeKey, number> = {
        danoCanon: 1.18,
        cadencia: 1.18,
        cascoEscudo: 1.16,
        dronApoyo: 1.18,
        reactorIman: 1.16,
      };

      for (const def of UPGRADE_DEFINITIONS) {
        expect(def.growth).toBe(growthByKey[def.key]);
        for (const lv of [0, 1, 9, 10, 25, 50, 100]) {
          expect(getUpgradeCost(def.key, lv)).toBe(Math.round(def.baseCost * Math.pow(def.growth, lv)));
        }
      }
    });

    it('aplica multiplicadores de hito ×2,0 exactos cada 10 niveles (10, 20, 30...) y permite comprar > nv. 20', () => {
      expect(getMilestoneMultiplier(0)).toBe(1);
      expect(getMilestoneMultiplier(9)).toBe(1);
      expect(getMilestoneMultiplier(10)).toBe(2);
      expect(getMilestoneMultiplier(19)).toBe(2);
      expect(getMilestoneMultiplier(20)).toBe(4);
      expect(getMilestoneMultiplier(30)).toBe(8);
      expect(getMilestoneMultiplier(40)).toBe(16);

      // Verificación exacta en fórmulas al cruzar hitos 10, 20 y 30
      expect(getCannonDamage(10, 0)).toBe((10 + 5 * 10) * 2);
      expect(getCannonDamage(20, 0)).toBe((10 + 5 * 20) * 4);
      expect(getCannonDamage(30, 0)).toBe((10 + 5 * 30) * 8);
      expect(getFireRate(10, 0)).toBe(Number(((1 + 0.25 * 10) * 2).toFixed(2)));
      expect(getFireRate(20, 0)).toBe(Number(((1 + 0.25 * 20) * 4).toFixed(2)));
      expect(getMaxHull(10, 0)).toBe((80 + 25 * 10) * 2);
      expect(getMaxShield(20, 0)).toBe((40 + 25 * 20) * 4);
      expect(getDroneDamage(10, 0)).toBe(12 * 10 * 2);
      expect(getDroneDamage(20, 0)).toBe(12 * 20 * 4);

      const initial = createInitialSaveData();
      initial.mejoras.danoCanon = 24;
      initial.creditos = 10_000_000;
      const engine = new SpaceGameEngine(initial);

      expect(engine.buyUpgrade('danoCanon', 5)).toBe(true);
      const snap = engine.getSnapshot();
      expect(snap.mejoras.danoCanon).toBe(29);
      expect(engine.buyUpgrade('danoCanon', 1)).toBe(true);
      expect(engine.getSnapshot().mejoras.danoCanon).toBe(30);
      expect(engine.getSnapshot().stats.danoCanon).toBe(getCannonDamage(30, 0));
    });
  });

  describe('H1.2 — reactorIman (+18 px/nv, +12 % valor/nv y Auto-Refinado en nv >= 5)', () => {
    it('escala radio magnético (+18 px/nv), multiplicador de botín (+12 %/nv + ×2 cada 10 nv) y desbloqueo en nv 5', () => {
      expect(getMagnetRadiusBonus(0)).toBe(0);
      expect(getMagnetRadiusBonus(1)).toBe(18);
      expect(getMagnetRadiusBonus(5)).toBe(90);

      expect(getReactorLootMultiplier(0)).toBeCloseTo(1.0, 6);
      expect(getReactorLootMultiplier(1)).toBeCloseTo(1.12, 6);
      expect(getReactorLootMultiplier(5)).toBeCloseTo(1.6, 6);
      expect(getReactorLootMultiplier(10)).toBeCloseTo(2.2 * 2, 6);

      expect(isAutoRefinadoUnlocked(4)).toBe(false);
      expect(isAutoRefinadoUnlocked(5)).toBe(true);

      // Bono +15 % de Auto-Refinado solo para minerales no protegidos y con nv >= 5
      expect(getAutoRefinadoValue(100, 4, false)).toBe(0);
      expect(getAutoRefinadoValue(100, 5, true)).toBe(0);
      expect(getAutoRefinadoValue(100, 5, false)).toBe(Math.round(100 * 1.15 * 1.6));

      const save = createInitialSaveData();
      save.mejoras.reactorIman = 5;
      const stats = getShipStats(save.mejoras, save.sobremarcha, save.flota);
      expect(stats.radioIman).toBe(165 + 18 * 5);
      expect(stats.multBotin).toBeCloseTo(1.6, 6);
      expect(stats.autoRefinadoActivo).toBe(true);
    });

    it('al recoger orbes con reactorIman >= 5 auto-refina minerales no protegidos (+15 %) y conserva protegidos', () => {
      // Caso 1: mineral común no protegido (titanio) con reactorIman = 5 -> se auto-vende con +15 %
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      const saveCommon = createInitialSaveData();
      saveCommon.mejoras.reactorIman = 5;
      saveCommon.mejoras.danoCanon = 25;
      const engineCommon = new SpaceGameEngine(saveCommon);

      const asteroid = engineCommon
        .getRenderFrameState()
        .targets.find((t) => t.kind === 'asteroide');
      expect(asteroid).toBeDefined();
      engineCommon.handlePointerDown(asteroid!.x, asteroid!.y);

      for (let i = 0; i < 60; i++) {
        const orbs = engineCommon.getRenderFrameState().orbs;
        if (orbs.length > 0) {
          engineCommon.setPointerPosition(orbs[0].x, orbs[0].y);
        }
        engineCommon.step(0.05);
      }

      const snapCommon = engineCommon.getSnapshot();
      // Asteroide suelta 2 orbes de mineral común (titanio, baseValue=14)
      expect(snapCommon.minerales.titanio).toBe(0);
      const perOrbBase = Math.max(1, Math.round(PLANETS[1].asteroideRecompensa / 2));
      const perOrbCredits = Math.max(1, Math.round(perOrbBase * snapCommon.stats.multBotin));
      const perOrbRefined = getAutoRefinadoValue(MINERALS.titanio.baseValue, 5, false);
      expect(snapCommon.creditos).toBeGreaterThanOrEqual((perOrbCredits + perOrbRefined) * 2);

      // Caso 2: mineral raro protegido por defecto (ferroNucleo) con reactorIman = 5 -> se guarda en inventario
      vi.spyOn(Math, 'random').mockReturnValue(0.05);
      const saveRare = createInitialSaveData();
      saveRare.mejoras.reactorIman = 5;
      saveRare.mejoras.danoCanon = 25;
      const engineRare = new SpaceGameEngine(saveRare);

      const asteroidRare = engineRare
        .getRenderFrameState()
        .targets.find((t) => t.kind === 'asteroide');
      expect(asteroidRare).toBeDefined();
      engineRare.handlePointerDown(asteroidRare!.x, asteroidRare!.y);

      for (let i = 0; i < 60; i++) {
        const orbs = engineRare.getRenderFrameState().orbs;
        if (orbs.length > 0) {
          engineRare.setPointerPosition(orbs[0].x, orbs[0].y);
        }
        engineRare.step(0.05);
      }

      const snapRare = engineRare.getSnapshot();
      expect(snapRare.proteccionMinerales.ferroNucleo).toBe(true);
      expect(snapRare.minerales.ferroNucleo).toBeGreaterThanOrEqual(2);
    });
  });

  describe('H1.3 — 16 minerales, venta manual (venderMineral) y toggleMineralProtection', () => {
    it('define exactamente 16 minerales (4 comunes compartidos + 6 raros + 6 épicos) y protección inicial correcta', () => {
      expect(MINERAL_LIST).toHaveLength(16);

      const commons = MINERAL_LIST.filter((m) => m.rarity === 'common');
      const rares = MINERAL_LIST.filter((m) => m.rarity === 'rare');
      const epics = MINERAL_LIST.filter((m) => m.rarity === 'epic');

      expect(commons).toHaveLength(4);
      expect(rares).toHaveLength(6);
      expect(epics).toHaveLength(6);
      expect(new Set(rares.map((m) => m.sectorId))).toEqual(new Set([1, 2, 3, 4, 5, 6]));
      expect(new Set(epics.map((m) => m.sectorId))).toEqual(new Set([1, 2, 3, 4, 5, 6]));

      const protection = createInitialMineralProtection();
      for (const m of commons) expect(protection[m.id]).toBe(false);
      for (const m of [...rares, ...epics]) expect(protection[m.id]).toBe(true);

      // pickSectorMineralDrop solo devuelve comunes compartidos o raro/épico del sector
      const commonIds = new Set(commons.map((m) => m.id));
      for (const sector of PLANET_LIST) {
        const allowed = new Set<string>([
          ...commonIds,
          sector.rareMineral,
          sector.epicMineral,
        ]);
        for (const roll of [0.001, 0.05, 0.5, 0.99]) {
          vi.spyOn(Math, 'random').mockReturnValue(roll);
          expect(allowed.has(pickSectorMineralDrop(sector.id, 'asteroide'))).toBe(true);
          expect(allowed.has(pickSectorMineralDrop(sector.id, 'jefe'))).toBe(true);
        }
      }
    });

    it('venderMineral vende cantidades parciales o totales sin bono Auto-Refinado y toggleMineralProtection alterna protección', () => {
      const save = createInitialSaveData();
      save.mejoras.reactorIman = 5;
      save.minerales.ferroNucleo = 5;
      save.minerales.hierro = 3;

      const engine = new SpaceGameEngine(save);
      const unitRare = getMineralSellValue('ferroNucleo', 5, false);
      expect(unitRare).toBe(Math.round(MINERALS.ferroNucleo.baseValue * getReactorLootMultiplier(5)));

      // Venta parcial (2 de 5)
      expect(engine.venderMineral('ferroNucleo', 2)).toBe(unitRare * 2);
      expect(engine.getSnapshot().minerales.ferroNucleo).toBe(3);
      expect(engine.getSnapshot().creditos).toBe(unitRare * 2);

      // Venta total omitiendo amount (los 3 restantes)
      expect(engine.venderMineral('ferroNucleo')).toBe(unitRare * 3);
      expect(engine.getSnapshot().minerales.ferroNucleo).toBe(0);
      expect(engine.getSnapshot().creditos).toBe(unitRare * 5);

      // Venta de mineral vacío o cantidad inválida devuelve 0
      expect(engine.venderMineral('ferroNucleo')).toBe(0);
      expect(engine.venderMineral('hierro', 0)).toBe(0);

      // Toggle protección persiste en memoria y localStorage
      expect(engine.getSnapshot().proteccionMinerales.hierro).toBe(false);
      expect(engine.toggleMineralProtection('hierro')).toBe(true);
      expect(engine.getSnapshot().proteccionMinerales.hierro).toBe(true);
      expect(engine.toggleMineralProtection('ferroNucleo')).toBe(false);
      expect(engine.getSnapshot().proteccionMinerales.ferroNucleo).toBe(false);
      expect(loadSaveData().data.proteccionMinerales.hierro).toBe(true);
      expect(loadSaveData().data.proteccionMinerales.ferroNucleo).toBe(false);
    });
  });

  describe('H1.4 — 6 sectores (1..6), umbralJefe = 20 + 5 * (s - 1) e invocarJefe()', () => {
    it('configura 6 sectores con umbralJefe = 20 + 5 * (s - 1) y compuerta manual en invocarJefe()', () => {
      expect(PLANET_LIST).toHaveLength(6);
      const sectorIds: readonly PlanetId[] = [1, 2, 3, 4, 5, 6];
      for (const s of sectorIds) {
        expect(PLANETS[s].umbralJefe).toBe(20 + 5 * (s - 1));
      }

      const save = createInitialSaveData();
      save.planetaActual = 3;
      save.planetasDesbloqueados = 3;
      save.objetivosPorPlaneta[3] = PLANETS[3].umbralJefe - 1; // 29 < 30

      const blockedEngine = new SpaceGameEngine(save);
      expect(blockedEngine.invocarJefe()).toBe(false);
      expect(blockedEngine.getSnapshot().jefeActivo).toBeNull();

      save.objetivosPorPlaneta[3] = PLANETS[3].umbralJefe; // 30 >= 30
      const readyEngine = new SpaceGameEngine(save);
      expect(readyEngine.invocarJefe()).toBe(true);
      expect(readyEngine.getSnapshot().jefeActivo?.nombre).toBe(PLANETS[3].jefeNombre);

      // No permite invocar un segundo jefe simultáneo
      expect(readyEngine.invocarJefe()).toBe(false);

      // No permite invocar jefe de sector estando en Anomalía Infinita
      save.anomaliaDesbloqueada = true;
      const anomEngine = new SpaceGameEngine(save);
      expect(anomEngine.toggleAnomaly()).toBe(true);
      expect(anomEngine.invocarJefe()).toBe(false);
    });

    it('derrotar al jefe del Sector 4 desbloquea Sector 5 (Salto) y derrotar al del Sector 6 desbloquea Anomalía y Victoria', () => {
      // Sector 4 -> Sector 5
      const s4Save = createInitialSaveData();
      s4Save.planetaActual = 4;
      s4Save.planetasDesbloqueados = 4;
      s4Save.objetivosPorPlaneta[4] = PLANETS[4].umbralJefe;
      s4Save.mejoras.danoCanon = 40;
      s4Save.prestigioNivel = 20;

      const s4Engine = new SpaceGameEngine(s4Save);
      expect(s4Engine.invocarJefe()).toBe(true);
      const boss4 = s4Engine.getRenderFrameState().targets.find((t) => t.kind === 'jefe');
      expect(boss4).toBeDefined();
      s4Engine.handlePointerDown(boss4!.x, boss4!.y);
      for (let i = 0; i < 30; i++) {
        s4Engine.step(0.05);
        if (s4Engine.getSnapshot().planetasDesbloqueados === 5) break;
      }
      expect(s4Engine.getSnapshot().planetasDesbloqueados).toBe(5);
      expect(canHyperspaceJump(s4Engine.getSnapshot().planetasDesbloqueados)).toBe(true);

      // Sector 6 -> Anomalía + onVictory
      const onVictory = vi.fn();
      const s6Save = createInitialSaveData();
      s6Save.planetaActual = 6;
      s6Save.planetasDesbloqueados = 6;
      s6Save.objetivosPorPlaneta[6] = PLANETS[6].umbralJefe;
      s6Save.mejoras.danoCanon = 40;
      s6Save.sobremarcha.danoCanon = 40;
      s6Save.prestigioNivel = 50;

      const s6Engine = new SpaceGameEngine(s6Save, { onVictory });
      expect(s6Engine.invocarJefe()).toBe(true);
      const boss6 = s6Engine.getRenderFrameState().targets.find((t) => t.kind === 'jefe');
      expect(boss6).toBeDefined();
      s6Engine.handlePointerDown(boss6!.x, boss6!.y);
      for (let i = 0; i < 30; i++) {
        s6Engine.step(0.05);
        if (onVictory.mock.calls.length > 0) break;
      }
      expect(onVictory).toHaveBeenCalledTimes(1);
      expect(s6Engine.getSnapshot().anomaliaDesbloqueada).toBe(true);
    });
  });

  describe('H1.5 — Prestigio v2 (saltoHiperespacial, FS y comprarNodoPrestigio)', () => {
    it('calcula FS correctamente y ejecuta saltoHiperespacial() solo tras superar el jefe de Sector 4', () => {
      expect(canHyperspaceJump(4)).toBe(false);
      expect(canHyperspaceJump(5)).toBe(true);
      expect(canHyperspaceJump(6)).toBe(true);

      const objetivos = { 1: 20, 2: 25, 3: 30, 4: 45, 5: 15, 6: 0 };
      expect(getSingularityFragmentsEarned(4, objetivos, 1_000_000)).toBe(0);
      // Sector 5 desbloqueado: base 3 + killBonus floor((45+15)/30)=2 + creditBonus floor(log10(100000))-3 = 5-3 = 2 -> 7 FS
      expect(getSingularityFragmentsEarned(5, objetivos, 100_000)).toBe(7);
      // Sector 6 desbloqueado: base 3 + 4 = 7 + 2 + 2 = 11 FS
      expect(getSingularityFragmentsEarned(6, objetivos, 100_000)).toBe(11);

      const lockedSave = createInitialSaveData();
      lockedSave.planetasDesbloqueados = 4;
      expect(new SpaceGameEngine(lockedSave).saltoHiperespacial()).toBe(false);

      const readySave = createInitialSaveData();
      readySave.planetasDesbloqueados = 5;
      readySave.planetaActual = 5;
      readySave.objetivosPorPlaneta = { ...objetivos };
      readySave.creditos = 50_000;
      readySave.nucleos = 4;
      readySave.mejoras.danoCanon = 18;
      readySave.minerales.hierro = 12;
      readySave.proteccionMinerales.hierro = true;
      readySave.tecnologia.imanCuantico = true;
      readySave.prestigeNodes.acelerador = 2;
      readySave.estadisticas.creditosTotalesGanados = 100_000;
      readySave.estadisticas.nucleosTotalesGanados = 6;
      readySave.maxOleadaAnomalia = 6;

      const engine = new SpaceGameEngine(readySave);
      const expectedFs = getSingularityFragmentsEarned(5, objetivos, 100_000);
      const expectedCores = getPrestigeCoreReward(0, 6);

      expect(engine.saltoHiperespacial()).toBe(true);
      const after = engine.getSnapshot();
      expect(after.prestigioNivel).toBe(1);
      expect(after.fragmentosSingularidad).toBe(expectedFs);
      expect(after.nucleos).toBe(4 + expectedCores);
      expect(after.planetaActual).toBe(1);
      expect(after.planetasDesbloqueados).toBe(1);
      expect(after.creditos).toBe(0);
      expect(after.mejoras.danoCanon).toBe(0);
      expect(after.minerales.hierro).toBe(0);
      expect(after.proteccionMinerales.hierro).toBe(true);
      expect(after.tecnologia.imanCuantico).toBe(true);
      expect(after.prestigeNodes.acelerador).toBe(2);
    });

    it('comprarNodoPrestigio descuenta FS, respeta maxLevel y aplica bonificaciones en ShipStats', () => {
      const save = createInitialSaveData();
      save.fragmentosSingularidad = 20;
      save.flota.caza = 1;
      save.mejoras.danoCanon = 5; // base crit 20%

      const engine = new SpaceGameEngine(save);
      const beforeStats = engine.getSnapshot().stats;

      // ecoFlota nv 0 -> 1 (coste 1 FS): +25 % dpsFlota
      const ecoCost0 = getPrestigeNodeCost('ecoFlota', 0)!;
      expect(ecoCost0).toBe(PRESTIGE_NODES.ecoFlota.baseCost);
      expect(engine.comprarNodoPrestigio('ecoFlota')).toBe(true);
      expect(engine.getSnapshot().prestigeNodes.ecoFlota).toBe(1);
      expect(engine.getSnapshot().fragmentosSingularidad).toBe(20 - ecoCost0);
      expect(engine.getSnapshot().stats.dpsFlota).toBeCloseTo(beforeStats.dpsFlota * 1.25, 4);

      // capacitorDoble nv 0 -> 1: +20 % escudoMax y suma diferencial a escudoActual
      expect(engine.comprarNodoPrestigio('capacitorDoble')).toBe(true);
      expect(engine.getSnapshot().stats.escudoMax).toBe(Math.round(40 * 1.2));
      expect(engine.getSnapshot().escudoActual).toBe(Math.round(40 * 1.2));

      // resonanciaCritica nv 0 -> 1: +5 % probCritico, +25 % multCritico
      expect(engine.comprarNodoPrestigio('resonanciaCritica')).toBe(true);
      expect(engine.getSnapshot().stats.probCritico).toBeCloseTo(0.25, 6);
      expect(engine.getSnapshot().stats.multCritico).toBeCloseTo(1.85, 6);

      // acelerador nv 0 -> 1: +15 % cadencia, +15 % multBotin
      expect(engine.comprarNodoPrestigio('acelerador')).toBe(true);
      expect(engine.getSnapshot().stats.cadencia).toBeCloseTo(1.15, 6);
      expect(engine.getSnapshot().stats.multBotin).toBeCloseTo(1.15, 6);

      // Sin FS suficientes falla
      const poorSave = createInitialSaveData();
      poorSave.fragmentosSingularidad = 0;
      expect(new SpaceGameEngine(poorSave).comprarNodoPrestigio('ecoFlota')).toBe(false);

      // En maxLevel devuelve cost null y comprarNodoPrestigio devuelve false
      const maxedSave = createInitialSaveData();
      maxedSave.fragmentosSingularidad = 9999;
      for (const node of PRESTIGE_NODE_LIST) {
        maxedSave.prestigeNodes[node.id] = node.maxLevel;
        expect(getPrestigeNodeCost(node.id, node.maxLevel)).toBeNull();
      }
      const maxedEngine = new SpaceGameEngine(maxedSave);
      expect(maxedEngine.comprarNodoPrestigio('ecoFlota')).toBe(false);
    });
  });

  describe('H1.6 — storage.ts v2 (astro-incremental-save-v2, ignora v1 y recupera corrupción)', () => {
    it('usa clave astro-incremental-save-v2, ignora saves v1 y cae a estado por defecto ante corrupción', () => {
      expect(STORAGE_KEY).toBe('astro-incremental-save-v2');

      // Ignora saves guardados únicamente bajo astro-incremental-save-v1
      storage.setItem(
        'astro-incremental-save-v1',
        JSON.stringify({ version: 1, creditos: 99999 })
      );
      const fromV1Only = loadSaveData();
      expect(fromV1Only.hasExistingSave).toBe(false);
      expect(fromV1Only.data).toEqual(createInitialSaveData());

      // Rechaza payload v1 incluso si estuviera en la clave v2
      storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, creditos: 99999 }));
      expect(loadSaveData().hasExistingSave).toBe(false);
      expect(validateSaveData({ ...createInitialSaveData(), version: 1 })).toBeNull();

      // Recupera ante JSON corrupto
      storage.setItem(STORAGE_KEY, '{broken_json');
      const fromCorrupt = loadSaveData();
      expect(fromCorrupt.hasExistingSave).toBe(false);
      expect(fromCorrupt.data).toEqual(createInitialSaveData());

      // Round-trip válido v2
      const v2 = createInitialSaveData();
      v2.fragmentosSingularidad = 9;
      v2.minerales.singularidad = 2;
      persistSaveData(v2);
      const loaded = loadSaveData();
      expect(loaded.hasExistingSave).toBe(true);
      expect(loaded.data).toEqual(v2);
      expect(parseAndValidateSaveJson(exportSaveJson(v2))).toEqual(v2);
    });
  });
});
