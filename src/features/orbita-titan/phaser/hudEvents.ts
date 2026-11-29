import type { SpaceGameEngine } from '../game/engine';
import type {
  ActiveRandomEventState,
  ConsumableKey,
  EstadisticasState,
  FleetFormation,
  HudSnapshot,
  MineralInventory,
  MineralProtectionMap,
  PlanetId,
  RenderFrameState,
  SectorContract,
  ShipStats,
  SkillNodeId,
  TacticalEventState,
} from '../game/types';
import { computeGameLayout, type GameLayout, type LayoutOptions } from './layout';

export const HUD_TICK_INTERVAL_MS = 100;
export const HUD_TICK_INTERVAL_SEC = HUD_TICK_INTERVAL_MS / 1000;

export interface EmitterLike {
  emit(event: string | symbol, ...args: unknown[]): unknown;
}

export interface DrawerState {
  readonly drawerOpen: boolean;
  readonly portraitDrawerExpanded: boolean;
}

export interface ResourcesChangedPayload {
  readonly creditos: number;
  readonly nucleos: number;
  readonly fragmentosSingularidad: number;
  readonly minerales: MineralInventory;
  readonly proteccionMinerales: MineralProtectionMap;
  readonly planetaActual: PlanetId;
  readonly planetasDesbloqueados: PlanetId;
  readonly objetivosPorPlaneta: Record<PlanetId, number>;
  readonly anomaliaActiva: boolean;
  readonly oleadaAnomalia: number;
  readonly anomalyWaveKills: number;
  readonly rango: number;
  readonly xp: number;
  readonly xpSiguiente: number;
  readonly prestigioNivel: number;
  readonly pinnedSkillNode: SkillNodeId | null;
  readonly skillNodes: Record<SkillNodeId, boolean>;
  readonly contratoActivo: SectorContract | null;
  readonly autoRefinadoActivo: boolean;
  readonly silencio: boolean;
  readonly tiempoJugadoSegundos: number;
  readonly estadisticas: EstadisticasState;
  readonly stats: ShipStats;
}

export interface BossHudInfo {
  readonly id: number;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly phase: 1 | 2;
  readonly stunRemaining: number;
  readonly sweepTelegraphRemaining: number;
}

export interface BossUpdatedPayload {
  readonly boss: BossHudInfo | null;
  readonly planetaActual: PlanetId;
  readonly objetivosPorPlaneta: Record<PlanetId, number>;
  readonly anomaliaActiva: boolean;
  readonly oleadaAnomalia: number;
  readonly anomalyWaveKills: number;
  readonly activeEvent: ActiveRandomEventState | null;
  readonly tacticalEvent: TacticalEventState | null;
  readonly alertaTexto: string | null;
}

export interface CooldownsTickPayload {
  readonly escudoActual: number;
  readonly escudoMax: number;
  readonly cascoActual: number;
  readonly cascoMax: number;
  readonly deflectorCooldown: number;
  readonly deflectorMaxCooldown: number;
  readonly novaCharge: number;
  readonly novaActiveRemaining: number;
  readonly fleetFormation: FleetFormation;
  readonly consumableCooldowns: Record<ConsumableKey, number>;
  readonly sobrecargaRestanteSeg: number;
  readonly manualPulseCooldown: number;
  readonly pointDefenseCooldown: number;
  readonly lockedTargetId: number | null;
  readonly objetivoFijadoNombre: string | null;
  readonly orbCombo: number;
  readonly orbComboTimer: number;
  readonly autoRefinadoActivo: boolean;
  readonly alertaTexto: string | null;
}

export interface HudEventMap {
  'resources:changed': ResourcesChangedPayload;
  'boss:updated': BossUpdatedPayload;
  'cooldowns:tick': CooldownsTickPayload;
  'drawer:changed': DrawerState;
}

export type HudEventKey = keyof HudEventMap;
type HudEventHandler<K extends HudEventKey> = (payload: HudEventMap[K]) => void;

function buildResourcesPayload(snap: HudSnapshot, frame: RenderFrameState): ResourcesChangedPayload {
  return {
    creditos: snap.creditos,
    nucleos: snap.nucleos,
    fragmentosSingularidad: snap.fragmentosSingularidad,
    minerales: snap.minerales,
    proteccionMinerales: snap.proteccionMinerales,
    planetaActual: snap.planetaActual,
    planetasDesbloqueados: snap.planetasDesbloqueados,
    objetivosPorPlaneta: snap.objetivosPorPlaneta,
    anomaliaActiva: snap.anomaliaActiva,
    oleadaAnomalia: snap.oleadaAnomalia,
    anomalyWaveKills: frame.anomalyWaveKills,
    rango: snap.rango,
    xp: snap.xp,
    xpSiguiente: snap.xpSiguiente,
    prestigioNivel: snap.prestigioNivel,
    pinnedSkillNode: snap.pinnedSkillNode,
    skillNodes: snap.skillNodes,
    contratoActivo: snap.contratoActivo,
    autoRefinadoActivo: snap.stats.autoRefinadoActivo,
    silencio: snap.silencio,
    tiempoJugadoSegundos: snap.tiempoJugadoSegundos,
    estadisticas: snap.estadisticas,
    stats: snap.stats,
  };
}

function buildBossPayload(snap: HudSnapshot, frame: RenderFrameState): BossUpdatedPayload {
  const bossTarget = frame.targets.find((t) => t.kind === 'jefe');
  const boss: BossHudInfo | null = bossTarget
    ? {
        id: bossTarget.id,
        name: bossTarget.name,
        hp: Math.max(0, bossTarget.hp),
        maxHp: bossTarget.maxHp,
        phase: bossTarget.bossPhase ?? 1,
        stunRemaining: bossTarget.bossStunRemaining ?? 0,
        sweepTelegraphRemaining: bossTarget.bossSweepTelegraphRemaining ?? 0,
      }
    : null;

  return {
    boss,
    planetaActual: snap.planetaActual,
    objetivosPorPlaneta: snap.objetivosPorPlaneta,
    anomaliaActiva: snap.anomaliaActiva,
    oleadaAnomalia: snap.oleadaAnomalia,
    anomalyWaveKills: frame.anomalyWaveKills,
    activeEvent: snap.eventoActivo,
    tacticalEvent: snap.tacticalEvent,
    alertaTexto: snap.alertaTexto,
  };
}

function buildCooldownsPayload(snap: HudSnapshot, frame: RenderFrameState): CooldownsTickPayload {
  return {
    escudoActual: snap.escudoActual,
    escudoMax: snap.stats.escudoMax,
    cascoActual: snap.cascoActual,
    cascoMax: snap.stats.cascoMax,
    deflectorCooldown: snap.deflectorCooldown,
    deflectorMaxCooldown: snap.deflectorMaxCooldown,
    novaCharge: snap.novaCharge,
    novaActiveRemaining: snap.novaActiveRemaining,
    fleetFormation: snap.fleetFormation,
    consumableCooldowns: snap.consumableCooldowns,
    sobrecargaRestanteSeg: snap.sobrecargaRestanteSeg,
    manualPulseCooldown: snap.manualPulseCooldown,
    pointDefenseCooldown: snap.pointDefenseCooldown,
    lockedTargetId: frame.lockedTargetId,
    objetivoFijadoNombre: snap.objetivoFijadoNombre,
    orbCombo: frame.orbCombo,
    orbComboTimer: frame.orbComboTimer,
    autoRefinadoActivo: snap.stats.autoRefinadoActivo,
    alertaTexto: snap.alertaTexto,
  };
}

function resourcesSignature(p: ResourcesChangedPayload): string {
  let mineralSum = 0;
  for (const val of Object.values(p.minerales)) {
    mineralSum += val;
  }
  let skillCount = 0;
  for (const unlocked of Object.values(p.skillNodes)) {
    if (unlocked) skillCount += 1;
  }
  const contractSig = p.contratoActivo
    ? `${p.contratoActivo.id}:${p.contratoActivo.progreso}:${p.contratoActivo.meta}`
    : 'none';
  return [
    Math.floor(p.creditos),
    p.nucleos,
    p.fragmentosSingularidad,
    mineralSum,
    p.planetaActual,
    p.objetivosPorPlaneta[p.planetaActual],
    p.anomaliaActiva ? 1 : 0,
    p.oleadaAnomalia,
    p.anomalyWaveKills,
    p.rango,
    Math.floor(p.xp),
    p.pinnedSkillNode ?? 'none',
    skillCount,
    contractSig,
    p.silencio ? 1 : 0,
    p.autoRefinadoActivo ? 1 : 0,
  ].join('|');
}

function bossSignature(p: BossUpdatedPayload): string {
  const bossSig = p.boss
    ? `${p.boss.id}:${Math.round(p.boss.hp)}:${p.boss.maxHp}:${p.boss.phase}:${p.boss.sweepTelegraphRemaining > 0 ? 1 : 0}`
    : 'none';
  const evSig = p.activeEvent
    ? `${p.activeEvent.key}:${Math.ceil(p.activeEvent.remainingSec)}`
    : 'none';
  const tacSig = p.tacticalEvent
    ? `${p.tacticalEvent.type}:${p.tacticalEvent.remainingNodes}:${Math.ceil(p.tacticalEvent.remainingSec)}`
    : 'none';
  return [
    bossSig,
    p.planetaActual,
    p.objetivosPorPlaneta[p.planetaActual],
    p.anomaliaActiva ? 1 : 0,
    p.oleadaAnomalia,
    p.anomalyWaveKills,
    evSig,
    tacSig,
    p.alertaTexto ?? '',
  ].join('|');
}

function cooldownsSignature(p: CooldownsTickPayload): string {
  return [
    Math.round(p.escudoActual),
    Math.round(p.escudoMax),
    Math.round(p.cascoActual),
    Math.round(p.cascoMax),
    p.deflectorCooldown.toFixed(1),
    Math.floor(p.novaCharge),
    p.novaActiveRemaining > 0 ? 1 : 0,
    p.fleetFormation,
    p.consumableCooldowns.sobrecarga.toFixed(1),
    p.consumableCooldowns.reparacion.toFixed(1),
    p.consumableCooldowns.emp.toFixed(1),
    Math.ceil(p.sobrecargaRestanteSeg),
    p.lockedTargetId ?? 'auto',
    p.orbCombo,
    Math.ceil(p.orbComboTimer),
    p.autoRefinadoActivo ? 1 : 0,
    p.alertaTexto ?? '',
  ].join('|');
}

export class HudEventBridge {
  private readonly listeners = new Map<HudEventKey, Set<HudEventHandler<HudEventKey>>>();
  private mirrorEmitter: EmitterLike | null = null;
  private elapsedMs = 0;
  private lastResourcesSig = '';
  private lastBossSig = '';
  private lastCooldownsSig = '';
  private drawerOpen = true;
  private portraitDrawerExpanded = false;

  attachMirrorEmitter(emitter: EmitterLike | null): void {
    this.mirrorEmitter = emitter;
  }

  on<K extends HudEventKey>(event: K, handler: HudEventHandler<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const typed = handler as HudEventHandler<HudEventKey>;
    set.add(typed);
    return () => this.off(event, handler);
  }

  off<K extends HudEventKey>(event: K, handler: HudEventHandler<K>): void {
    this.listeners.get(event)?.delete(handler as HudEventHandler<HudEventKey>);
  }

  emit<K extends HudEventKey>(event: K, payload: HudEventMap[K]): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      for (const handler of [...handlers]) {
        handler(payload);
      }
    }
    this.mirrorEmitter?.emit(event, payload);
  }

  getDrawerState(): DrawerState {
    return {
      drawerOpen: this.drawerOpen,
      portraitDrawerExpanded: this.portraitDrawerExpanded,
    };
  }

  setDrawerOpen(open: boolean): void {
    if (this.drawerOpen === open) return;
    this.drawerOpen = open;
    this.emit('drawer:changed', this.getDrawerState());
  }

  toggleDrawerOpen(): boolean {
    this.setDrawerOpen(!this.drawerOpen);
    return this.drawerOpen;
  }

  setPortraitDrawerExpanded(expanded: boolean): void {
    if (this.portraitDrawerExpanded === expanded) return;
    this.portraitDrawerExpanded = expanded;
    this.emit('drawer:changed', this.getDrawerState());
  }

  togglePortraitDrawerExpanded(): boolean {
    this.setPortraitDrawerExpanded(!this.portraitDrawerExpanded);
    return this.portraitDrawerExpanded;
  }

  computeEffectiveLayout(baseLayout: GameLayout): GameLayout {
    const options: LayoutOptions = {
      drawerOpen: this.drawerOpen,
      portraitDrawerExpanded: this.portraitDrawerExpanded,
    };
    return computeGameLayout(baseLayout.width, baseLayout.height, baseLayout.isTitle, options);
  }

  reset(): void {
    this.elapsedMs = 0;
    this.lastResourcesSig = '';
    this.lastBossSig = '';
    this.lastCooldownsSig = '';
  }

  emitImmediate(engine: SpaceGameEngine): boolean {
    this.elapsedMs = 0;
    return this.flushFromEngine(engine, true);
  }

  stepAndEmit(engine: SpaceGameEngine, dtSec: number): boolean {
    const safeDtMs = Math.max(0, dtSec * 1000);
    this.elapsedMs += safeDtMs;
    if (this.elapsedMs < HUD_TICK_INTERVAL_MS) {
      return false;
    }
    this.elapsedMs %= HUD_TICK_INTERVAL_MS;
    return this.flushFromEngine(engine, false);
  }

  private flushFromEngine(engine: SpaceGameEngine, forceAll: boolean): boolean {
    const snap = engine.getSnapshot();
    const frame = engine.getRenderFrameState();
    let emittedAny = false;

    const resources = buildResourcesPayload(snap, frame);
    const resSig = resourcesSignature(resources);
    if (forceAll || resSig !== this.lastResourcesSig) {
      this.lastResourcesSig = resSig;
      this.emit('resources:changed', resources);
      emittedAny = true;
    }

    const boss = buildBossPayload(snap, frame);
    const bossSig = bossSignature(boss);
    if (forceAll || bossSig !== this.lastBossSig) {
      this.lastBossSig = bossSig;
      this.emit('boss:updated', boss);
      emittedAny = true;
    }

    const cooldowns = buildCooldownsPayload(snap, frame);
    const cdSig = cooldownsSignature(cooldowns);
    if (forceAll || cdSig !== this.lastCooldownsSig) {
      this.lastCooldownsSig = cdSig;
      this.emit('cooldowns:tick', cooldowns);
      emittedAny = true;
    }

    return emittedAny;
  }
}

export const hudEvents = new HudEventBridge();
