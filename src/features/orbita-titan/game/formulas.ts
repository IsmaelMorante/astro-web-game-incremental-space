import {
  CONSUMABLE_DEFINITIONS,
  FLEET_DEFINITIONS,
  MINERALS,
  PLANETS,
  PRESTIGE_NODES,
  SECTOR_MASTERY_THRESHOLDS,
  SHIELD_COMBAT_REGEN_RATE_PER_SEC,
  SHIELD_REGEN_RATE_PER_SEC,
  SHIP_X,
  SHIP_Y,
  UPGRADE_DEFINITIONS,
  type CombatTarget,
  type ConsumableKey,
  type FleetFormation,
  type FleetShipKey,
  type FlotaState,
  type MejorasState,
  type MineralId,
  type OverdriveKey,
  type PlanetConfig,
  type PlanetId,
  type PrestigeNodeId,
  type RandomEventKey,
  type SectorMasteryMap,
  type ShipStats,
  type SkillNodeId,
  type SobremarchaState,
  type StationTier,
  type TalentKey,
  type TargetKind,
  type TechNodeKey,
  type UpgradeBuyAmount,
  type UpgradeKey,
} from './types';

export interface SkillTreeBonuses {
  cannonDamageMult: number;
  fireRateMult: number;
  critChanceBonus: number;
  critDamageBonus: number;
  manualPulseMult: number;
  hullMult: number;
  shieldMult: number;
  shieldRegenMult: number;
  damageReductionBonus: number;
  droneDamageMult: number;
  droneFireRateMult: number;
  fleetDamageMult: number;
  magnetBonusPx: number;
  lootMult: number;
  rareEpicDropMult: number;
}

const SKILL_BONUS_TABLE: Record<SkillNodeId, Partial<SkillTreeBonuses>> = {
  arm_t1_calibre: { cannonDamageMult: 0.15 },
  arm_t2_cadencia: { fireRateMult: 0.12 },
  arm_t3_critico: { critChanceBonus: 0.06 },
  arm_t4_plasma: { cannonDamageMult: 0.2, critDamageBonus: 0.2 },
  arm_t5_pulso: { fireRateMult: 0.15, manualPulseMult: 0.25 },
  arm_t6_keystone: { cannonDamageMult: 0.35, critChanceBonus: 0.08 },
  def_t1_blindaje: { hullMult: 0.2 },
  def_t2_condensador: { shieldMult: 0.2 },
  def_t3_regenerador: { shieldRegenMult: 0.25 },
  def_t4_absorcion: { damageReductionBonus: 0.06 },
  def_t5_aegis: { shieldMult: 0.3, shieldRegenMult: 0.2 },
  def_t6_keystone: { hullMult: 0.4, shieldMult: 0.4, damageReductionBonus: 0.08 },
  flo_t1_drones: { droneDamageMult: 0.18 },
  flo_t2_escolta: { fleetDamageMult: 0.18 },
  flo_t3_sincronia: { droneFireRateMult: 0.15 },
  flo_t4_artilleria: { droneDamageMult: 0.25, fleetDamageMult: 0.25 },
  flo_t5_enlace: { fleetDamageMult: 0.3 },
  flo_t6_keystone: { droneDamageMult: 0.45, fleetDamageMult: 0.45 },
  min_t1_iman: { magnetBonusPx: 35 },
  min_t2_extraccion: { lootMult: 0.15 },
  min_t3_prospeccion: { rareEpicDropMult: 0.15 },
  min_t4_refineria: { lootMult: 0.2 },
  min_t5_vortice: { magnetBonusPx: 65, rareEpicDropMult: 0.2 },
  min_t6_keystone: { lootMult: 0.35, rareEpicDropMult: 0.25 },
};

export function getSkillTreeBonuses(
  skillNodes?: Partial<Record<SkillNodeId, boolean>>
): SkillTreeBonuses {
  const result: SkillTreeBonuses = {
    cannonDamageMult: 1,
    fireRateMult: 1,
    critChanceBonus: 0,
    critDamageBonus: 0,
    manualPulseMult: 1,
    hullMult: 1,
    shieldMult: 1,
    shieldRegenMult: 1,
    damageReductionBonus: 0,
    droneDamageMult: 1,
    droneFireRateMult: 1,
    fleetDamageMult: 1,
    magnetBonusPx: 0,
    lootMult: 1,
    rareEpicDropMult: 1,
  };
  if (!skillNodes) return result;

  for (const [id, unlocked] of Object.entries(skillNodes) as [SkillNodeId, boolean | undefined][]) {
    if (!unlocked) continue;
    const bonus = SKILL_BONUS_TABLE[id];
    if (!bonus) continue;
    for (const [field, val] of Object.entries(bonus) as [keyof SkillTreeBonuses, number][]) {
      result[field] += val;
    }
  }
  return result;
}

export function getTotalCoreUpgradeLevel(mejoras: MejorasState): number {
  return (
    mejoras.danoCanon +
    mejoras.cadencia +
    mejoras.cascoEscudo +
    mejoras.dronApoyo +
    mejoras.reactorIman
  );
}

export function getStationTier(mejoras: MejorasState, prestigioNivel = 0): StationTier {
  if (prestigioNivel >= 1) return 5;
  const total = getTotalCoreUpgradeLevel(mejoras);
  if (total >= 140) return 5;
  if (total >= 90) return 4;
  if (total >= 50) return 3;
  if (total >= 20) return 2;
  return 1;
}

export function getSectorMasteryRank(kills: number): number {
  let rank = 1;
  for (let i = 0; i < SECTOR_MASTERY_THRESHOLDS.length; i++) {
    if (kills >= SECTOR_MASTERY_THRESHOLDS[i]) {
      rank = i + 1;
    }
  }
  return Math.min(5, rank);
}

export function getSectorMasteryBonuses(
  sectorMastery?: SectorMasteryMap,
  currentSector?: PlanetId
): { rareEpicDropMult: number; damageMult: number; lootMult: number } {
  if (!sectorMastery) {
    return { rareEpicDropMult: 1, damageMult: 1, lootMult: 1 };
  }
  const currentRank = currentSector ? Math.max(1, sectorMastery[currentSector]?.rank ?? 1) : 1;
  const maxRankCount = Object.values(sectorMastery).filter((m) => m.rank >= 5).length;
  const globalBonus = maxRankCount > 0 ? 0.15 : 0;

  return {
    rareEpicDropMult: 1 + (currentRank - 1) * 0.15,
    damageMult: 1 + (currentRank - 1) * 0.1 + globalBonus,
    lootMult: 1 + (currentRank - 1) * 0.1 + globalBonus,
  };
}

export interface PrestigeNodeMultipliers {
  fleetDamageMult: number;
  shieldCapAndRegenMult: number;
  critChanceBonus: number;
  critDamageBonus: number;
  fireRateMult: number;
  lootMult: number;
}

export function getMilestoneMultiplier(level: number): number {
  const safeLevel = Math.max(0, Math.floor(level));
  return Math.pow(2, Math.floor(safeLevel / 10));
}

export function getPrestigeDamageMultiplier(prestigioNivel: number): number {
  return 1 + prestigioNivel * 0.5;
}

export function getPrestigeLootMultiplier(prestigioNivel: number): number {
  return 1 + prestigioNivel * 0.4;
}

export function getPrestigeCoreReward(prestigioNivel: number, maxOleadaAnomalia = 0): number {
  return 2 + Math.floor(prestigioNivel / 2) + (maxOleadaAnomalia >= 6 ? 1 : 0);
}

export function canHyperspaceJump(planetasDesbloqueados: PlanetId): boolean {
  return planetasDesbloqueados >= 5;
}

export function getSingularityFragmentsEarned(
  planetasDesbloqueados: PlanetId,
  objetivosPorPlaneta: Record<PlanetId, number>,
  totalCreditsEarned = 0
): number {
  if (!canHyperspaceJump(planetasDesbloqueados)) return 0;
  const sectorBase = 3 + (planetasDesbloqueados - 5) * 4;
  const lateKills =
    (objetivosPorPlaneta[4] || 0) +
    (objetivosPorPlaneta[5] || 0) +
    (objetivosPorPlaneta[6] || 0);
  const killBonus = Math.floor(lateKills / 30);
  const creditBonus =
    totalCreditsEarned >= 10000 ? Math.max(0, Math.floor(Math.log10(totalCreditsEarned)) - 3) : 0;
  return Math.max(1, sectorBase + killBonus + creditBonus);
}

export function getPrestigeNodeCost(id: PrestigeNodeId, currentLevel: number): number | null {
  const def = PRESTIGE_NODES[id];
  if (!def || currentLevel >= def.maxLevel) return null;
  return Math.round(def.baseCost * Math.pow(def.costGrowth, Math.max(0, currentLevel)));
}

export function getPrestigeNodeMultipliers(
  prestigeNodes?: Partial<Record<PrestigeNodeId, number>>
): PrestigeNodeMultipliers {
  const eco = prestigeNodes?.ecoFlota ?? 0;
  const cap = prestigeNodes?.capacitorDoble ?? 0;
  const crit = prestigeNodes?.resonanciaCritica ?? 0;
  const accel = prestigeNodes?.acelerador ?? 0;

  return {
    fleetDamageMult: 1 + eco * 0.25,
    shieldCapAndRegenMult: 1 + cap * 0.2,
    critChanceBonus: crit * 0.05,
    critDamageBonus: crit * 0.25,
    fireRateMult: 1 + accel * 0.15,
    lootMult: 1 + accel * 0.15,
  };
}

export function getSectorConfig(planetId: PlanetId): PlanetConfig {
  return PLANETS[planetId];
}

export function getSectorHpMultiplier(planetId: PlanetId): number {
  return PLANETS[planetId].hpMultiplier;
}

export function getSectorCreditMultiplier(planetId: PlanetId): number {
  return PLANETS[planetId].creditMultiplier;
}

export function getSectorBossThreshold(planetId: PlanetId): number {
  return PLANETS[planetId].umbralJefe;
}

export function getSectorTargetHp(planetId: PlanetId, kind: TargetKind): number {
  const sector = PLANETS[planetId];
  if (kind === 'jefe') return sector.jefePv;
  if (kind === 'enemigo') return sector.enemigoPv;
  return sector.asteroidePv;
}

export function getSectorTargetReward(planetId: PlanetId, kind: TargetKind): number {
  const sector = PLANETS[planetId];
  if (kind === 'jefe') return sector.jefeRecompensa;
  if (kind === 'enemigo') return sector.enemigoRecompensa;
  return sector.asteroideRecompensa;
}

export function getXpForNextRank(rango: number): number {
  return Math.round(45 + (rango - 1) * 32 + Math.pow(rango - 1, 1.35) * 10);
}

export function getCannonDamage(nivel: number, overdrive = 0): number {
  const base = 10 + 5 * nivel + 12 * overdrive;
  return Math.round(base * getMilestoneMultiplier(nivel));
}

export function getCannonProjectileCount(nivel: number): number {
  if (nivel >= 20) return 3;
  if (nivel >= 10) return 2;
  return 1;
}

export function getCritChance(
  danoNivel: number,
  matrizCriticaCount = 0,
  resonanciaCriticaLevel = 0
): number {
  const base = danoNivel >= 5 ? 0.2 : 0;
  return Math.min(0.85, base + matrizCriticaCount * 0.08 + resonanciaCriticaLevel * 0.05);
}

export function getCritMultiplier(
  matrizCriticaCount = 0,
  resonanciaCriticaLevel = 0
): number {
  return 1.6 + matrizCriticaCount * 0.25 + resonanciaCriticaLevel * 0.25;
}

export function getFireRate(
  nivel: number,
  overdrive = 0,
  turboCount = 0,
  aceleradorLevel = 0
): number {
  const base = 1.0 + 0.25 * nivel + 0.3 * overdrive;
  const mult = (1 + turboCount * 0.15 + aceleradorLevel * 0.15) * getMilestoneMultiplier(nivel);
  return Number((base * mult).toFixed(2));
}

export function getMaxHull(nivel: number, overdrive = 0): number {
  const base = 80 + 25 * nivel + 45 * overdrive;
  return Math.round(base * getMilestoneMultiplier(nivel));
}

export function getMaxShield(
  nivel: number,
  overdrive = 0,
  escudoTalentCount = 0,
  capacitorDobleLevel = 0
): number {
  const base = 40 + 25 * nivel + 35 * overdrive;
  const mult =
    (1 + escudoTalentCount * 0.2 + capacitorDobleLevel * 0.2) * getMilestoneMultiplier(nivel);
  return Math.round(base * mult);
}

export function getDamageReduction(cascoNivel: number): number {
  return cascoNivel >= 5 ? 0.15 : 0;
}

export function getCombatShieldRegenMultiplier(cascoNivel: number): number {
  return cascoNivel >= 10 ? 2 : 1;
}

export function getMagnetRadiusBonus(reactorImanLevel: number, overdrive = 0): number {
  return (reactorImanLevel + overdrive) * 18;
}

export function getReactorLootMultiplier(reactorImanLevel: number, overdrive = 0): number {
  const linearMult = 1 + (reactorImanLevel + overdrive) * 0.12;
  return linearMult * getMilestoneMultiplier(reactorImanLevel);
}

export function isAutoRefinadoUnlocked(reactorImanLevel: number): boolean {
  return reactorImanLevel >= 5;
}

export function getAutoRefinadoValue(
  baseValue: number,
  reactorImanLevel: number,
  isProtected: boolean
): number {
  if (isProtected || !isAutoRefinadoUnlocked(reactorImanLevel)) return 0;
  return Math.round(baseValue * 1.15 * getReactorLootMultiplier(reactorImanLevel));
}

export function getMineralSellValue(
  mineralId: MineralId,
  reactorImanLevel: number,
  autoRefined = false
): number {
  const def = MINERALS[mineralId];
  const bonus = autoRefined ? 1.15 : 1;
  return Math.round(def.baseValue * bonus * getReactorLootMultiplier(reactorImanLevel));
}

export function getDroneDamage(nivel: number, overdrive = 0): number {
  if (nivel <= 0) return 0;
  return Math.round((12 * nivel + 24 * overdrive) * getMilestoneMultiplier(nivel));
}

export function getDroneCount(nivel: number): number {
  if (nivel <= 0) return 0;
  if (nivel >= 10) return 3;
  if (nivel >= 5) return 2;
  return 1;
}

export function getDroneFireRate(nivel: number): number {
  if (nivel <= 0) return 0;
  if (nivel >= 10) return 1.6;
  if (nivel >= 5) return 1.4;
  return 1.0;
}

export function getFleetDamageMultiplier(
  tecnologia?: Record<TechNodeKey, boolean>,
  talentos?: Record<TalentKey, number>,
  prestigioNivel = 0,
  sobrecargaActiva = false,
  prestigeNodes?: Partial<Record<PrestigeNodeId, number>>,
  skillNodes?: Partial<Record<SkillNodeId, boolean>>,
  sectorMastery?: SectorMasteryMap,
  currentSector?: PlanetId
): number {
  const maestriaFlotaCount = talentos?.maestriaFlota || 0;
  const prestigeNodeMults = getPrestigeNodeMultipliers(prestigeNodes);
  const skillBonuses = getSkillTreeBonuses(skillNodes);
  const masteryBonuses = getSectorMasteryBonuses(sectorMastery, currentSector);
  return (
    (1 + maestriaFlotaCount * 0.22) *
    (tecnologia?.sobrecargaFlota ? 1.35 : 1) *
    getPrestigeDamageMultiplier(prestigioNivel) *
    prestigeNodeMults.fleetDamageMult *
    skillBonuses.fleetDamageMult *
    masteryBonuses.damageMult *
    (sobrecargaActiva ? 1.5 : 1)
  );
}

export function getFleetDps(flota: FlotaState, fleetMult = 1): number {
  let total = 0;
  for (const def of FLEET_DEFINITIONS) {
    const count = flota[def.key] || 0;
    total += count * def.danoBase * fleetMult * def.cadencia;
  }
  return total;
}

export function getFleetShipCost(key: FleetShipKey, ownedCount: number): number {
  const def = FLEET_DEFINITIONS.find((f) => f.key === key);
  if (!def) return 999999;
  return Math.round(def.baseCoste * Math.pow(def.multiplicadorCoste, ownedCount));
}

export function getBulkFleetPreview(
  key: FleetShipKey,
  ownedCount: number,
  amount: UpgradeBuyAmount,
  credits: number
): { count: number; totalCost: number } {
  const singleCost = getFleetShipCost(key, ownedCount);
  if (amount === 1) {
    return { count: 1, totalCost: singleCost };
  }
  const maxSteps = amount === 'max' ? 25 : amount;
  let totalCost = 0;
  let count = 0;
  for (let i = 0; i < maxSteps; i++) {
    const stepCost = getFleetShipCost(key, ownedCount + count);
    if (amount === 'max' && count > 0 && totalCost + stepCost > credits) break;
    if (amount === 'max' && count === 0 && stepCost > credits) {
      return { count: 1, totalCost: stepCost };
    }
    totalCost += stepCost;
    count += 1;
  }
  return { count: Math.max(1, count), totalCost };
}

export function getConsumableCost(key: ConsumableKey, planetId: PlanetId): number {
  const def = CONSUMABLE_DEFINITIONS.find((c) => c.key === key);
  if (!def) return 999999;
  return Math.round(def.baseCoste * (1 + (planetId - 1) * 0.45));
}

export function getFormationModifiers(formation?: FleetFormation): {
  droneDamageMult: number;
  droneFireRateMult: number;
  shieldRegenMult: number;
  orbitRadiusMult: number;
} {
  if (formation === 'vanguardia') {
    return { droneDamageMult: 1.2, droneFireRateMult: 1, shieldRegenMult: 1, orbitRadiusMult: 1 };
  }
  if (formation === 'escolta') {
    return { droneDamageMult: 1, droneFireRateMult: 1, shieldRegenMult: 1.25, orbitRadiusMult: 0.78 };
  }
  if (formation === 'enjambre') {
    return { droneDamageMult: 1, droneFireRateMult: 1.25, shieldRegenMult: 1, orbitRadiusMult: 1.22 };
  }
  return { droneDamageMult: 1, droneFireRateMult: 1, shieldRegenMult: 1, orbitRadiusMult: 1 };
}

export function getShipStats(
  mejoras: MejorasState,
  sobremarcha: SobremarchaState,
  flota: FlotaState,
  sobrecargaActiva = false,
  tecnologia?: Record<TechNodeKey, boolean>,
  talentos?: Record<TalentKey, number>,
  prestigioNivel = 0,
  activeEvent: RandomEventKey | null = null,
  prestigeNodes?: Partial<Record<PrestigeNodeId, number>>,
  skillNodes?: Partial<Record<SkillNodeId, boolean>>,
  sectorMastery?: SectorMasteryMap,
  currentSector?: PlanetId,
  fleetFormation?: FleetFormation
): ShipStats {
  const calibreCount = talentos?.calibrePesado || 0;
  const turboCount = talentos?.turborefrigeracion || 0;
  const imanCount = talentos?.imanHiperespacial || 0;
  const matrizCount = talentos?.matrizCritica || 0;
  const escudoTalentCount = talentos?.escudoRegenerativo || 0;

  const pMults = getPrestigeNodeMultipliers(prestigeNodes);
  const skillBonuses = getSkillTreeBonuses(skillNodes);
  const masteryBonuses = getSectorMasteryBonuses(sectorMastery, currentSector);
  const formationMods = getFormationModifiers(fleetFormation);
  const prestigeDmg = getPrestigeDamageMultiplier(prestigioNivel);
  const prestigeLoot = getPrestigeLootMultiplier(prestigioNivel) * pMults.lootMult;
  const sobrecargaMult = sobrecargaActiva ? 1.5 : 1;

  const danoCanon = Math.round(
    getCannonDamage(mejoras.danoCanon, sobremarcha.danoCanon) *
      (1 + calibreCount * 0.18) *
      prestigeDmg *
      skillBonuses.cannonDamageMult *
      masteryBonuses.damageMult *
      sobrecargaMult
  );
  const proyectilesPorDisparo = getCannonProjectileCount(mejoras.danoCanon);
  const eventFireMult = activeEvent === 'frenesiCuantico' ? 1.45 : 1;
  const cadencia = Number(
    (
      getFireRate(
        mejoras.cadencia,
        sobremarcha.cadencia,
        turboCount,
        prestigeNodes?.acelerador ?? 0
      ) *
      skillBonuses.fireRateMult *
      eventFireMult
    ).toFixed(2)
  );
  const eventCritBonus = activeEvent === 'frenesiCuantico' ? 0.25 : 0;
  const probCritico = Math.min(
    0.95,
    getCritChance(mejoras.danoCanon, matrizCount, prestigeNodes?.resonanciaCritica ?? 0) +
      skillBonuses.critChanceBonus +
      eventCritBonus
  );
  const multCritico =
    getCritMultiplier(matrizCount, prestigeNodes?.resonanciaCritica ?? 0) +
    skillBonuses.critDamageBonus;
  const reduccionDano = Math.min(
    0.55,
    getDamageReduction(mejoras.cascoEscudo) + skillBonuses.damageReductionBonus
  );
  const cascoMax = Math.round(
    getMaxHull(mejoras.cascoEscudo, sobremarcha.cascoEscudo) * skillBonuses.hullMult
  );
  const escudoMax = Math.round(
    getMaxShield(
      mejoras.cascoEscudo,
      sobremarcha.cascoEscudo,
      escudoTalentCount,
      prestigeNodes?.capacitorDoble ?? 0
    ) * skillBonuses.shieldMult
  );

  const regenTalentMult =
    (1 + escudoTalentCount * 0.35) *
    pMults.shieldCapAndRegenMult *
    skillBonuses.shieldRegenMult *
    formationMods.shieldRegenMult;
  const regenCombatePorSeg =
    escudoMax *
    SHIELD_COMBAT_REGEN_RATE_PER_SEC *
    getCombatShieldRegenMultiplier(mejoras.cascoEscudo) *
    regenTalentMult;
  const regenFueraCombatePorSeg = escudoMax * SHIELD_REGEN_RATE_PER_SEC * regenTalentMult;

  const baseIman =
    165 +
    getMagnetRadiusBonus(mejoras.reactorIman, sobremarcha.reactorIman) +
    (tecnologia?.imanCuantico ? 140 : 0) +
    imanCount * 85 +
    skillBonuses.magnetBonusPx;
  const radioIman = activeEvent === 'interferenciaMagnetica' ? 48 : baseIman;

  const eventLootMult =
    activeEvent === 'lluviaOro'
      ? 2.0
      : activeEvent === 'interferenciaMagnetica'
        ? 1.65
        : activeEvent === 'fisuraNucleos'
          ? 1.15
          : 1;

  const multBotin =
    getReactorLootMultiplier(mejoras.reactorIman, sobremarcha.reactorIman) *
    (tecnologia?.fisionMineral ? 1.3 : 1) *
    (1 + imanCount * 0.12) *
    prestigeLoot *
    skillBonuses.lootMult *
    masteryBonuses.lootMult *
    eventLootMult;

  const fleetAndDroneMult = getFleetDamageMultiplier(
    tecnologia,
    talentos,
    prestigioNivel,
    sobrecargaActiva,
    prestigeNodes,
    skillNodes,
    sectorMastery,
    currentSector
  );

  const danoDron = Math.round(
    getDroneDamage(mejoras.dronApoyo, sobremarcha.dronApoyo) *
      fleetAndDroneMult *
      skillBonuses.droneDamageMult *
      formationMods.droneDamageMult
  );
  const cantidadDrones = getDroneCount(mejoras.dronApoyo);
  const cadenciaDron = Number(
    (
      getDroneFireRate(mejoras.dronApoyo) *
      skillBonuses.droneFireRateMult *
      formationMods.droneFireRateMult
    ).toFixed(2)
  );

  const critExpectedMult = 1 + probCritico * (multCritico - 1);
  const hazBonus = tecnologia?.hazDesintegrador ? 1.33 : 1;
  const dpsCanon = danoCanon * proyectilesPorDisparo * cadencia * critExpectedMult * hazBonus;
  const dpsDrones = danoDron * cantidadDrones * cadenciaDron;
  const dpsFlota = getFleetDps(flota, fleetAndDroneMult);
  const dpsTotal = dpsCanon + dpsDrones + dpsFlota;

  return {
    danoCanon,
    proyectilesPorDisparo,
    cadencia,
    probCritico,
    multCritico,
    reduccionDano,
    cascoMax,
    escudoMax,
    regenCombatePorSeg,
    regenFueraCombatePorSeg,
    radioIman,
    multBotin,
    autoRefinadoActivo: isAutoRefinadoUnlocked(mejoras.reactorIman),
    danoDron,
    cantidadDrones,
    cadenciaDron,
    dpsCanon,
    dpsDrones,
    dpsFlota,
    dpsTotal,
  };
}

export function getUpgradeLevel(mejoras: MejorasState, key: UpgradeKey): number {
  return mejoras[key];
}

export function isOverdriveSupported(key: UpgradeKey): key is OverdriveKey {
  return (
    key === 'danoCanon' ||
    key === 'cadencia' ||
    key === 'cascoEscudo' ||
    key === 'dronApoyo' ||
    key === 'reactorIman'
  );
}

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const def = UPGRADE_DEFINITIONS.find((u) => u.key === key);
  if (!def) return 999999;
  return Math.round(def.baseCost * Math.pow(def.growth, Math.max(0, currentLevel)));
}

export function getBuyNCost(key: UpgradeKey, currentLevel: number, count: number): number {
  const safeCount = Math.max(0, Math.floor(count));
  let total = 0;
  for (let i = 0; i < safeCount; i++) {
    total += getUpgradeCost(key, currentLevel + i);
  }
  return total;
}

export function getMaxBuyCount(
  key: UpgradeKey,
  currentLevel: number,
  credits: number,
  maxSteps = 100
): { levels: number; totalCost: number } {
  let totalCost = 0;
  let levels = 0;
  for (let i = 0; i < maxSteps; i++) {
    const stepCost = getUpgradeCost(key, currentLevel + levels);
    if (totalCost + stepCost > credits) break;
    totalCost += stepCost;
    levels += 1;
  }
  return { levels, totalCost };
}

export function getBulkUpgradePreview(
  key: UpgradeKey,
  currentLevel: number,
  _overdriveLevel: number,
  amount: UpgradeBuyAmount,
  credits: number
): { levels: number; totalCost: number; isMaxed: boolean } {
  const singleCost = getUpgradeCost(key, currentLevel);
  if (amount === 1) {
    return { levels: 1, totalCost: singleCost, isMaxed: false };
  }
  if (amount === 'max') {
    const maxAffordable = getMaxBuyCount(key, currentLevel, credits, 50);
    if (maxAffordable.levels === 0) {
      return { levels: 1, totalCost: singleCost, isMaxed: false };
    }
    return { levels: maxAffordable.levels, totalCost: maxAffordable.totalCost, isMaxed: false };
  }
  return {
    levels: amount,
    totalCost: getBuyNCost(key, currentLevel, amount),
    isMaxed: false,
  };
}

export function getUpgradeEffectLabel(
  key: UpgradeKey,
  level: number,
  overdriveLevel = 0
): string {
  switch (key) {
    case 'danoCanon': {
      const dmg = getCannonDamage(level, overdriveLevel);
      const count = getCannonProjectileCount(level);
      return count > 1 ? `${formatInt(dmg)}×${count} daño base` : `${formatInt(dmg)} daño base`;
    }
    case 'cadencia':
      return `${formatDecimal(getFireRate(level, overdriveLevel), 2)} disp/s`;
    case 'cascoEscudo':
      return `${formatInt(getMaxHull(level, overdriveLevel))} casco · ${formatInt(getMaxShield(level, overdriveLevel))} esc.`;
    case 'reactorIman': {
      const radiusPx = getMagnetRadiusBonus(level, overdriveLevel);
      const lootMult = getReactorLootMultiplier(level, overdriveLevel);
      const autoLabel = isAutoRefinadoUnlocked(level) ? ' · Auto-Refinado' : '';
      return `+${formatInt(radiusPx)} px imán · ×${formatDecimal(lootMult, 2)} botín${autoLabel}`;
    }
    case 'dronApoyo': {
      const count = getDroneCount(level);
      const dmg = getDroneDamage(level, overdriveLevel);
      const rate = getDroneFireRate(level);
      return level === 0
        ? 'Inactivo (0 daño)'
        : `${count} dron${count > 1 ? 'es' : ''} · ${formatInt(dmg)} daño · ${formatDecimal(rate, 1)}/s`;
    }
  }
}

export function getNextUpgradeDeltaLabel(
  key: UpgradeKey,
  level: number,
  overdriveLevel = 0
): string {
  switch (key) {
    case 'danoCanon': {
      const delta = getCannonDamage(level + 1, overdriveLevel) - getCannonDamage(level, overdriveLevel);
      return `+${formatInt(delta)} daño`;
    }
    case 'cadencia': {
      const delta = getFireRate(level + 1, overdriveLevel) - getFireRate(level, overdriveLevel);
      return `+${formatDecimal(delta, 2)} disp/s`;
    }
    case 'cascoEscudo': {
      const hullDelta = getMaxHull(level + 1, overdriveLevel) - getMaxHull(level, overdriveLevel);
      const shieldDelta =
        getMaxShield(level + 1, overdriveLevel) - getMaxShield(level, overdriveLevel);
      return `+${formatInt(hullDelta)} casco / +${formatInt(shieldDelta)} esc.`;
    }
    case 'reactorIman':
      return level === 4 ? '+18 px · +12 % · Desbloquea Auto-Refinado' : '+18 px imán · +12 % botín';
    case 'dronApoyo': {
      const dmgDelta =
        getDroneDamage(level + 1, overdriveLevel) - getDroneDamage(level, overdriveLevel);
      return level === 0 ? `Activa ${formatInt(dmgDelta)} daño` : `+${formatInt(dmgDelta)} daño`;
    }
  }
}

export function selectAutoAimTarget(targets: CombatTarget[]): CombatTarget | null {
  if (targets.length === 0) return null;

  const boss = targets.find((t) => t.kind === 'jefe');
  if (boss) return boss;

  const enemies = targets.filter((t) => t.kind === 'enemigo');
  const pool = enemies.length > 0 ? enemies : targets.filter((t) => t.kind === 'asteroide');
  if (pool.length === 0) return null;

  let best = pool[0];
  let bestDistSq = (best.x - SHIP_X) ** 2 + (best.y - SHIP_Y) ** 2;

  for (let i = 1; i < pool.length; i++) {
    const candidate = pool[i];
    const distSq = (candidate.x - SHIP_X) ** 2 + (candidate.y - SHIP_Y) ** 2;
    if (
      distSq < bestDistSq - 0.001 ||
      (Math.abs(distSq - bestDistSq) <= 0.001 && candidate.spawnOrder < best.spawnOrder)
    ) {
      best = candidate;
      bestDistSq = distSq;
    }
  }

  return best;
}

export function computeInterceptVelocity(
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  targetVx: number,
  targetVy: number,
  projectileSpeed: number
): { vx: number; vy: number; angle: number } {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const a = targetVx * targetVx + targetVy * targetVy - projectileSpeed * projectileSpeed;
  const b = 2 * (dx * targetVx + dy * targetVy);
  const c = dx * dx + dy * dy;

  let t = 0;
  if (Math.abs(a) < 1e-4) {
    if (Math.abs(b) > 1e-4) {
      t = Math.max(0, -c / b);
    }
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sqrtDisc = Math.sqrt(disc);
      const t1 = (-b - sqrtDisc) / (2 * a);
      const t2 = (-b + sqrtDisc) / (2 * a);
      if (t1 > 0 && t2 > 0) t = Math.min(t1, t2);
      else if (t1 > 0) t = t1;
      else if (t2 > 0) t = t2;
    }
  }

  const aimX = targetX + targetVx * Math.min(t, 0.85);
  const aimY = targetY + targetVy * Math.min(t, 0.85);
  const angle = Math.atan2(aimY - originY, aimX - originX);

  return {
    vx: Math.cos(angle) * projectileSpeed,
    vy: Math.sin(angle) * projectileSpeed,
    angle,
  };
}

export function formatInt(value: number): string {
  return Math.round(value).toLocaleString('es-ES');
}

export function formatCredits(value: number): string {
  return `${formatInt(value)} cr`;
}

export function formatDecimal(value: number, decimals = 1): string {
  return value.toLocaleString('es-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatTimeMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
