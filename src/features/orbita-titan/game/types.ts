import type { FleetUnitState, MeteorStreak, WarpNode } from './entities';

export type GameScreen = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY';

export type PlanetId = 1 | 2 | 3 | 4 | 5 | 6;

export type SectorModifierId =
  | 'cinturonEstable'
  | 'vientoMagnetico'
  | 'descargaEstatica'
  | 'llamaradaSolar'
  | 'pozoGravedad'
  | 'distorsionTemporal';

export type MineralRarity = 'common' | 'rare' | 'epic';

export type CommonMineralId = 'hierro' | 'silicio' | 'titanio' | 'cristal';

export type RareMineralId =
  | 'ferroNucleo'
  | 'cobaltoPuro'
  | 'plasmaSolido'
  | 'isotopoSolar'
  | 'gravitonita'
  | 'cristalCrono';

export type EpicMineralId =
  | 'corazonTitan'
  | 'reliquiaCobalto'
  | 'arcoEtereo'
  | 'coronaEstelar'
  | 'nucleoAbisal'
  | 'singularidad';

export type MineralId = CommonMineralId | RareMineralId | EpicMineralId;

export interface MineralDefinition {
  id: MineralId;
  nombre: string;
  rarity: MineralRarity;
  baseValue: number;
  sectorId?: PlanetId;
  color: string;
  iconKey: string;
}

export type MineralInventory = Record<MineralId, number>;
export type MineralProtectionMap = Record<MineralId, boolean>;

export interface PlanetTheme {
  bgCenter: string;
  bgEdge: string;
  asteroidBase: string;
  asteroidShade: string;
  asteroidVein: string;
  enemyAccent: string;
  particleColor: string;
  ambientStyle:
    | 'iron_dust'
    | 'cobalt_rings'
    | 'plasma_motes'
    | 'solar_embers'
    | 'gravity_well'
    | 'chrono_rifts';
}

export interface PlanetConfig {
  id: PlanetId;
  nombre: string;
  modificador: SectorModifierId;
  modificadorNombre: string;
  modificadorDescripcion: string;
  rareMineral: RareMineralId;
  epicMineral: EpicMineralId;
  hpMultiplier: number;
  creditMultiplier: number;
  asteroidePv: number;
  asteroideRecompensa: number;
  enemigoPv: number;
  enemigoDano: number;
  enemigoCadenciaSeg: number;
  enemigoRecompensa: number;
  umbralJefe: number;
  jefeNombre: string;
  jefePv: number;
  jefeDano: number;
  jefeCadenciaSeg: number;
  jefeRecompensa: number;
  theme: PlanetTheme;
}

export type UpgradeKey =
  | 'danoCanon'
  | 'cadencia'
  | 'cascoEscudo'
  | 'dronApoyo'
  | 'reactorIman';

export type LinearUpgradeKey = UpgradeKey;
export type OverdriveKey = UpgradeKey;

export interface MejorasState {
  danoCanon: number;
  cadencia: number;
  cascoEscudo: number;
  dronApoyo: number;
  reactorIman: number;
}

export interface SobremarchaState {
  danoCanon: number;
  cadencia: number;
  cascoEscudo: number;
  dronApoyo: number;
  reactorIman: number;
}

export type FleetShipKey = 'caza' | 'corbeta' | 'fragata';

export interface FlotaState {
  caza: number;
  corbeta: number;
  fragata: number;
}

export interface FleetShipDefinition {
  key: FleetShipKey;
  nombre: string;
  rol: string;
  descripcion: string;
  baseCoste: number;
  multiplicadorCoste: number;
  danoBase: number;
  cadencia: number;
  color: string;
  radioOrbita: number;
}

export type FleetFormation = 'vanguardia' | 'escolta' | 'enjambre';

export interface FleetFormationDefinition {
  key: FleetFormation;
  nombre: string;
  resumen: string;
  color: string;
}

export interface BossWeakpoint {
  id: number;
  offsetAngle: number;
  offsetDist: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export type ConsumableKey = 'sobrecarga' | 'reparacion' | 'emp';

export interface ConsumableDefinition {
  key: ConsumableKey;
  nombre: string;
  descripcion: string;
  baseCoste: number;
  duracionSeg: number;
  cooldownSeg: number;
}

export type TechNodeKey =
  | 'imanCuantico'
  | 'rebotes'
  | 'hazDesintegrador'
  | 'fisionMineral'
  | 'conversorEstelar'
  | 'escudoReflector'
  | 'sobrecargaFlota';

export interface TechNodeDefinition {
  key: TechNodeKey;
  nombre: string;
  rama: 'Núcleo' | 'Armamento' | 'Economía' | 'Defensa';
  descripcion: string;
  costeNucleos: number;
  requisitos: TechNodeKey[];
  col: number;
  row: number;
}

export type TalentKey =
  | 'calibrePesado'
  | 'turborefrigeracion'
  | 'imanHiperespacial'
  | 'matrizCritica'
  | 'escudoRegenerativo'
  | 'maestriaFlota';

export interface TalentDefinition {
  key: TalentKey;
  nombre: string;
  efecto: string;
  color: string;
}

export type PrestigeNodeId =
  | 'ecoFlota'
  | 'capacitorDoble'
  | 'resonanciaCritica'
  | 'acelerador';

export interface PrestigeNodeDefinition {
  id: PrestigeNodeId;
  nombre: string;
  descripcion: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  color: string;
}

export type StationTier = 1 | 2 | 3 | 4 | 5;

export interface StationTierDefinition {
  tier: StationTier;
  nombre: string;
  minTotalLevels: number;
  descripcion: string;
}

export type SkillBranch = 'armamento' | 'defensa' | 'flota' | 'mineria';

export type SkillNodeId =
  | 'arm_t1_calibre'
  | 'arm_t2_cadencia'
  | 'arm_t3_critico'
  | 'arm_t4_plasma'
  | 'arm_t5_pulso'
  | 'arm_t6_keystone'
  | 'def_t1_blindaje'
  | 'def_t2_condensador'
  | 'def_t3_regenerador'
  | 'def_t4_absorcion'
  | 'def_t5_aegis'
  | 'def_t6_keystone'
  | 'flo_t1_drones'
  | 'flo_t2_escolta'
  | 'flo_t3_sincronia'
  | 'flo_t4_artilleria'
  | 'flo_t5_enlace'
  | 'flo_t6_keystone'
  | 'min_t1_iman'
  | 'min_t2_extraccion'
  | 'min_t3_prospeccion'
  | 'min_t4_refineria'
  | 'min_t5_vortice'
  | 'min_t6_keystone';

export interface SkillNodeDefinition {
  id: SkillNodeId;
  branch: SkillBranch;
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  nombre: string;
  efecto: string;
  requires?: SkillNodeId;
  creditCost: number;
  mineralCosts: Partial<Record<MineralId, number>>;
  color: string;
}

export interface SectorMasteryEntry {
  kills: number;
  rank: number;
}

export type SectorMasteryMap = Record<PlanetId, SectorMasteryEntry>;

export interface FiebreMineralState {
  sectorId: PlanetId;
  endsAt: number;
}

export type EliteTrait = 'blindado' | 'veloz' | 'sobrecargado';

export type RandomEventKey =
  | 'lluviaOro'
  | 'interferenciaMagnetica'
  | 'frenesiCuantico'
  | 'fisuraNucleos'
  | 'tormentaIonica';

export interface RandomEventDefinition {
  key: RandomEventKey;
  nombre: string;
  descripcion: string;
  duracionSeg: number;
  color: string;
}

export interface ActiveRandomEventState {
  key: RandomEventKey;
  nombre: string;
  descripcion: string;
  remainingSec: number;
  durationSec: number;
  color: string;
}

export type SectorModifierPhase = 'idle' | 'warning' | 'active';

export interface SectorModifierState {
  id: SectorModifierId;
  phase: SectorModifierPhase;
  timerSec: number;
  durationSec: number;
  activeEffectLabel: string | null;
}

export type TacticalEventType = 'convoyDorado' | 'nodosSobrecarga';

export interface TacticalEventState {
  type: TacticalEventType;
  nombre: string;
  descripcion: string;
  remainingSec: number;
  durationSec: number;
  remainingNodes: number;
  totalNodes: number;
  overdriveRemainingSec: number;
}

export type ContractType =
  | 'bajas_manuales'
  | 'asteroides'
  | 'enemigos'
  | 'elites'
  | 'orbes_racha'
  | 'minerales';

export interface SectorContract {
  id: number;
  type: ContractType;
  titulo: string;
  progreso: number;
  meta: number;
  recompensaCreditos: number;
  recompensaNucleos: number;
  sectorId?: PlanetId;
  recompensaMineralId?: RareMineralId;
  recompensaMineralCantidad?: number;
  durationSec?: number;
  remainingSec?: number;
}

export type UpgradeBuyAmount = 1 | 5 | 10 | 'max';

export interface EstadisticasState {
  objetivosDestruidos: number;
  asteroidesDestruidos: number;
  enemigosDestruidos: number;
  elitesDestruidos: number;
  jefesDerrotados: number;
  creditosTotalesGanados: number;
  nucleosTotalesGanados: number;
  pulsosManuales: number;
  eventosCompletados: number;
  contratosCompletados: number;
  proyectilesDeflectados: number;
  mejorRachaOrbes: number;
  mejorDps: number;
}

export interface SaveDataV2 {
  version: 2;
  creditos: number;
  nucleos: number;
  fragmentosSingularidad: number;
  prestigeNodes: Record<PrestigeNodeId, number>;
  planetaActual: PlanetId;
  planetasDesbloqueados: PlanetId;
  objetivosPorPlaneta: Record<PlanetId, number>;
  minerales: MineralInventory;
  proteccionMinerales: MineralProtectionMap;
  mejoras: MejorasState;
  sobremarcha: SobremarchaState;
  flota: FlotaState;
  fleetFormation: FleetFormation;
  tecnologia: Record<TechNodeKey, boolean>;
  talentos: Record<TalentKey, number>;
  skillNodes: Record<SkillNodeId, boolean>;
  pinnedSkillNode: SkillNodeId | null;
  sectorMastery: SectorMasteryMap;
  fiebreMineral: FiebreMineralState;
  rango: number;
  xp: number;
  prestigioNivel: number;
  anomaliaDesbloqueada: boolean;
  maxOleadaAnomalia: number;
  contratoActivo: SectorContract | null;
  silencio: boolean;
  tiempoJugadoSegundos: number;
  estadisticas: EstadisticasState;
}

export interface UpgradeMilestone {
  nivel: number;
  titulo: string;
  efecto: string;
}

export interface UpgradeDefinition {
  key: UpgradeKey;
  nombre: string;
  descripcion: string;
  baseCost: number;
  growth: number;
  hitos: UpgradeMilestone[];
}

export type TargetKind = 'asteroide' | 'enemigo' | 'jefe';

export interface CombatTarget {
  id: number;
  spawnOrder: number;
  kind: TargetKind;
  tacticalRole?: 'convoy' | 'sobrecarga_node';
  eliteTrait?: EliteTrait;
  bossPlanetId?: PlanetId;
  bossAttackCount?: number;
  bossSummonedEscorts?: boolean;
  bossPhase2Triggered?: boolean;
  bossPhase?: 1 | 2;
  bossStunRemaining?: number;
  bossSweepTelegraphRemaining?: number;
  bossSweepCooldown?: number;
  bossWeakpoints?: BossWeakpoint[];
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  orbitAngle: number;
  orbitSpeed: number;
  orbitRadius: number;
  desiredOrbitRadius: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  fireInterval: number;
  fireCooldown: number;
  empStunTimer: number;
  reward: number;
  coreDropCount: number;
  xpValue: number;
  rotation: number;
  rotSpeed: number;
  hitFlash: number;
  telegraph: number;
  vertices: number[];
}

export interface Projectile {
  id: number;
  fromPlayer: boolean;
  sourceKind: 'ship' | 'drone' | 'fleet' | 'manual' | 'enemy' | 'boss';
  fleetKind?: FleetShipKey;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  isCrit?: boolean;
  splashRadius?: number;
  pierceCount?: number;
  bounceCount?: number;
  hitTargetIds?: number[];
  radius: number;
  color: string;
  targetId: number | null;
  life: number;
}

export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  life: number;
  maxLife: number;
}

export interface LootOrb {
  id: number;
  kind: 'mineral' | 'valioso' | 'nucleo';
  mineralId?: MineralId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  credits: number;
  cores: number;
  xp: number;
  radius: number;
  color: string;
  age: number;
  magnetized: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape?: 'circle' | 'shard';
  rotation?: number;
  rotSpeed?: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  speed: number;
  layer: 0 | 1 | 2;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

export interface ShipStats {
  danoCanon: number;
  proyectilesPorDisparo: number;
  cadencia: number;
  probCritico: number;
  multCritico: number;
  reduccionDano: number;
  cascoMax: number;
  escudoMax: number;
  regenCombatePorSeg: number;
  regenFueraCombatePorSeg: number;
  radioIman: number;
  multBotin: number;
  autoRefinadoActivo: boolean;
  danoDron: number;
  cantidadDrones: number;
  cadenciaDron: number;
  dpsCanon: number;
  dpsDrones: number;
  dpsFlota: number;
  dpsTotal: number;
}

export interface HudSnapshot {
  creditos: number;
  nucleos: number;
  fragmentosSingularidad: number;
  prestigeNodes: Record<PrestigeNodeId, number>;
  planetaActual: PlanetId;
  planetasDesbloqueados: PlanetId;
  objetivosPorPlaneta: Record<PlanetId, number>;
  minerales: MineralInventory;
  proteccionMinerales: MineralProtectionMap;
  mejoras: MejorasState;
  sobremarcha: SobremarchaState;
  flota: FlotaState;
  fleetFormation: FleetFormation;
  tecnologia: Record<TechNodeKey, boolean>;
  talentos: Record<TalentKey, number>;
  skillNodes: Record<SkillNodeId, boolean>;
  pinnedSkillNode: SkillNodeId | null;
  sectorMastery: SectorMasteryMap;
  fiebreMineral: FiebreMineralState;
  stationTier: StationTier;
  pointDefenseCooldown: number;
  rango: number;
  xp: number;
  xpSiguiente: number;
  prestigioNivel: number;
  anomaliaDesbloqueada: boolean;
  anomaliaActiva: boolean;
  oleadaAnomalia: number;
  maxOleadaAnomalia: number;
  silencio: boolean;
  tiempoJugadoSegundos: number;
  estadisticas: EstadisticasState;
  stats: ShipStats;
  cascoActual: number;
  escudoActual: number;
  jefeActivo: {
    nombre: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2;
    stunRemaining: number;
    sweepTelegraphRemaining: number;
    weakpoints: readonly BossWeakpoint[];
  } | null;
  objetivoFijadoNombre: string | null;
  alertaTexto: string | null;
  sobrecargaRestanteSeg: number;
  consumableCooldowns: Record<ConsumableKey, number>;
  manualPulseCooldown: number;
  deflectorCooldown: number;
  deflectorMaxCooldown: number;
  contratoActivo: SectorContract | null;
  rachaOrbes: number;
  eventoActivo: ActiveRandomEventState | null;
  sectorModifierState: SectorModifierState;
  tacticalEvent: TacticalEventState | null;
  novaCharge: number;
  novaActiveRemaining: number;
}

export type GameSnapshot = HudSnapshot;

export interface RenderFrameState {
  planetaActual: PlanetId;
  objetivosPorPlaneta: Record<PlanetId, number>;
  stationTier: StationTier;
  fleetFormation: FleetFormation;
  novaCharge: number;
  novaActiveRemaining: number;
  timeScale: number;
  sectorModifierState: SectorModifierState;
  tacticalEvent: TacticalEventState | null;
  anomaliaActiva: boolean;
  oleadaAnomalia: number;
  anomalyWaveKills: number;
  stars: readonly Star[];
  ambientMotes: readonly AmbientMote[];
  warpGrid: readonly WarpNode[];
  meteorStreaks: readonly MeteorStreak[];
  activeEvent: { key: RandomEventKey; remainingSec: number; durationSec: number } | null;
  visualTime: number;
  hitstopTimer: number;
  shakeIntensity: number;
  orbs: readonly LootOrb[];
  targets: readonly CombatTarget[];
  beams: readonly LaserBeam[];
  projectiles: readonly Projectile[];
  particles: readonly Particle[];
  shockwaves: readonly Shockwave[];
  floatingTexts: readonly FloatingText[];
  shipAngle: number;
  shipHitFlash: number;
  sobrecargaTimer: number;
  escudoActual: number;
  cascoActual: number;
  stats: ShipStats;
  mejoras: MejorasState;
  tecnologia: Record<TechNodeKey, boolean>;
  deflectorCooldown: number;
  deflectorMaxCooldown: number;
  droneOrbitAngle: number;
  fleetUnits: readonly FleetUnitState[];
  activeTarget: CombatTarget | null;
  lockedTargetId: number | null;
  pointerLogicalX: number | null;
  pointerLogicalY: number | null;
  orbCombo: number;
  orbComboTimer: number;
  alertaTexto: string | null;
  sectorTransitionFlash: number;
  sectorTransitionColor: string;
  disintegratorProgress: number;
}

export type RenderState = RenderFrameState;

export const ARENA_WIDTH = 900;
export const ARENA_HEIGHT = 600;
export const ART_WIDTH = 450;
export const ART_HEIGHT = 300;
export const ART_SCALE = 2;
export const LOGICAL_WIDTH = ARENA_WIDTH;
export const LOGICAL_HEIGHT = ARENA_HEIGHT;
export const SHIP_X = ARENA_WIDTH / 2;
export const SHIP_Y = ARENA_HEIGHT / 2;
export const PLAYER_PROJECTILE_SPEED = 740;
export const ENEMY_PROJECTILE_SPEED = 235;
export const MAX_SIMULTANEOUS_TARGETS = 5;
export const RESPAWN_DELAY_SEC = 0.6;
export const SHIELD_REGEN_DELAY_SEC = 2.0;
export const SHIELD_REGEN_RATE_PER_SEC = 0.22;
export const SHIELD_COMBAT_REGEN_RATE_PER_SEC = 0.04;
export const MAX_SIM_DT_SEC = 0.1;
export const MANUAL_PULSE_COOLDOWN_SEC = 0.25;
export const DEFLECTOR_PULSE_COOLDOWN_SEC = 8.0;
export const DEFLECTOR_PULSE_RADIUS = 155;
export const POINT_DEFENSE_INTERVAL_SEC = 4.0;
export const FIEBRE_MINERAL_DURATION_SEC = 600;
export const SECTOR_MASTERY_THRESHOLDS = [0, 25, 60, 120, 200] as const;

export const FLEET_FORMATIONS: FleetFormationDefinition[] = [
  {
    key: 'vanguardia',
    nombre: 'Vanguardia',
    resumen: '+20 % daño de drones',
    color: '#FF5E3A',
  },
  {
    key: 'escolta',
    nombre: 'Escolta',
    resumen: '+25 % regen. escudo y órbita defensiva',
    color: '#22D3EE',
  },
  {
    key: 'enjambre',
    nombre: 'Enjambre',
    resumen: '+25 % cadencia de drones y órbita amplia',
    color: '#34D399',
  },
];

export const STATION_TIERS: Record<StationTier, StationTierDefinition> = {
  1: {
    tier: 1,
    nombre: 'Sonda Orbital',
    minTotalLevels: 0,
    descripcion: 'Chasis ligero inicial con cañón de defensa estándar.',
  },
  2: {
    tier: 2,
    nombre: 'Corbeta de Defensa',
    minTotalLevels: 20,
    descripcion: 'Casco reforzado con estabilizadores de pulso.',
  },
  3: {
    tier: 3,
    nombre: 'Crucero Titán',
    minTotalLevels: 50,
    descripcion: 'Activa láser automático de defensa puntual cada 4,0 s.',
  },
  4: {
    tier: 4,
    nombre: 'Acorazado Estelar',
    minTotalLevels: 90,
    descripcion: 'Plataforma pesada de asedio interplanetario.',
  },
  5: {
    tier: 5,
    nombre: 'Estación Singularidad',
    minTotalLevels: 140,
    descripcion: 'Núcleo de singularidad capaz de sostener saltos hiperespaciales.',
  },
};

export const SKILL_TREE_NODES: SkillNodeDefinition[] = [
  {
    id: 'arm_t1_calibre',
    branch: 'armamento',
    tier: 1,
    nombre: 'Calibre Táctico',
    efecto: '+15 % daño de cañón',
    creditCost: 250,
    mineralCosts: { hierro: 4 },
    color: '#FF5E3A',
  },
  {
    id: 'arm_t2_cadencia',
    branch: 'armamento',
    tier: 2,
    nombre: 'Cámara Rotativa',
    efecto: '+12 % cadencia de disparo',
    requires: 'arm_t1_calibre',
    creditCost: 900,
    mineralCosts: { silicio: 6, ferroNucleo: 2 },
    color: '#FF5E3A',
  },
  {
    id: 'arm_t3_critico',
    branch: 'armamento',
    tier: 3,
    nombre: 'Óptica de Precisión',
    efecto: '+6 % prob. de impacto crítico',
    requires: 'arm_t2_cadencia',
    creditCost: 2400,
    mineralCosts: { ferroNucleo: 4, cobaltoPuro: 3 },
    color: '#F59E0B',
  },
  {
    id: 'arm_t4_plasma',
    branch: 'armamento',
    tier: 4,
    nombre: 'Cañón de Fase II',
    efecto: '+20 % daño de cañón y +20 % daño crítico',
    requires: 'arm_t3_critico',
    creditCost: 6500,
    mineralCosts: { cobaltoPuro: 5, plasmaSolido: 3 },
    color: '#F59E0B',
  },
  {
    id: 'arm_t5_pulso',
    branch: 'armamento',
    tier: 5,
    nombre: 'Sobrecarga Balística',
    efecto: '+15 % cadencia y +25 % daño de pulso manual',
    requires: 'arm_t4_plasma',
    creditCost: 16000,
    mineralCosts: { plasmaSolido: 5, isotopoSolar: 3, corazonTitan: 1 },
    color: '#E11D48',
  },
  {
    id: 'arm_t6_keystone',
    branch: 'armamento',
    tier: 6,
    nombre: 'Artillería Apocalipsis',
    efecto: 'Keystone: +35 % daño de cañón y +8 % crítico',
    requires: 'arm_t5_pulso',
    creditCost: 42000,
    mineralCosts: { gravitonita: 4, cristalCrono: 3, arcoEtereo: 2 },
    color: '#FDE047',
  },
  {
    id: 'def_t1_blindaje',
    branch: 'defensa',
    tier: 1,
    nombre: 'Placas Reforzadas',
    efecto: '+20 % casco máximo',
    creditCost: 250,
    mineralCosts: { hierro: 4 },
    color: '#22D3EE',
  },
  {
    id: 'def_t2_condensador',
    branch: 'defensa',
    tier: 2,
    nombre: 'Condensador de Fase',
    efecto: '+20 % escudo máximo',
    requires: 'def_t1_blindaje',
    creditCost: 900,
    mineralCosts: { titanio: 6, ferroNucleo: 2 },
    color: '#22D3EE',
  },
  {
    id: 'def_t3_regenerador',
    branch: 'defensa',
    tier: 3,
    nombre: 'Bucle Regenerativo',
    efecto: '+25 % regeneración de escudo',
    requires: 'def_t2_condensador',
    creditCost: 2400,
    mineralCosts: { ferroNucleo: 4, cobaltoPuro: 3 },
    color: '#67E8F9',
  },
  {
    id: 'def_t4_absorcion',
    branch: 'defensa',
    tier: 4,
    nombre: 'Matriz de Absorción',
    efecto: '+6 % reducción de daño recibido',
    requires: 'def_t3_regenerador',
    creditCost: 6500,
    mineralCosts: { cobaltoPuro: 5, plasmaSolido: 3 },
    color: '#67E8F9',
  },
  {
    id: 'def_t5_aegis',
    branch: 'defensa',
    tier: 5,
    nombre: 'Cúpula Aegis',
    efecto: '+30 % escudo máximo y +20 % regeneración',
    requires: 'def_t4_absorcion',
    creditCost: 16000,
    mineralCosts: { isotopoSolar: 4, reliquiaCobalto: 2 },
    color: '#34D399',
  },
  {
    id: 'def_t6_keystone',
    branch: 'defensa',
    tier: 6,
    nombre: 'Bastión Inmortal',
    efecto: 'Keystone: +40 % casco y escudo, +8 % mitigación',
    requires: 'def_t5_aegis',
    creditCost: 42000,
    mineralCosts: { gravitonita: 4, cristalCrono: 3, coronaEstelar: 2 },
    color: '#FDE047',
  },
  {
    id: 'flo_t1_drones',
    branch: 'flota',
    tier: 1,
    nombre: 'Enlace de Drones',
    efecto: '+18 % daño de drones',
    creditCost: 300,
    mineralCosts: { silicio: 4 },
    color: '#A855F7',
  },
  {
    id: 'flo_t2_escolta',
    branch: 'flota',
    tier: 2,
    nombre: 'Protocolo Escolta',
    efecto: '+18 % daño de flota aliada',
    requires: 'flo_t1_drones',
    creditCost: 1000,
    mineralCosts: { cristal: 5, ferroNucleo: 2 },
    color: '#A855F7',
  },
  {
    id: 'flo_t3_sincronia',
    branch: 'flota',
    tier: 3,
    nombre: 'Sincronía Orbital',
    efecto: '+15 % cadencia de drones',
    requires: 'flo_t2_escolta',
    creditCost: 2600,
    mineralCosts: { ferroNucleo: 4, cobaltoPuro: 3 },
    color: '#E879F9',
  },
  {
    id: 'flo_t4_artilleria',
    branch: 'flota',
    tier: 4,
    nombre: 'Artillería de Escuadra',
    efecto: '+25 % daño de drones y flota',
    requires: 'flo_t3_sincronia',
    creditCost: 7000,
    mineralCosts: { cobaltoPuro: 5, plasmaSolido: 3 },
    color: '#E879F9',
  },
  {
    id: 'flo_t5_enlace',
    branch: 'flota',
    tier: 5,
    nombre: 'Mando Táctico',
    efecto: '+30 % daño de flota aliada',
    requires: 'flo_t4_artilleria',
    creditCost: 18000,
    mineralCosts: { plasmaSolido: 5, isotopoSolar: 4, corazonTitan: 1 },
    color: '#22D3EE',
  },
  {
    id: 'flo_t6_keystone',
    branch: 'flota',
    tier: 6,
    nombre: 'Armada Singular',
    efecto: 'Keystone: +45 % daño total de drones y flota',
    requires: 'flo_t5_enlace',
    creditCost: 45000,
    mineralCosts: { gravitonita: 4, cristalCrono: 3, nucleoAbisal: 2 },
    color: '#FDE047',
  },
  {
    id: 'min_t1_iman',
    branch: 'mineria',
    tier: 1,
    nombre: 'Bobina de Captura',
    efecto: '+35 px radio magnético',
    creditCost: 250,
    mineralCosts: { titanio: 4 },
    color: '#34D399',
  },
  {
    id: 'min_t2_extraccion',
    branch: 'mineria',
    tier: 2,
    nombre: 'Corte Láser Minero',
    efecto: '+15 % valor de créditos en botín',
    requires: 'min_t1_iman',
    creditCost: 900,
    mineralCosts: { cristal: 6, ferroNucleo: 2 },
    color: '#34D399',
  },
  {
    id: 'min_t3_prospeccion',
    branch: 'mineria',
    tier: 3,
    nombre: 'Escáner de Vetas',
    efecto: '+15 % probabilidad de drop raro/épico',
    requires: 'min_t2_extraccion',
    creditCost: 2400,
    mineralCosts: { ferroNucleo: 4, cobaltoPuro: 3 },
    color: '#F59E0B',
  },
  {
    id: 'min_t4_refineria',
    branch: 'mineria',
    tier: 4,
    nombre: 'Refinería Orbital',
    efecto: '+20 % valor de créditos en botín',
    requires: 'min_t3_prospeccion',
    creditCost: 6500,
    mineralCosts: { cobaltoPuro: 5, plasmaSolido: 3 },
    color: '#F59E0B',
  },
  {
    id: 'min_t5_vortice',
    branch: 'mineria',
    tier: 5,
    nombre: 'Vórtice Extractor',
    efecto: '+65 px imán y +20 % drop raro/épico',
    requires: 'min_t4_refineria',
    creditCost: 16000,
    mineralCosts: { plasmaSolido: 5, isotopoSolar: 4, reliquiaCobalto: 2 },
    color: '#22D3EE',
  },
  {
    id: 'min_t6_keystone',
    branch: 'mineria',
    tier: 6,
    nombre: 'Cosecha Cósmica',
    efecto: 'Keystone: +35 % botín y +25 % drop raro/épico',
    requires: 'min_t5_vortice',
    creditCost: 42000,
    mineralCosts: { gravitonita: 4, cristalCrono: 3, singularidad: 1 },
    color: '#FDE047',
  },
];

export const SKILL_TREE_NODES_MAP: Record<SkillNodeId, SkillNodeDefinition> = Object.fromEntries(
  SKILL_TREE_NODES.map((node) => [node.id, node])
) as Record<SkillNodeId, SkillNodeDefinition>;

export const PALETTE = {
  deepSpace: '#070B14',
  panel: '#0D1526',
  border: '#1A2942',
  textPrimary: '#E2EEF8',
  textSecondary: '#94A3B8',
  shipAndDrone: '#22D3EE',
  shield: '#67E8F9',
  asteroidRock: '#2B3B54',
  mineralGold: '#FDE047',
  enemy: '#E11D48',
  boss: '#FF5E3A',
  warning: '#F59E0B',
  positive: '#34D399',
  stellarCore: '#E879F9',
} as const;

export const MINERALS: Record<MineralId, MineralDefinition> = {
  hierro: {
    id: 'hierro',
    nombre: 'Hierro',
    rarity: 'common',
    baseValue: 6,
    color: '#94A3B8',
    iconKey: 'mineral-hierro',
  },
  silicio: {
    id: 'silicio',
    nombre: 'Silicio',
    rarity: 'common',
    baseValue: 9,
    color: '#9EB8D4',
    iconKey: 'mineral-silicio',
  },
  titanio: {
    id: 'titanio',
    nombre: 'Titanio',
    rarity: 'common',
    baseValue: 14,
    color: '#E2EEF8',
    iconKey: 'mineral-titanio',
  },
  cristal: {
    id: 'cristal',
    nombre: 'Cristal',
    rarity: 'common',
    baseValue: 20,
    color: '#67E8F9',
    iconKey: 'mineral-cristal',
  },
  ferroNucleo: {
    id: 'ferroNucleo',
    nombre: 'Ferro-Núcleo',
    rarity: 'rare',
    baseValue: 45,
    sectorId: 1,
    color: '#F59E0B',
    iconKey: 'mineral-ferro-nucleo',
  },
  cobaltoPuro: {
    id: 'cobaltoPuro',
    nombre: 'Cobalto Puro',
    rarity: 'rare',
    baseValue: 110,
    sectorId: 2,
    color: '#22D3EE',
    iconKey: 'mineral-cobalto-puro',
  },
  plasmaSolido: {
    id: 'plasmaSolido',
    nombre: 'Plasma Sólido',
    rarity: 'rare',
    baseValue: 260,
    sectorId: 3,
    color: '#A855F7',
    iconKey: 'mineral-plasma-solido',
  },
  isotopoSolar: {
    id: 'isotopoSolar',
    nombre: 'Isótopo Solar',
    rarity: 'rare',
    baseValue: 620,
    sectorId: 4,
    color: '#FDE047',
    iconKey: 'mineral-isotopo-solar',
  },
  gravitonita: {
    id: 'gravitonita',
    nombre: 'Gravitonita',
    rarity: 'rare',
    baseValue: 1450,
    sectorId: 5,
    color: '#0284C7',
    iconKey: 'mineral-gravitonita',
  },
  cristalCrono: {
    id: 'cristalCrono',
    nombre: 'Cristal Crono',
    rarity: 'rare',
    baseValue: 3400,
    sectorId: 6,
    color: '#34D399',
    iconKey: 'mineral-cristal-crono',
  },
  corazonTitan: {
    id: 'corazonTitan',
    nombre: 'Corazón Titán',
    rarity: 'epic',
    baseValue: 180,
    sectorId: 1,
    color: '#E11D48',
    iconKey: 'mineral-corazon-titan',
  },
  reliquiaCobalto: {
    id: 'reliquiaCobalto',
    nombre: 'Reliquia Cobalto',
    rarity: 'epic',
    baseValue: 440,
    sectorId: 2,
    color: '#67E8F9',
    iconKey: 'mineral-reliquia-cobalto',
  },
  arcoEtereo: {
    id: 'arcoEtereo',
    nombre: 'Arco Etéreo',
    rarity: 'epic',
    baseValue: 1040,
    sectorId: 3,
    color: '#E879F9',
    iconKey: 'mineral-arco-etereo',
  },
  coronaEstelar: {
    id: 'coronaEstelar',
    nombre: 'Corona Estelar',
    rarity: 'epic',
    baseValue: 2480,
    sectorId: 4,
    color: '#FF5E3A',
    iconKey: 'mineral-corona-estelar',
  },
  nucleoAbisal: {
    id: 'nucleoAbisal',
    nombre: 'Núcleo Abisal',
    rarity: 'epic',
    baseValue: 5800,
    sectorId: 5,
    color: '#A855F7',
    iconKey: 'mineral-nucleo-abisal',
  },
  singularidad: {
    id: 'singularidad',
    nombre: 'Singularidad',
    rarity: 'epic',
    baseValue: 13600,
    sectorId: 6,
    color: '#FDE047',
    iconKey: 'mineral-singularidad',
  },
};

export const MINERAL_LIST: MineralDefinition[] = Object.values(MINERALS);

function buildPlanetConfig(params: {
  id: PlanetId;
  nombre: string;
  modificador: SectorModifierId;
  modificadorNombre: string;
  modificadorDescripcion: string;
  rareMineral: RareMineralId;
  epicMineral: EpicMineralId;
  hpMultiplier: number;
  creditMultiplier: number;
  enemigoDano: number;
  enemigoCadenciaSeg: number;
  jefeNombre: string;
  jefeDano: number;
  jefeCadenciaSeg: number;
  theme: PlanetTheme;
}): PlanetConfig {
  return {
    id: params.id,
    nombre: params.nombre,
    modificador: params.modificador,
    modificadorNombre: params.modificadorNombre,
    modificadorDescripcion: params.modificadorDescripcion,
    rareMineral: params.rareMineral,
    epicMineral: params.epicMineral,
    hpMultiplier: params.hpMultiplier,
    creditMultiplier: params.creditMultiplier,
    asteroidePv: Math.round(60 * params.hpMultiplier),
    asteroideRecompensa: Math.round(10 * params.creditMultiplier),
    enemigoPv: Math.round(110 * params.hpMultiplier),
    enemigoDano: params.enemigoDano,
    enemigoCadenciaSeg: params.enemigoCadenciaSeg,
    enemigoRecompensa: Math.round(22 * params.creditMultiplier),
    umbralJefe: 20 + 5 * (params.id - 1),
    jefeNombre: params.jefeNombre,
    jefePv: Math.round(1200 * params.hpMultiplier),
    jefeDano: params.jefeDano,
    jefeCadenciaSeg: params.jefeCadenciaSeg,
    jefeRecompensa: Math.round(220 * params.creditMultiplier),
    theme: params.theme,
  };
}

export const PLANETS: Record<PlanetId, PlanetConfig> = {
  1: buildPlanetConfig({
    id: 1,
    nombre: 'Cinturón de Hierro',
    modificador: 'cinturonEstable',
    modificadorNombre: 'Cinturón Estable',
    modificadorDescripcion: 'Órbitas predecibles sin interferencias ambientales.',
    rareMineral: 'ferroNucleo',
    epicMineral: 'corazonTitan',
    hpMultiplier: 1,
    creditMultiplier: 1,
    enemigoDano: 6,
    enemigoCadenciaSeg: 2.0,
    jefeNombre: 'Perforadora Titán',
    jefeDano: 10,
    jefeCadenciaSeg: 2.0,
    theme: {
      bgCenter: '#0D1526',
      bgEdge: '#070B14',
      asteroidBase: '#1A2942',
      asteroidShade: '#546E8F',
      asteroidVein: '#F59E0B',
      enemyAccent: '#E11D48',
      particleColor: '#FDE047',
      ambientStyle: 'iron_dust',
    },
  }),
  2: buildPlanetConfig({
    id: 2,
    nombre: 'Viento Magnético',
    modificador: 'vientoMagnetico',
    modificadorNombre: 'Viento Magnético',
    modificadorDescripcion: 'Corrientes ionizadas desvían orbes y aceleran el pulso orbital.',
    rareMineral: 'cobaltoPuro',
    epicMineral: 'reliquiaCobalto',
    hpMultiplier: 3.5,
    creditMultiplier: 2.4,
    enemigoDano: 9,
    enemigoCadenciaSeg: 1.85,
    jefeNombre: 'Fragata Cobalto',
    jefeDano: 13,
    jefeCadenciaSeg: 1.85,
    theme: {
      bgCenter: '#0E345A',
      bgEdge: '#070B14',
      asteroidBase: '#0D1526',
      asteroidShade: '#0284C7',
      asteroidVein: '#22D3EE',
      enemyAccent: '#FB7185',
      particleColor: '#67E8F9',
      ambientStyle: 'cobalt_rings',
    },
  }),
  3: buildPlanetConfig({
    id: 3,
    nombre: 'Descarga Estática',
    modificador: 'descargaEstatica',
    modificadorNombre: 'Descarga Estática',
    modificadorDescripcion: 'Tormentas eléctricas sobrealimentan escudos y armas de plasma.',
    rareMineral: 'plasmaSolido',
    epicMineral: 'arcoEtereo',
    hpMultiplier: 11,
    creditMultiplier: 5.5,
    enemigoDano: 12,
    enemigoCadenciaSeg: 1.7,
    jefeNombre: 'Crucero Nebular',
    jefeDano: 16,
    jefeCadenciaSeg: 1.7,
    theme: {
      bgCenter: '#1E113A',
      bgEdge: '#070B14',
      asteroidBase: '#1A2942',
      asteroidShade: '#A855F7',
      asteroidVein: '#22D3EE',
      enemyAccent: '#E11D48',
      particleColor: '#E879F9',
      ambientStyle: 'plasma_motes',
    },
  }),
  4: buildPlanetConfig({
    id: 4,
    nombre: 'Llamarada Solar',
    modificador: 'llamaradaSolar',
    modificadorNombre: 'Llamarada Solar',
    modificadorDescripcion: 'Eyecciones coronales periódicas elevan el calor de combate.',
    rareMineral: 'isotopoSolar',
    epicMineral: 'coronaEstelar',
    hpMultiplier: 34,
    creditMultiplier: 13,
    enemigoDano: 15,
    enemigoCadenciaSeg: 1.6,
    jefeNombre: 'Guardián Solar',
    jefeDano: 20,
    jefeCadenciaSeg: 1.55,
    theme: {
      bgCenter: '#2A0B12',
      bgEdge: '#070B14',
      asteroidBase: '#2A0B12',
      asteroidShade: '#FF5E3A',
      asteroidVein: '#FDE047',
      enemyAccent: '#FF5E3A',
      particleColor: '#F59E0B',
      ambientStyle: 'solar_embers',
    },
  }),
  5: buildPlanetConfig({
    id: 5,
    nombre: 'Pozo de Gravedad',
    modificador: 'pozoGravedad',
    modificadorNombre: 'Pozo de Gravedad',
    modificadorDescripcion: 'Lente gravitacional atrae residuos hacia el horizonte de sucesos.',
    rareMineral: 'gravitonita',
    epicMineral: 'nucleoAbisal',
    hpMultiplier: 105,
    creditMultiplier: 30,
    enemigoDano: 19,
    enemigoCadenciaSeg: 1.5,
    jefeNombre: 'Devorador Abisal',
    jefeDano: 25,
    jefeCadenciaSeg: 1.45,
    theme: {
      bgCenter: '#180B2E',
      bgEdge: '#070B14',
      asteroidBase: '#0D1526',
      asteroidShade: '#A855F7',
      asteroidVein: '#E879F9',
      enemyAccent: '#FB7185',
      particleColor: '#67E8F9',
      ambientStyle: 'gravity_well',
    },
  }),
  6: buildPlanetConfig({
    id: 6,
    nombre: 'Distorsión Temporal',
    modificador: 'distorsionTemporal',
    modificadorNombre: 'Distorsión Temporal',
    modificadorDescripcion: 'Grietas cronológicas alteran el ritmo de disparo y la caída de botín.',
    rareMineral: 'cristalCrono',
    epicMineral: 'singularidad',
    hpMultiplier: 320,
    creditMultiplier: 70,
    enemigoDano: 24,
    enemigoCadenciaSeg: 1.4,
    jefeNombre: 'Cronos Singular',
    jefeDano: 32,
    jefeCadenciaSeg: 1.35,
    theme: {
      bgCenter: '#092424',
      bgEdge: '#070B14',
      asteroidBase: '#0D1526',
      asteroidShade: '#34D399',
      asteroidVein: '#FDE047',
      enemyAccent: '#E879F9',
      particleColor: '#34D399',
      ambientStyle: 'chrono_rifts',
    },
  }),
};

export const PLANET_LIST: PlanetConfig[] = [
  PLANETS[1],
  PLANETS[2],
  PLANETS[3],
  PLANETS[4],
  PLANETS[5],
  PLANETS[6],
];

export const UPGRADE_DEFINITIONS: UpgradeDefinition[] = [
  {
    key: 'danoCanon',
    nombre: 'Daño de cañón',
    descripcion: 'Aumenta el daño por disparo de la nave sin límite superior.',
    baseCost: 25,
    growth: 1.18,
    hitos: [
      { nivel: 10, titulo: 'Cañón gemelo', efecto: '×2,0 daño y 2 proyectiles' },
      { nivel: 20, titulo: 'Salva triple', efecto: '×2,0 daño y 3 proyectiles' },
      { nivel: 30, titulo: 'Sobrecarga balística', efecto: '×2,0 daño de impacto' },
      { nivel: 40, titulo: 'Batería cuántica', efecto: '×2,0 daño de impacto' },
      { nivel: 50, titulo: 'Artillería Titán', efecto: '×2,0 daño de impacto' },
    ],
  },
  {
    key: 'cadencia',
    nombre: 'Cadencia',
    descripcion: 'Aumenta los disparos por segundo del cañón sin límite superior.',
    baseCost: 30,
    growth: 1.18,
    hitos: [
      { nivel: 10, titulo: 'Ráfaga sincronizada', efecto: '×2,0 cadencia de fuego' },
      { nivel: 20, titulo: 'Ciclón balístico', efecto: '×2,0 cadencia de fuego' },
      { nivel: 30, titulo: 'Turbina de plasma', efecto: '×2,0 cadencia de fuego' },
      { nivel: 40, titulo: 'Pulso continuo', efecto: '×2,0 cadencia de fuego' },
      { nivel: 50, titulo: 'Tormenta hiperbólica', efecto: '×2,0 cadencia de fuego' },
    ],
  },
  {
    key: 'cascoEscudo',
    nombre: 'Casco y Escudo',
    descripcion: 'Refuerza el blindaje del casco y la capacidad del escudo.',
    baseCost: 35,
    growth: 1.16,
    hitos: [
      { nivel: 10, titulo: 'Campo Aegis', efecto: '×2,0 escudo máximo' },
      { nivel: 20, titulo: 'Núcleo Titán', efecto: '×2,0 casco y escudo' },
      { nivel: 30, titulo: 'Blindaje cuántico', efecto: '×2,0 escudo y regeneración' },
      { nivel: 40, titulo: 'Muralla estelar', efecto: '×2,0 casco y escudo' },
      { nivel: 50, titulo: 'Bastión singular', efecto: '×2,0 casco y escudo' },
    ],
  },
  {
    key: 'dronApoyo',
    nombre: 'Dron de apoyo',
    descripcion: 'Despliega y potencia drones autónomos orbitales.',
    baseCost: 60,
    growth: 1.18,
    hitos: [
      { nivel: 10, titulo: 'Enjambre orbital', efecto: '×2,0 daño de drones' },
      { nivel: 20, titulo: 'Matriz coordinada', efecto: '×2,0 daño de drones' },
      { nivel: 30, titulo: 'Red de satélites', efecto: '×2,0 daño de drones' },
      { nivel: 40, titulo: 'Colmena táctica', efecto: '×2,0 daño de drones' },
      { nivel: 50, titulo: 'Constelación Titán', efecto: '×2,0 daño de drones' },
    ],
  },
  {
    key: 'reactorIman',
    nombre: 'Reactor Imán',
    descripcion: 'Amplía el radio magnético (+18 px/nv) y el valor de botín (+12 %/nv).',
    baseCost: 30,
    growth: 1.16,
    hitos: [
      { nivel: 5, titulo: 'Auto-Refinado', efecto: 'Refina minerales comunes (+15 %)' },
      { nivel: 10, titulo: 'Vórtice magnético', efecto: '×2,0 valor de botín' },
      { nivel: 20, titulo: 'Atractor estelar', efecto: '×2,0 valor de botín' },
      { nivel: 30, titulo: 'Pozo recolector', efecto: '×2,0 valor de botín' },
      { nivel: 40, titulo: 'Refinería cuántica', efecto: '×2,0 valor de botín' },
      { nivel: 50, titulo: 'Singularidad lucrativa', efecto: '×2,0 valor de botín' },
    ],
  },
];

export const FLEET_DEFINITIONS: FleetShipDefinition[] = [
  {
    key: 'caza',
    nombre: 'Caza interceptor',
    rol: 'Ataque ligero',
    descripcion: 'Escolta ágil que dispara proyectiles rápidos al objetivo más cercano.',
    baseCoste: 350,
    multiplicadorCoste: 1.45,
    danoBase: 28,
    cadencia: 2.2,
    color: '#22D3EE',
    radioOrbita: 68,
  },
  {
    key: 'corbeta',
    nombre: 'Corbeta láser',
    rol: 'Perforación',
    descripcion: 'Nave de medio alcance con disparos de energía que atraviesan 2 objetivos.',
    baseCoste: 750,
    multiplicadorCoste: 1.5,
    danoBase: 85,
    cadencia: 1.1,
    color: '#A855F7',
    radioOrbita: 92,
  },
  {
    key: 'fragata',
    nombre: 'Fragata extractora',
    rol: 'Artillería pesada',
    descripcion: 'Crucero de apoyo que lanza cargas expansivas con daño en área.',
    baseCoste: 1300,
    multiplicadorCoste: 1.55,
    danoBase: 190,
    cadencia: 0.7,
    color: '#F59E0B',
    radioOrbita: 114,
  },
];

export const CONSUMABLE_DEFINITIONS: ConsumableDefinition[] = [
  {
    key: 'sobrecarga',
    nombre: 'Sobrecarga',
    descripcion: '+50 % daño total durante 15 s',
    baseCoste: 160,
    duracionSeg: 15,
    cooldownSeg: 20,
  },
  {
    key: 'reparacion',
    nombre: 'Reparación',
    descripcion: 'Restaura 100 % escudo y casco',
    baseCoste: 120,
    duracionSeg: 0,
    cooldownSeg: 12,
  },
  {
    key: 'emp',
    nombre: 'Bomba EMP',
    descripcion: 'Daño masivo en pantalla y aturde 2,5 s',
    baseCoste: 220,
    duracionSeg: 0,
    cooldownSeg: 16,
  },
];

export const TECH_TREE_NODES: TechNodeDefinition[] = [
  {
    key: 'imanCuantico',
    nombre: 'Imán Cuántico',
    rama: 'Núcleo',
    descripcion: '+140 px de radio magnético y atracción veloz de orbes.',
    costeNucleos: 1,
    requisitos: [],
    col: 1,
    row: 0,
  },
  {
    key: 'rebotes',
    nombre: 'Proyectiles Rebotantes',
    rama: 'Armamento',
    descripcion: 'Los disparos del cañón rebotan 1 vez hacia otro objetivo cercano.',
    costeNucleos: 2,
    requisitos: ['imanCuantico'],
    col: 0,
    row: 1,
  },
  {
    key: 'fisionMineral',
    nombre: 'Fisión Mineral',
    rama: 'Economía',
    descripcion: '+30 % valor de créditos en todos los orbes recogidos.',
    costeNucleos: 2,
    requisitos: ['imanCuantico'],
    col: 1,
    row: 1,
  },
  {
    key: 'escudoReflector',
    nombre: 'Escudo Reflector',
    rama: 'Defensa',
    descripcion: 'Al recibir impacto en escudo, devuelve un pulso de 150 % daño de cañón.',
    costeNucleos: 2,
    requisitos: ['imanCuantico'],
    col: 2,
    row: 1,
  },
  {
    key: 'hazDesintegrador',
    nombre: 'Haz Desintegrador',
    rama: 'Armamento',
    descripcion: 'Cada 6.º disparo emite un láser instantáneo de 3× daño.',
    costeNucleos: 4,
    requisitos: ['rebotes'],
    col: 0,
    row: 2,
  },
  {
    key: 'conversorEstelar',
    nombre: 'Conversor Estelar',
    rama: 'Economía',
    descripcion: 'Los enemigos normales tienen 18 % prob. de soltar 1 Núcleo Estelar.',
    costeNucleos: 4,
    requisitos: ['fisionMineral'],
    col: 1,
    row: 2,
  },
  {
    key: 'sobrecargaFlota',
    nombre: 'Sobrecarga de Flota',
    rama: 'Defensa',
    descripcion: 'Drones y naves de flota obtienen +35 % de daño total.',
    costeNucleos: 4,
    requisitos: ['escudoReflector'],
    col: 2,
    row: 2,
  },
];

export const TALENT_DEFINITIONS: TalentDefinition[] = [
  {
    key: 'calibrePesado',
    nombre: 'Calibre Pesado',
    efecto: '+18 % daño de cañón y pulso manual',
    color: '#22D3EE',
  },
  {
    key: 'turborefrigeracion',
    nombre: 'Turborefrigeración',
    efecto: '+15 % cadencia de disparo',
    color: '#67E8F9',
  },
  {
    key: 'imanHiperespacial',
    nombre: 'Imán Hiperespacial',
    efecto: '+85 px radio magnético y +12 % valor de orbes',
    color: '#F59E0B',
  },
  {
    key: 'matrizCritica',
    nombre: 'Matriz Crítica',
    efecto: '+8 % prob. crítico y +25 % daño crítico',
    color: '#FDE047',
  },
  {
    key: 'escudoRegenerativo',
    nombre: 'Escudo Regenerativo',
    efecto: '+20 % escudo máximo y +35 % regeneración',
    color: '#34D399',
  },
  {
    key: 'maestriaFlota',
    nombre: 'Maestría de Flota',
    efecto: '+22 % daño de drones y flota aliada',
    color: '#A855F7',
  },
];

export const PRESTIGE_NODES: Record<PrestigeNodeId, PrestigeNodeDefinition> = {
  ecoFlota: {
    id: 'ecoFlota',
    nombre: 'Eco de Flota',
    descripcion: '+25 % daño de drones y flota aliada por nivel.',
    baseCost: 1,
    costGrowth: 1.5,
    maxLevel: 10,
    color: '#22D3EE',
  },
  capacitorDoble: {
    id: 'capacitorDoble',
    nombre: 'Capacitor Doble',
    descripcion: '+20 % capacidad y regeneración de escudo por nivel.',
    baseCost: 1,
    costGrowth: 1.5,
    maxLevel: 10,
    color: '#67E8F9',
  },
  resonanciaCritica: {
    id: 'resonanciaCritica',
    nombre: 'Resonancia Crítica',
    descripcion: '+5 % prob. crítico y +25 % daño crítico por nivel.',
    baseCost: 2,
    costGrowth: 1.65,
    maxLevel: 10,
    color: '#FDE047',
  },
  acelerador: {
    id: 'acelerador',
    nombre: 'Acelerador',
    descripcion: '+15 % cadencia de disparo y +15 % botín global por nivel.',
    baseCost: 2,
    costGrowth: 1.65,
    maxLevel: 10,
    color: '#E879F9',
  },
};

export const PRESTIGE_NODE_LIST: PrestigeNodeDefinition[] = [
  PRESTIGE_NODES.ecoFlota,
  PRESTIGE_NODES.capacitorDoble,
  PRESTIGE_NODES.resonanciaCritica,
  PRESTIGE_NODES.acelerador,
];

export const RANDOM_EVENT_DEFINITIONS: RandomEventDefinition[] = [
  {
    key: 'lluviaOro',
    nombre: 'Lluvia de meteoritos de oro',
    descripcion: '×2 valor de orbes y meteoritos dorados con botín extra.',
    duracionSeg: 14,
    color: '#F59E0B',
  },
  {
    key: 'interferenciaMagnetica',
    nombre: 'Interferencia magnética',
    descripcion: 'Imán de nave reducido: ¡barre los orbes con el cursor por +65 % valor!',
    duracionSeg: 12,
    color: '#22D3EE',
  },
  {
    key: 'frenesiCuantico',
    nombre: 'Frenesí cuántico',
    descripcion: '+45 % cadencia de fuego y +25 % prob. de crítico.',
    duracionSeg: 12,
    color: '#67E8F9',
  },
  {
    key: 'fisuraNucleos',
    nombre: 'Fisura de Núcleos',
    descripcion: 'Aparece un Cristal Estelar y +35 % XP en todos los orbes.',
    duracionSeg: 13,
    color: '#E879F9',
  },
  {
    key: 'tormentaIonica',
    nombre: 'Tormenta iónica',
    descripcion: 'Enemigos disparan 35 % más lento · Clic directo inflige 2,2× daño.',
    duracionSeg: 12,
    color: '#FDE047',
  },
];

export const STORAGE_KEY = 'astro-incremental-save-v2';

export function createInitialMineralInventory(): MineralInventory {
  return {
    hierro: 0,
    silicio: 0,
    titanio: 0,
    cristal: 0,
    ferroNucleo: 0,
    cobaltoPuro: 0,
    plasmaSolido: 0,
    isotopoSolar: 0,
    gravitonita: 0,
    cristalCrono: 0,
    corazonTitan: 0,
    reliquiaCobalto: 0,
    arcoEtereo: 0,
    coronaEstelar: 0,
    nucleoAbisal: 0,
    singularidad: 0,
  };
}

export function createInitialMineralProtection(): MineralProtectionMap {
  return {
    hierro: false,
    silicio: false,
    titanio: false,
    cristal: false,
    ferroNucleo: true,
    cobaltoPuro: true,
    plasmaSolido: true,
    isotopoSolar: true,
    gravitonita: true,
    cristalCrono: true,
    corazonTitan: true,
    reliquiaCobalto: true,
    arcoEtereo: true,
    coronaEstelar: true,
    nucleoAbisal: true,
    singularidad: true,
  };
}

export function createInitialSkillNodes(): Record<SkillNodeId, boolean> {
  return Object.fromEntries(
    SKILL_TREE_NODES.map((node) => [node.id, false])
  ) as Record<SkillNodeId, boolean>;
}

export function createInitialSectorMastery(): SectorMasteryMap {
  return {
    1: { kills: 0, rank: 1 },
    2: { kills: 0, rank: 1 },
    3: { kills: 0, rank: 1 },
    4: { kills: 0, rank: 1 },
    5: { kills: 0, rank: 1 },
    6: { kills: 0, rank: 1 },
  };
}

export function createInitialSaveData(): SaveDataV2 {
  return {
    version: 2,
    creditos: 0,
    nucleos: 0,
    fragmentosSingularidad: 0,
    prestigeNodes: {
      ecoFlota: 0,
      capacitorDoble: 0,
      resonanciaCritica: 0,
      acelerador: 0,
    },
    planetaActual: 1,
    planetasDesbloqueados: 1,
    objetivosPorPlaneta: {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
      6: 0,
    },
    minerales: createInitialMineralInventory(),
    proteccionMinerales: createInitialMineralProtection(),
    mejoras: {
      danoCanon: 0,
      cadencia: 0,
      cascoEscudo: 0,
      dronApoyo: 0,
      reactorIman: 0,
    },
    sobremarcha: {
      danoCanon: 0,
      cadencia: 0,
      cascoEscudo: 0,
      dronApoyo: 0,
      reactorIman: 0,
    },
    flota: {
      caza: 0,
      corbeta: 0,
      fragata: 0,
    },
    fleetFormation: 'vanguardia',
    tecnologia: {
      imanCuantico: false,
      rebotes: false,
      hazDesintegrador: false,
      fisionMineral: false,
      conversorEstelar: false,
      escudoReflector: false,
      sobrecargaFlota: false,
    },
    talentos: {
      calibrePesado: 0,
      turborefrigeracion: 0,
      imanHiperespacial: 0,
      matrizCritica: 0,
      escudoRegenerativo: 0,
      maestriaFlota: 0,
    },
    skillNodes: createInitialSkillNodes(),
    pinnedSkillNode: null,
    sectorMastery: createInitialSectorMastery(),
    fiebreMineral: {
      sectorId: 1,
      endsAt: FIEBRE_MINERAL_DURATION_SEC * 1000,
    },
    rango: 1,
    xp: 0,
    prestigioNivel: 0,
    anomaliaDesbloqueada: false,
    maxOleadaAnomalia: 0,
    contratoActivo: null,
    silencio: false,
    tiempoJugadoSegundos: 0,
    estadisticas: {
      objetivosDestruidos: 0,
      asteroidesDestruidos: 0,
      enemigosDestruidos: 0,
      elitesDestruidos: 0,
      jefesDerrotados: 0,
      creditosTotalesGanados: 0,
      nucleosTotalesGanados: 0,
      pulsosManuales: 0,
      eventosCompletados: 0,
      contratosCompletados: 0,
      proyectilesDeflectados: 0,
      mejorRachaOrbes: 0,
      mejorDps: 0,
    },
  };
}
