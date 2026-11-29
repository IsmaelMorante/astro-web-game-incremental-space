import {
  PALETTE,
  SHIP_X,
  SHIP_Y,
  type CombatTarget,
  type PlanetId,
  type RenderFrameState,
} from '../game/types';

export const TRAUMA_DECAY_PER_SEC = 1.8;
export const MAX_SHAKE_OFFSET_PX = 14;
export const HIT_FLASH_DURATION_SEC = 0.06;
export const RECOIL_SPRING_K = 180;
export const RECOIL_SPRING_D = 18;
export const SCREEN_SHAKE_STORAGE_KEY = 'orbita-titan-screen-shake-v1';

let fallbackScreenShakeEnabled = true;

function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    const storage = window.localStorage;
    if (
      !storage ||
      typeof storage.getItem !== 'function' ||
      typeof storage.setItem !== 'function'
    ) {
      return null;
    }
    return storage;
  } catch {
    return null;
  }
}

export function isScreenShakeEnabled(): boolean {
  const storage = getSafeStorage();
  if (storage) {
    try {
      const raw = storage.getItem(SCREEN_SHAKE_STORAGE_KEY);
      if (raw === 'false' || raw === '0') return false;
      if (raw === 'true' || raw === '1') return true;
    } catch {
      return fallbackScreenShakeEnabled;
    }
  }
  return fallbackScreenShakeEnabled;
}

export function setScreenShakeEnabled(enabled: boolean): void {
  const next = Boolean(enabled);
  fallbackScreenShakeEnabled = next;
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(SCREEN_SHAKE_STORAGE_KEY, next ? 'true' : 'false');
  } catch {
    return;
  }
}

export const HITSTOP_DURATIONS_SEC = {
  minorCritOrElite: 0.028,
  weakpointBreak: 0.055,
  deflectorCounter: 0.065,
  bossKillOrNova: 0.095,
} as const;

export interface ScheduledExplosion {
  readonly x: number;
  readonly y: number;
  readonly delaySec: number;
  readonly scale: number;
}

export interface PointEvent {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

export interface FrameFeedbackEvents {
  readonly shakeOffsetX: number;
  readonly shakeOffsetY: number;
  readonly recoilOffsetX: number;
  readonly recoilOffsetY: number;
  readonly shipFlashing: boolean;
  readonly hitStopActive: boolean;
  readonly ionZapHits: readonly PointEvent[];
  readonly lootBursts: readonly PointEvent[];
  readonly deflectorImplosion: boolean;
  readonly explosions: readonly ScheduledExplosion[];
}

interface TargetSnapshot {
  readonly id: number;
  readonly kind: CombatTarget['kind'];
  readonly x: number;
  readonly y: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly hitFlash: number;
  readonly eliteTrait: CombatTarget['eliteTrait'];
  readonly bossPhase: 1 | 2;
  readonly destroyedWeakpoints: ReadonlySet<number>;
}

interface OrbSnapshot {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly kind: 'mineral' | 'valioso' | 'nucleo';
  readonly magnetized: boolean;
}

export class GameFeelController {
  private trauma = 0;
  private shakeClock = 0;
  private hitStopRemaining = 0;

  private recoilX = 0;
  private recoilY = 0;
  private recoilVx = 0;
  private recoilVy = 0;

  private shipFlashRemaining = 0;
  private readonly targetFlashRemaining = new Map<number, number>();

  private initialized = false;
  private prevPlanet: PlanetId = 1;
  private prevAnomalia = false;
  private prevCasco = 0;
  private prevShipHitFlash = 0;
  private prevDeflectorCooldown = 0;
  private prevNovaRemaining = 0;
  private prevEngineShake = 0;
  private prevTargets = new Map<number, TargetSnapshot>();
  private prevOrbs = new Map<number, OrbSnapshot>();
  private prevProjectileIds = new Set<number>();
  private prevBeamKeys = new Set<string>();
  private prevCritCount = 0;

  addTrauma(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  triggerHitStop(durationSec: number, allowEscalate = false): void {
    if (!Number.isFinite(durationSec) || durationSec <= 0) return;
    if (this.hitStopRemaining > 0 && !allowEscalate) return;
    if (durationSec > this.hitStopRemaining) {
      this.hitStopRemaining = durationSec;
    }
  }

  isHitStopped(): boolean {
    return this.hitStopRemaining > 0;
  }

  isTargetFlashing(targetId: number): boolean {
    return (this.targetFlashRemaining.get(targetId) ?? 0) > 0;
  }

  getTrauma(): number {
    return this.trauma;
  }

  reset(): void {
    this.trauma = 0;
    this.shakeClock = 0;
    this.hitStopRemaining = 0;
    this.recoilX = 0;
    this.recoilY = 0;
    this.recoilVx = 0;
    this.recoilVy = 0;
    this.shipFlashRemaining = 0;
    this.targetFlashRemaining.clear();
    this.initialized = false;
    this.prevTargets.clear();
    this.prevOrbs.clear();
    this.prevProjectileIds.clear();
    this.prevBeamKeys.clear();
    this.prevCritCount = 0;
  }

  update(state: RenderFrameState, rawDt: number): FrameFeedbackEvents {
    const dt = Math.max(0, Math.min(0.1, rawDt));

    if (!this.initialized) {
      this.captureBaseline(state);
      return this.buildOutput(false, [], [], false, []);
    }

    // Real-time decay for hit-stop, trauma shake, hit-flash, and recoil spring
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - dt);
    }
    this.stepTrauma(dt);
    this.stepFlashes(dt);
    this.stepRecoilSpring(dt);

    const ionZapHits: PointEvent[] = [];
    const lootBursts: PointEvent[] = [];
    const explosions: ScheduledExplosion[] = [];
    let deflectorImplosion = false;

    const sectorChanged =
      state.planetaActual !== this.prevPlanet || state.anomaliaActiva !== this.prevAnomalia;
    const playerHullReset =
      this.prevCasco < state.stats.cascoMax &&
      state.cascoActual === state.stats.cascoMax &&
      state.shipHitFlash > 0.9;

    this.processShipHit(state);
    this.processNovaTrigger(state);
    deflectorImplosion = this.processDeflector(state);
    this.processShotsAndBeams(state, ionZapHits);
    this.processTargets(state, sectorChanged, playerHullReset, ionZapHits, explosions);
    this.processCritTexts(state);
    this.processOrbs(state, sectorChanged, lootBursts);

    if (state.shakeIntensity > this.prevEngineShake + 1.5) {
      this.addTrauma(Math.min(0.45, state.shakeIntensity / 22));
    }

    this.captureBaseline(state);

    return this.buildOutput(
      this.hitStopRemaining > 0 || state.hitstopTimer > 0,
      ionZapHits,
      lootBursts,
      deflectorImplosion,
      explosions
    );
  }

  private stepTrauma(dt: number): void {
    if (this.trauma <= 0) {
      this.shakeClock = 0;
      return;
    }
    this.trauma = Math.max(0, this.trauma - TRAUMA_DECAY_PER_SEC * dt);
    this.shakeClock += dt * 30;
  }

  private stepFlashes(dt: number): void {
    if (this.shipFlashRemaining > 0) {
      this.shipFlashRemaining = Math.max(0, this.shipFlashRemaining - dt);
    }
    for (const [id, remaining] of this.targetFlashRemaining.entries()) {
      const next = remaining - dt;
      if (next <= 0) {
        this.targetFlashRemaining.delete(id);
      } else {
        this.targetFlashRemaining.set(id, next);
      }
    }
  }

  private stepRecoilSpring(dt: number): void {
    if (
      this.recoilX === 0 &&
      this.recoilY === 0 &&
      this.recoilVx === 0 &&
      this.recoilVy === 0
    ) {
      return;
    }

    const ax = -RECOIL_SPRING_K * this.recoilX - RECOIL_SPRING_D * this.recoilVx;
    const ay = -RECOIL_SPRING_K * this.recoilY - RECOIL_SPRING_D * this.recoilVy;
    this.recoilVx += ax * dt;
    this.recoilVy += ay * dt;
    this.recoilX += this.recoilVx * dt;
    this.recoilY += this.recoilVy * dt;

    const mag = Math.hypot(this.recoilX, this.recoilY);
    if (mag > 12) {
      const clampScale = 12 / mag;
      this.recoilX *= clampScale;
      this.recoilY *= clampScale;
    }

    if (mag < 0.05 && Math.hypot(this.recoilVx, this.recoilVy) < 0.5) {
      this.recoilX = 0;
      this.recoilY = 0;
      this.recoilVx = 0;
      this.recoilVy = 0;
    }
  }

  private applyShipRecoil(angle: number, impulse: number): void {
    this.recoilVx -= Math.cos(angle) * impulse;
    this.recoilVy -= Math.sin(angle) * impulse;
  }

  private processShipHit(state: RenderFrameState): void {
    if (state.shipHitFlash > this.prevShipHitFlash + 0.25) {
      this.shipFlashRemaining = HIT_FLASH_DURATION_SEC;
      this.addTrauma(0.35);
    }
  }

  private processNovaTrigger(state: RenderFrameState): void {
    if (state.novaActiveRemaining > 1.5 && this.prevNovaRemaining <= 0.1) {
      this.addTrauma(1.0);
      this.triggerHitStop(HITSTOP_DURATIONS_SEC.bossKillOrNova, true);
    }
  }

  private processDeflector(state: RenderFrameState): boolean {
    const justTriggered =
      state.deflectorCooldown > this.prevDeflectorCooldown + 1.0 && this.prevDeflectorCooldown <= 0.25;
    if (!justTriggered) return false;

    const counteredBossOrShield = state.floatingTexts.some(
      (ft) =>
        ft.life >= ft.maxLife - 0.06 &&
        (ft.text.includes('CONTRAATAQUE') || ft.text.includes('Deflector:'))
    );
    if (counteredBossOrShield) {
      this.addTrauma(0.52);
      this.triggerHitStop(HITSTOP_DURATIONS_SEC.deflectorCounter, true);
    } else {
      this.addTrauma(0.24);
    }
    return true;
  }

  private processShotsAndBeams(state: RenderFrameState, ionZapHits: PointEvent[]): void {
    let firedShipShot = false;
    let firedManual = false;

    for (const p of state.projectiles) {
      if (this.prevProjectileIds.has(p.id)) continue;
      if (!p.fromPlayer) continue;
      if (p.sourceKind === 'ship') firedShipShot = true;
      if (p.sourceKind === 'manual') firedManual = true;
    }

    if (firedManual) {
      this.applyShipRecoil(state.shipAngle, 145);
    } else if (firedShipShot) {
      this.applyShipRecoil(state.shipAngle, 82);
    }

    for (const beam of state.beams) {
      const key = `${Math.round(beam.x1)}:${Math.round(beam.y1)}:${Math.round(beam.x2)}:${Math.round(beam.y2)}:${beam.color}`;
      if (this.prevBeamKeys.has(key)) continue;
      if (beam.life < beam.maxLife - 0.05) continue;

      if (Math.hypot(beam.x1 - SHIP_X, beam.y1 - SHIP_Y) <= 32) {
        this.applyShipRecoil(state.shipAngle, 130);
      }
      if (beam.color === PALETTE.shield && beam.width >= 3.0) {
        this.addTrauma(0.45);
        this.triggerHitStop(HITSTOP_DURATIONS_SEC.deflectorCounter, true);
      }
      ionZapHits.push({ x: beam.x2, y: beam.y2, scale: 0.6 });
    }
  }

  private processTargets(
    state: RenderFrameState,
    sectorChanged: boolean,
    playerHullReset: boolean,
    ionZapHits: PointEvent[],
    explosions: ScheduledExplosion[]
  ): void {
    const aliveIds = new Set<number>();

    for (const t of state.targets) {
      aliveIds.add(t.id);
      const prev = this.prevTargets.get(t.id);
      if (!prev) continue;

      const tookDamage = t.hp < prev.hp || t.hitFlash > prev.hitFlash + 0.25;
      if (tookDamage) {
        this.targetFlashRemaining.set(t.id, HIT_FLASH_DURATION_SEC);
        ionZapHits.push({
          x: t.x,
          y: t.y,
          scale: t.kind === 'jefe' ? 0.65 : 0.48,
        });
      }

      if (t.kind === 'jefe') {
        this.checkBossTransitions(t, prev, explosions);
      }
    }

    if (sectorChanged || playerHullReset) {
      this.targetFlashRemaining.clear();
      return;
    }

    for (const [id, prev] of this.prevTargets.entries()) {
      if (aliveIds.has(id)) continue;
      this.targetFlashRemaining.delete(id);
      this.handleTargetDestroyed(prev, explosions);
    }
  }

  private checkBossTransitions(
    boss: CombatTarget,
    prev: TargetSnapshot,
    explosions: ScheduledExplosion[]
  ): void {
    if ((boss.bossPhase ?? 1) === 2 && prev.bossPhase === 1) {
      this.addTrauma(0.68);
      explosions.push({ x: boss.x, y: boss.y, delaySec: 0, scale: 0.72 });
    }

    const weakpoints = boss.bossWeakpoints;
    if (!weakpoints) return;

    for (const wp of weakpoints) {
      if (!wp.destroyed || prev.destroyedWeakpoints.has(wp.id)) continue;
      const wpAngle = boss.rotation + wp.offsetAngle;
      const wpX = boss.x + Math.cos(wpAngle) * wp.offsetDist;
      const wpY = boss.y + Math.sin(wpAngle) * wp.offsetDist;
      this.addTrauma(0.62);
      this.triggerHitStop(HITSTOP_DURATIONS_SEC.weakpointBreak, true);
      explosions.push({ x: wpX, y: wpY, delaySec: 0, scale: 0.58 });
    }
  }

  private handleTargetDestroyed(
    prev: TargetSnapshot,
    explosions: ScheduledExplosion[]
  ): void {
    if (prev.kind === 'jefe') {
      this.addTrauma(1.0);
      this.triggerHitStop(HITSTOP_DURATIONS_SEC.bossKillOrNova, true);
      explosions.push(
        { x: prev.x - 16, y: prev.y - 12, delaySec: 0, scale: 0.8 },
        { x: prev.x + 18, y: prev.y + 10, delaySec: 0.14, scale: 0.85 },
        { x: prev.x, y: prev.y, delaySec: 0.29, scale: 1.05 }
      );
      return;
    }

    if (prev.kind === 'enemigo') {
      if (prev.eliteTrait) {
        this.addTrauma(0.48);
        this.triggerHitStop(HITSTOP_DURATIONS_SEC.minorCritOrElite, false);
        explosions.push({ x: prev.x, y: prev.y, delaySec: 0, scale: 0.75 });
      } else {
        this.addTrauma(0.24);
        explosions.push({ x: prev.x, y: prev.y, delaySec: 0, scale: 0.56 });
      }
      return;
    }

    this.addTrauma(0.14);
    explosions.push({ x: prev.x, y: prev.y, delaySec: 0, scale: 0.45 });
  }

  private countCritTexts(floatingTexts: RenderFrameState['floatingTexts']): number {
    let count = 0;
    for (const ft of floatingTexts) {
      if (ft.text.startsWith('¡') && ft.text.endsWith('!')) {
        count += 1;
      }
    }
    return count;
  }

  private processCritTexts(state: RenderFrameState): void {
    const activeCritCount = this.countCritTexts(state.floatingTexts);
    if (activeCritCount > this.prevCritCount) {
      this.addTrauma(0.16);
      this.triggerHitStop(HITSTOP_DURATIONS_SEC.minorCritOrElite, false);
    }
    this.prevCritCount = activeCritCount;
  }

  private processOrbs(
    state: RenderFrameState,
    sectorChanged: boolean,
    lootBursts: PointEvent[]
  ): void {
    if (sectorChanged) return;

    const activeOrbIds = new Set<number>();
    for (const orb of state.orbs) {
      activeOrbIds.add(orb.id);
    }

    for (const [id, prev] of this.prevOrbs.entries()) {
      if (activeOrbIds.has(id)) continue;
      if (!prev.magnetized && Math.hypot(prev.x - SHIP_X, prev.y - SHIP_Y) > 65) continue;
      lootBursts.push({
        x: prev.x,
        y: prev.y,
        scale: prev.kind === 'nucleo' ? 0.62 : 0.44,
      });
    }
  }

  private captureBaseline(state: RenderFrameState): void {
    this.initialized = true;
    this.prevPlanet = state.planetaActual;
    this.prevAnomalia = state.anomaliaActiva;
    this.prevCasco = state.cascoActual;
    this.prevShipHitFlash = state.shipHitFlash;
    this.prevDeflectorCooldown = state.deflectorCooldown;
    this.prevNovaRemaining = state.novaActiveRemaining;
    this.prevEngineShake = state.shakeIntensity;

    this.prevTargets.clear();
    for (const t of state.targets) {
      const destroyedWeakpoints = new Set<number>();
      for (const wp of t.bossWeakpoints ?? []) {
        if (wp.destroyed) destroyedWeakpoints.add(wp.id);
      }
      this.prevTargets.set(t.id, {
        id: t.id,
        kind: t.kind,
        x: t.x,
        y: t.y,
        hp: t.hp,
        maxHp: t.maxHp,
        hitFlash: t.hitFlash,
        eliteTrait: t.eliteTrait,
        bossPhase: t.bossPhase ?? 1,
        destroyedWeakpoints,
      });
    }

    this.prevOrbs.clear();
    for (const orb of state.orbs) {
      this.prevOrbs.set(orb.id, {
        id: orb.id,
        x: orb.x,
        y: orb.y,
        kind: orb.kind,
        magnetized: orb.magnetized,
      });
    }

    this.prevProjectileIds.clear();
    for (const p of state.projectiles) {
      this.prevProjectileIds.add(p.id);
    }

    this.prevBeamKeys.clear();
    for (const b of state.beams) {
      this.prevBeamKeys.add(
        `${Math.round(b.x1)}:${Math.round(b.y1)}:${Math.round(b.x2)}:${Math.round(b.y2)}:${b.color}`
      );
    }

    this.prevCritCount = this.countCritTexts(state.floatingTexts);
  }

  private buildOutput(
    hitStopActive: boolean,
    ionZapHits: readonly PointEvent[],
    lootBursts: readonly PointEvent[],
    deflectorImplosion: boolean,
    explosions: readonly ScheduledExplosion[]
  ): FrameFeedbackEvents {
    const shake = isScreenShakeEnabled() ? this.trauma * this.trauma : 0;
    const shakeOffsetX =
      shake > 0 ? MAX_SHAKE_OFFSET_PX * shake * Math.sin(this.shakeClock * 1.7) : 0;
    const shakeOffsetY =
      shake > 0 ? MAX_SHAKE_OFFSET_PX * shake * Math.sin(this.shakeClock * 2.3) : 0;

    return {
      shakeOffsetX,
      shakeOffsetY,
      recoilOffsetX: this.recoilX,
      recoilOffsetY: this.recoilY,
      shipFlashing: this.shipFlashRemaining > 0,
      hitStopActive,
      ionZapHits,
      lootBursts,
      deflectorImplosion,
      explosions,
    };
  }
}
