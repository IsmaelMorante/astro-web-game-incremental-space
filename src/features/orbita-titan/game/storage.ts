import {
  FIEBRE_MINERAL_DURATION_SEC,
  MINERALS,
  MINERAL_LIST,
  PRESTIGE_NODE_LIST,
  SKILL_TREE_NODES,
  SKILL_TREE_NODES_MAP,
  STORAGE_KEY,
  TALENT_DEFINITIONS,
  TECH_TREE_NODES,
  createInitialSaveData,
  type ContractType,
  type EstadisticasState,
  type FiebreMineralState,
  type FleetFormation,
  type FlotaState,
  type MejorasState,
  type MineralInventory,
  type MineralProtectionMap,
  type PlanetId,
  type PrestigeNodeId,
  type RareMineralId,
  type SaveDataV2,
  type SectorContract,
  type SectorMasteryMap,
  type SkillNodeId,
  type TalentKey,
  type TechNodeKey,
} from './types';

const VALID_CONTRACT_TYPES: ContractType[] = [
  'bajas_manuales',
  'asteroides',
  'enemigos',
  'elites',
  'orbes_racha',
  'minerales',
];

const SECTOR_IDS: PlanetId[] = [1, 2, 3, 4, 5, 6];

export const createDefaultSave = createInitialSaveData;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNegInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    Math.floor(value) === value
  );
}

function isFiniteNonNegNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isValidPlanetId(value: unknown): value is PlanetId {
  return (
    value === 1 ||
    value === 2 ||
    value === 3 ||
    value === 4 ||
    value === 5 ||
    value === 6
  );
}

function optNonNegInt(value: unknown, fallback = 0): number | null {
  if (value === undefined) return fallback;
  return isFiniteNonNegInt(value) ? value : null;
}

function optNonNegNumber(value: unknown, fallback = 0): number | null {
  if (value === undefined) return fallback;
  return isFiniteNonNegNumber(value) ? value : null;
}

function optBool(value: unknown, fallback = false): boolean | null {
  if (value === undefined) return fallback;
  return typeof value === 'boolean' ? value : null;
}

function validateObjetivosPorPlaneta(raw: unknown): Record<PlanetId, number> | null {
  if (!isRecord(raw)) return null;
  const result: Record<PlanetId, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (const id of SECTOR_IDS) {
    const val = raw[String(id)];
    if (!isFiniteNonNegInt(val)) return null;
    result[id] = val;
  }
  return result;
}

function validateMineralInventory(raw: unknown): MineralInventory | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const inventory = {} as MineralInventory;
  for (const mineral of MINERAL_LIST) {
    const val = optNonNegInt(source[mineral.id], 0);
    if (val === null) return null;
    inventory[mineral.id] = val;
  }
  return inventory;
}

function validateMineralProtection(raw: unknown): MineralProtectionMap | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const protection = {} as MineralProtectionMap;
  for (const mineral of MINERAL_LIST) {
    const defaultProtected = mineral.rarity !== 'common';
    const val = optBool(source[mineral.id], defaultProtected);
    if (val === null) return null;
    protection[mineral.id] = val;
  }
  return protection;
}

function validateUpgradeLevels(raw: unknown, allowMissing: boolean): MejorasState | null {
  const source = raw === undefined && allowMissing ? {} : raw;
  if (!isRecord(source)) return null;
  const danoCanon = optNonNegInt(source.danoCanon, 0);
  const cadencia = optNonNegInt(source.cadencia, 0);
  const cascoEscudo = optNonNegInt(source.cascoEscudo, 0);
  const dronApoyo = optNonNegInt(source.dronApoyo, 0);
  const reactorIman = optNonNegInt(source.reactorIman, 0);
  if (
    danoCanon === null ||
    cadencia === null ||
    cascoEscudo === null ||
    dronApoyo === null ||
    reactorIman === null
  ) {
    return null;
  }
  return { danoCanon, cadencia, cascoEscudo, dronApoyo, reactorIman };
}

function validateFlota(raw: unknown): FlotaState | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const caza = optNonNegInt(source.caza, 0);
  const corbeta = optNonNegInt(source.corbeta, 0);
  const fragata = optNonNegInt(source.fragata, 0);
  if (caza === null || corbeta === null || fragata === null) return null;
  return { caza, corbeta, fragata };
}

function validatePrestigeNodes(raw: unknown): Record<PrestigeNodeId, number> | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const nodes = {} as Record<PrestigeNodeId, number>;
  for (const node of PRESTIGE_NODE_LIST) {
    const val = optNonNegInt(source[node.id], 0);
    if (val === null || val > node.maxLevel) return null;
    nodes[node.id] = val;
  }
  return nodes;
}

function validateTecnologia(raw: unknown): Record<TechNodeKey, boolean> | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const tecnologia = {} as Record<TechNodeKey, boolean>;
  for (const node of TECH_TREE_NODES) {
    const val = optBool(source[node.key], false);
    if (val === null) return null;
    tecnologia[node.key] = val;
  }
  return tecnologia;
}

function validateTalentos(raw: unknown): Record<TalentKey, number> | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const talentos = {} as Record<TalentKey, number>;
  for (const talent of TALENT_DEFINITIONS) {
    const val = optNonNegInt(source[talent.key], 0);
    if (val === null) return null;
    talentos[talent.key] = val;
  }
  return talentos;
}

function validateSkillNodes(raw: unknown): Record<SkillNodeId, boolean> | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const result = {} as Record<SkillNodeId, boolean>;
  for (const node of SKILL_TREE_NODES) {
    const val = optBool(source[node.id], false);
    if (val === null) return null;
    result[node.id] = val;
  }
  return result;
}

function validatePinnedSkillNode(raw: unknown): { value: SkillNodeId | null; valid: boolean } {
  if (raw === undefined || raw === null) return { value: null, valid: true };
  if (typeof raw !== 'string' || !(raw in SKILL_TREE_NODES_MAP)) {
    return { value: null, valid: false };
  }
  return { value: raw as SkillNodeId, valid: true };
}

function validateSectorMastery(raw: unknown): SectorMasteryMap | null {
  const source = raw === undefined ? {} : raw;
  if (!isRecord(source)) return null;
  const result = {} as SectorMasteryMap;
  for (const id of SECTOR_IDS) {
    const entryRaw = source[String(id)];
    if (entryRaw === undefined) {
      result[id] = { kills: 0, rank: 1 };
      continue;
    }
    if (!isRecord(entryRaw)) return null;
    const kills = optNonNegInt(entryRaw.kills, 0);
    const rank = optNonNegInt(entryRaw.rank, 1);
    if (kills === null || rank === null || rank < 1 || rank > 5) return null;
    result[id] = { kills, rank };
  }
  return result;
}

function validateFiebreMineral(raw: unknown): FiebreMineralState | null {
  if (raw === undefined) {
    return { sectorId: 1, endsAt: FIEBRE_MINERAL_DURATION_SEC * 1000 };
  }
  if (!isRecord(raw)) return null;
  if (!isValidPlanetId(raw.sectorId) || !isFiniteNonNegNumber(raw.endsAt)) return null;
  return { sectorId: raw.sectorId, endsAt: raw.endsAt };
}

function validateFleetFormation(raw: unknown): FleetFormation | null {
  if (raw === undefined) return 'vanguardia';
  if (raw === 'vanguardia' || raw === 'escolta' || raw === 'enjambre') return raw;
  return null;
}

function validateContract(raw: unknown): SectorContract | null {
  if (!isRecord(raw)) return null;
  if (
    !isFiniteNonNegInt(raw.id) ||
    typeof raw.type !== 'string' ||
    !VALID_CONTRACT_TYPES.includes(raw.type as ContractType) ||
    typeof raw.titulo !== 'string' ||
    !isFiniteNonNegInt(raw.progreso) ||
    !isFiniteNonNegInt(raw.meta) ||
    raw.meta <= 0 ||
    !isFiniteNonNegInt(raw.recompensaCreditos) ||
    !isFiniteNonNegInt(raw.recompensaNucleos)
  ) {
    return null;
  }
  const contract: SectorContract = {
    id: raw.id,
    type: raw.type as ContractType,
    titulo: raw.titulo,
    progreso: Math.min(raw.progreso, raw.meta),
    meta: raw.meta,
    recompensaCreditos: raw.recompensaCreditos,
    recompensaNucleos: raw.recompensaNucleos,
  };
  if (isValidPlanetId(raw.sectorId)) {
    contract.sectorId = raw.sectorId;
  }
  if (
    typeof raw.recompensaMineralId === 'string' &&
    raw.recompensaMineralId in MINERALS &&
    MINERALS[raw.recompensaMineralId as RareMineralId].rarity === 'rare'
  ) {
    contract.recompensaMineralId = raw.recompensaMineralId as RareMineralId;
  }
  if (isFiniteNonNegInt(raw.recompensaMineralCantidad)) {
    contract.recompensaMineralCantidad = raw.recompensaMineralCantidad;
  }
  if (isFiniteNonNegNumber(raw.durationSec) && raw.durationSec > 0) {
    contract.durationSec = raw.durationSec;
  }
  if (isFiniteNonNegNumber(raw.remainingSec)) {
    contract.remainingSec = raw.remainingSec;
  }
  return contract;
}

function validateEstadisticas(raw: unknown): EstadisticasState | null {
  if (!isRecord(raw)) return null;
  if (
    !isFiniteNonNegInt(raw.objetivosDestruidos) ||
    !isFiniteNonNegInt(raw.jefesDerrotados) ||
    !isFiniteNonNegNumber(raw.creditosTotalesGanados)
  ) {
    return null;
  }

  const asteroidesDestruidos = optNonNegInt(raw.asteroidesDestruidos, 0);
  const enemigosDestruidos = optNonNegInt(raw.enemigosDestruidos, 0);
  const elitesDestruidos = optNonNegInt(raw.elitesDestruidos, 0);
  const nucleosTotalesGanados = optNonNegInt(raw.nucleosTotalesGanados, 0);
  const pulsosManuales = optNonNegInt(raw.pulsosManuales, 0);
  const eventosCompletados = optNonNegInt(raw.eventosCompletados, 0);
  const contratosCompletados = optNonNegInt(raw.contratosCompletados, 0);
  const proyectilesDeflectados = optNonNegInt(raw.proyectilesDeflectados, 0);
  const mejorRachaOrbes = optNonNegInt(raw.mejorRachaOrbes, 0);
  const mejorDps = optNonNegNumber(raw.mejorDps, 0);

  if (
    asteroidesDestruidos === null ||
    enemigosDestruidos === null ||
    elitesDestruidos === null ||
    nucleosTotalesGanados === null ||
    pulsosManuales === null ||
    eventosCompletados === null ||
    contratosCompletados === null ||
    proyectilesDeflectados === null ||
    mejorRachaOrbes === null ||
    mejorDps === null
  ) {
    return null;
  }

  return {
    objetivosDestruidos: raw.objetivosDestruidos,
    asteroidesDestruidos,
    enemigosDestruidos,
    elitesDestruidos,
    jefesDerrotados: raw.jefesDerrotados,
    creditosTotalesGanados: Math.floor(raw.creditosTotalesGanados),
    nucleosTotalesGanados,
    pulsosManuales,
    eventosCompletados,
    contratosCompletados,
    proyectilesDeflectados,
    mejorRachaOrbes,
    mejorDps: Math.round(mejorDps * 10) / 10,
  };
}

export function validateSaveData(raw: unknown): SaveDataV2 | null {
  if (!isRecord(raw) || raw.version !== 2) return null;
  if (!isFiniteNonNegNumber(raw.creditos)) return null;

  const nucleos = optNonNegInt(raw.nucleos, 0);
  const fragmentosSingularidad = optNonNegInt(raw.fragmentosSingularidad, 0);
  if (nucleos === null || fragmentosSingularidad === null) return null;

  if (!isValidPlanetId(raw.planetaActual) || !isValidPlanetId(raw.planetasDesbloqueados)) {
    return null;
  }
  if (raw.planetaActual > raw.planetasDesbloqueados) return null;

  const objetivosPorPlaneta = validateObjetivosPorPlaneta(raw.objetivosPorPlaneta);
  const minerales = validateMineralInventory(raw.minerales);
  const proteccionMinerales = validateMineralProtection(raw.proteccionMinerales);
  const mejoras = validateUpgradeLevels(raw.mejoras, false);
  const sobremarcha = validateUpgradeLevels(raw.sobremarcha, true);
  const flota = validateFlota(raw.flota);
  const fleetFormation = validateFleetFormation(raw.fleetFormation);
  const prestigeNodes = validatePrestigeNodes(raw.prestigeNodes);
  const tecnologia = validateTecnologia(raw.tecnologia);
  const talentos = validateTalentos(raw.talentos);
  const skillNodes = validateSkillNodes(raw.skillNodes);
  const pinnedCheck = validatePinnedSkillNode(raw.pinnedSkillNode);
  const sectorMastery = validateSectorMastery(raw.sectorMastery);
  const fiebreMineral = validateFiebreMineral(raw.fiebreMineral);
  const estadisticas = validateEstadisticas(raw.estadisticas);

  if (
    !objetivosPorPlaneta ||
    !minerales ||
    !proteccionMinerales ||
    !mejoras ||
    !sobremarcha ||
    !flota ||
    !fleetFormation ||
    !prestigeNodes ||
    !tecnologia ||
    !talentos ||
    !skillNodes ||
    !pinnedCheck.valid ||
    !sectorMastery ||
    !fiebreMineral ||
    !estadisticas
  ) {
    return null;
  }

  const rango = optNonNegInt(raw.rango, 1);
  const xp = optNonNegInt(raw.xp, 0);
  const prestigioNivel = optNonNegInt(raw.prestigioNivel, 0);
  const anomaliaDesbloqueada = optBool(raw.anomaliaDesbloqueada, false);
  const maxOleadaAnomalia = optNonNegInt(raw.maxOleadaAnomalia, 0);
  if (
    rango === null ||
    rango < 1 ||
    xp === null ||
    prestigioNivel === null ||
    anomaliaDesbloqueada === null ||
    maxOleadaAnomalia === null
  ) {
    return null;
  }

  if (typeof raw.silencio !== 'boolean' || !isFiniteNonNegNumber(raw.tiempoJugadoSegundos)) {
    return null;
  }

  return {
    version: 2,
    creditos: Math.floor(raw.creditos),
    nucleos,
    fragmentosSingularidad,
    prestigeNodes,
    planetaActual: raw.planetaActual,
    planetasDesbloqueados: raw.planetasDesbloqueados,
    objetivosPorPlaneta,
    minerales,
    proteccionMinerales,
    mejoras,
    sobremarcha,
    flota,
    fleetFormation,
    tecnologia,
    talentos,
    skillNodes,
    pinnedSkillNode: pinnedCheck.value,
    sectorMastery,
    fiebreMineral,
    rango,
    xp,
    prestigioNivel,
    anomaliaDesbloqueada,
    maxOleadaAnomalia,
    contratoActivo: validateContract(raw.contratoActivo),
    silencio: raw.silencio,
    tiempoJugadoSegundos: raw.tiempoJugadoSegundos,
    estadisticas,
  };
}

export function loadSaveData(): { data: SaveDataV2; hasExistingSave: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { data: createDefaultSave(), hasExistingSave: false };
    }
    const parsed: unknown = JSON.parse(raw);
    const validated = validateSaveData(parsed);
    if (!validated) {
      return { data: createDefaultSave(), hasExistingSave: false };
    }
    return { data: validated, hasExistingSave: true };
  } catch {
    return { data: createDefaultSave(), hasExistingSave: false };
  }
}

export function persistSaveData(data: SaveDataV2): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function clearSaveData(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function exportSaveJson(data: SaveDataV2): string {
  return JSON.stringify(data, null, 2);
}

export function parseAndValidateSaveJson(rawText: string): SaveDataV2 | null {
  try {
    const parsed: unknown = JSON.parse(rawText);
    return validateSaveData(parsed);
  } catch {
    return null;
  }
}
