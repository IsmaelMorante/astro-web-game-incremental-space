import Phaser from 'phaser';
import type { FleetUnitState } from '../game/entities';
import { getFormationModifiers } from '../game/formulas';
import {
  ART_SCALE,
  DEFLECTOR_PULSE_RADIUS,
  FLEET_DEFINITIONS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  MINERALS,
  PALETTE,
  PLANETS,
  SHIP_X,
  SHIP_Y,
  type CombatTarget,
  type FloatingText,
  type LootOrb,
  type Particle,
  type Projectile,
  type RenderFrameState,
  type StationTier,
} from '../game/types';
import { ArenaBackdrop, snapToArtGrid, type ViewportBounds } from './ArenaBackdrop';
import { ArenaVfxPool } from './ArenaVfxPool';
import {
  fleetShipSpriteKey,
  mineralTextureKey,
  type DropSpriteKey,
  type FleetSpriteKey,
} from './assetKeys';
import { GameFeelController, type FrameFeedbackEvents } from './GameFeelController';
import { computeGameLayout, type GameLayout } from './layout';

const MAX_FLOATING_POOL = 64;
const MAX_ELITE_POOL = 8;
const STATION_EVO_DURATION_SEC = 0.55;

const colorCache = new Map<string, number>();

export function hexToInt(hex: string): number {
  let cached = colorCache.get(hex);
  if (cached !== undefined) return cached;
  const cleaned = hex.startsWith('#') ? hex.slice(1) : hex;
  const parsed = Number.parseInt(cleaned, 16);
  cached = Number.isNaN(parsed) ? 0xffffff : parsed;
  colorCache.set(hex, cached);
  return cached;
}

export function setTextCached(
  textObj: Phaser.GameObjects.Text,
  value: string,
  color?: string
): void {
  if (textObj.text !== value) {
    textObj.setText(value);
  }
  if (color !== undefined && textObj.style.color !== color) {
    textObj.setColor(color);
  }
  if (!textObj.visible) {
    textObj.setVisible(true);
  }
}

export class ArenaRenderer {
  private readonly scene: Phaser.Scene;
  private readonly rootContainer: Phaser.GameObjects.Container;
  private readonly backdropLayer: Phaser.GameObjects.Container;
  private readonly bgGraphics: Phaser.GameObjects.Graphics;
  private readonly worldGraphics: Phaser.GameObjects.Graphics;
  private readonly lootLayer: Phaser.GameObjects.Container;
  private readonly entityLayer: Phaser.GameObjects.Container;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly vfxLayer: Phaser.GameObjects.Container;
  private readonly maskGraphics: Phaser.GameObjects.Graphics;
  private readonly arenaMask: Phaser.Display.Masks.GeometryMask;

  private readonly backdrop: ArenaBackdrop;
  private readonly feel: GameFeelController;
  private readonly vfxPool: ArenaVfxPool;

  private readonly orbSprites = new Map<number, Phaser.GameObjects.Image>();
  private readonly freeOrbSprites: Phaser.GameObjects.Image[] = [];
  private readonly fleetSprites: Phaser.GameObjects.Image[] = [];
  private readonly floatingTextPool: Phaser.GameObjects.Text[] = [];
  private readonly eliteLabelPool: Phaser.GameObjects.Text[] = [];

  private showHudOverlay: boolean;
  private layout: GameLayout;
  private bounds: ViewportBounds = {
    left: 0,
    top: 0,
    width: LOGICAL_WIDTH,
    height: LOGICAL_HEIGHT,
  };
  private fxPhase = 0;
  private lastStationTier: StationTier | null = null;
  private stationEvoTimer = 0;
  private destroyed = false;

  constructor(scene: Phaser.Scene, showHudOverlay = true) {
    this.scene = scene;
    this.showHudOverlay = showHudOverlay;
    this.layout = computeGameLayout(LOGICAL_WIDTH, LOGICAL_HEIGHT, true);

    this.rootContainer = scene.add.container(0, 0);
    this.backdropLayer = scene.add.container(0, 0);
    this.bgGraphics = scene.add.graphics();
    this.worldGraphics = scene.add.graphics();
    this.lootLayer = scene.add.container(0, 0);
    this.entityLayer = scene.add.container(0, 0);
    this.fxGraphics = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.vfxLayer = scene.add.container(0, 0);

    this.rootContainer.add([
      this.backdropLayer,
      this.bgGraphics,
      this.worldGraphics,
      this.lootLayer,
      this.entityLayer,
      this.fxGraphics,
      this.vfxLayer,
    ]);

    this.maskGraphics = scene.make.graphics(undefined, false);
    this.arenaMask = this.maskGraphics.createGeometryMask();
    this.rootContainer.setMask(this.arenaMask);

    this.backdrop = new ArenaBackdrop(hexToInt, scene, this.backdropLayer);
    this.feel = new GameFeelController();
    this.vfxPool = new ArenaVfxPool(scene, this.entityLayer, this.vfxLayer);

    this.setLayout(this.layout);
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.rootContainer;
  }

  isHitStopped(): boolean {
    return this.feel.isHitStopped();
  }

  resetFeel(): void {
    this.feel.reset();
    this.lastStationTier = null;
    this.stationEvoTimer = 0;
  }

  setShowHudOverlay(show: boolean): void {
    this.showHudOverlay = show;
  }

  setLayout(layout: GameLayout): void {
    this.layout = layout;
    const { arenaRect, arenaViewport } = layout;
    const scale = Math.max(0.001, arenaViewport.scale);

    this.bounds = {
      left: (arenaRect.x - arenaViewport.offsetX) / scale,
      top: (arenaRect.y - arenaViewport.offsetY) / scale,
      width: arenaRect.width / scale,
      height: arenaRect.height / scale,
    };

    this.rootContainer.setPosition(
      Math.round(arenaViewport.offsetX),
      Math.round(arenaViewport.offsetY)
    );
    this.rootContainer.setScale(scale);

    this.maskGraphics.clear();
    this.maskGraphics.fillStyle(0xffffff, 1);
    this.maskGraphics.fillRect(arenaRect.x, arenaRect.y, arenaRect.width, arenaRect.height);
  }

  render(state: RenderFrameState, dt: number): void {
    if (this.destroyed) return;
    const safeDt = Math.max(0, dt);
    this.fxPhase += safeDt;

    this.updateStationEvolution(state.stationTier, safeDt);
    const feedback = this.feel.update(state, safeDt);
    this.vfxPool.update(safeDt);
    this.dispatchVfxFeedback(feedback);

    const { arenaViewport } = this.layout;
    const scale = Math.max(0.001, arenaViewport.scale);
    this.rootContainer.setPosition(
      Math.round(arenaViewport.offsetX + snapToArtGrid(feedback.shakeOffsetX) * scale),
      Math.round(arenaViewport.offsetY + snapToArtGrid(feedback.shakeOffsetY) * scale)
    );

    this.bgGraphics.clear();
    this.worldGraphics.clear();
    this.fxGraphics.clear();

    this.backdrop.render(this.bgGraphics, this.fxGraphics, state, this.bounds, safeDt);
    this.renderTacticalRings(state);
    this.renderShockwaves(state);
    this.renderStationEvolutionRing();
    this.renderLootOrbs(state.orbs, state.visualTime);

    const usedEliteLabels = this.renderTargets(state);
    this.hidePoolTail(this.eliteLabelPool, usedEliteLabels);

    this.renderBeams(state);
    this.renderProjectiles(state.projectiles);
    this.renderPlayerShip(state, feedback);
    this.renderSupportDrones(state);
    this.renderFleetShips(state);
    this.renderParticles(state.particles);
    this.renderScreenOverlays(state, feedback.hitStopActive);
    this.renderFloatingTexts(state.floatingTexts);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.rootContainer.clearMask(false);
    this.arenaMask.destroy();
    this.maskGraphics.destroy();

    this.backdrop.destroy();
    this.vfxPool.destroy();
    this.feel.reset();
    this.lastStationTier = null;
    this.stationEvoTimer = 0;

    for (const img of this.orbSprites.values()) img.destroy();
    this.orbSprites.clear();

    for (const img of this.freeOrbSprites) img.destroy();
    this.freeOrbSprites.length = 0;

    for (const img of this.fleetSprites) img.destroy();
    this.fleetSprites.length = 0;

    for (const txt of this.floatingTextPool) txt.destroy();
    this.floatingTextPool.length = 0;

    for (const txt of this.eliteLabelPool) txt.destroy();
    this.eliteLabelPool.length = 0;

    this.rootContainer.destroy(true);
  }

  private updateStationEvolution(tier: StationTier, dt: number): void {
    if (this.stationEvoTimer > 0) {
      this.stationEvoTimer = Math.max(0, this.stationEvoTimer - dt);
    }

    if (this.lastStationTier === null) {
      this.lastStationTier = tier;
      return;
    }

    if (tier > this.lastStationTier) {
      this.lastStationTier = tier;
      this.stationEvoTimer = STATION_EVO_DURATION_SEC;
      this.feel.addTrauma(0.32);
      this.vfxPool.playOneShot('vfx-deflector-implosion', SHIP_X, SHIP_Y, 1.35);
      return;
    }

    if (tier < this.lastStationTier) {
      this.lastStationTier = tier;
      this.stationEvoTimer = 0;
    }
  }

  private renderStationEvolutionRing(): void {
    if (this.stationEvoTimer <= 0) return;

    const progress = 1 - this.stationEvoTimer / STATION_EVO_DURATION_SEC;
    const alpha = Math.max(0, 1 - progress);
    const outerRadius = 26 + progress * 92;
    const innerRadius = Math.max(12, outerRadius * 0.82);

    const fx = this.fxGraphics;
    fx.lineStyle(4 * (1 - progress * 0.45), hexToInt(PALETTE.mineralGold), alpha * 0.9);
    fx.strokeCircle(SHIP_X, SHIP_Y, outerRadius);
    fx.lineStyle(2.5 * (1 - progress * 0.35), hexToInt(PALETTE.shipAndDrone), alpha * 0.95);
    fx.strokeCircle(SHIP_X, SHIP_Y, innerRadius);
    fx.lineStyle(1.4, 0xffffff, alpha * 0.8);
    fx.strokeCircle(SHIP_X, SHIP_Y, outerRadius);
  }

  private dispatchVfxFeedback(feedback: FrameFeedbackEvents): void {
    for (const hit of feedback.ionZapHits) {
      this.vfxPool.playOneShot('vfx-ion-zap-hit', hit.x, hit.y, hit.scale);
    }
    for (const burst of feedback.lootBursts) {
      this.vfxPool.playOneShot('vfx-loot-collect-burst', burst.x, burst.y, burst.scale);
    }
    if (feedback.deflectorImplosion) {
      this.vfxPool.playOneShot('vfx-deflector-implosion', SHIP_X, SHIP_Y, 1.45);
    }
    for (const explosion of feedback.explosions) {
      this.vfxPool.scheduleExplosion(explosion);
    }
  }

  private hidePoolTail(pool: Phaser.GameObjects.Text[], fromIndex: number): void {
    for (let i = fromIndex; i < pool.length; i++) {
      if (pool[i].visible) pool[i].setVisible(false);
    }
  }

  private getOrCreateFloatingText(index: number): Phaser.GameObjects.Text {
    if (index < this.floatingTextPool.length) {
      return this.floatingTextPool[index];
    }
    const txt = this.scene.add
      .text(0, 0, '', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.textPrimary,
        stroke: '#030508',
        strokeThickness: 3.2,
      })
      .setOrigin(0.5, 0.5);
    this.rootContainer.add(txt);
    this.floatingTextPool.push(txt);
    return txt;
  }

  private getOrCreateEliteLabel(index: number): Phaser.GameObjects.Text {
    if (index < this.eliteLabelPool.length) {
      return this.eliteLabelPool[index];
    }
    const txt = this.scene.add
      .text(0, 0, 'ÉLITE', {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.warning,
      })
      .setOrigin(0.5, 1);
    this.rootContainer.add(txt);
    this.eliteLabelPool.push(txt);
    return txt;
  }

  private renderTacticalRings(state: RenderFrameState): void {
    if (!this.showHudOverlay) return;

    const g = this.worldGraphics;
    const isInterference = state.activeEvent?.key === 'interferenciaMagnetica';
    const sweepRadius = isInterference ? 145 : 115;

    const magnetColor = isInterference
      ? 0x00f0ff
      : state.tecnologia.imanCuantico
        ? 0xe040fb
        : 0x00f0ff;
    const magnetAlpha = isInterference ? 0.5 : state.tecnologia.imanCuantico ? 0.18 : 0.1;

    g.lineStyle(isInterference ? 1.5 : 1, magnetColor, magnetAlpha);
    this.drawDashedCircle(
      g,
      SHIP_X,
      SHIP_Y,
      Math.min(340, state.stats.radioIman),
      isInterference ? 0.08 : 0.04,
      isInterference ? 0.07 : 0.11
    );

    if (state.stationTier >= 3) {
      g.lineStyle(1, hexToInt(PALETTE.shield), 0.22);
      this.drawDashedCircle(g, SHIP_X, SHIP_Y, 42, 0.22, 0.3);
    }

    if (state.novaActiveRemaining > 0) {
      const novaAlpha = 0.25 + 0.15 * Math.sin(state.visualTime * 16);
      this.fxGraphics.lineStyle(4, hexToInt(PALETTE.shipAndDrone), novaAlpha);
      this.fxGraphics.strokeCircle(SHIP_X, SHIP_Y, 220 + (2 - state.novaActiveRemaining) * 65);
    }

    if (
      state.pointerLogicalX !== null &&
      state.pointerLogicalY !== null &&
      (state.orbs.length > 0 || isInterference)
    ) {
      g.lineStyle(
        isInterference ? 1.6 : 1,
        isInterference ? 0x00f0ff : 0xffd600,
        isInterference ? 0.55 : 0.22
      );
      g.strokeCircle(state.pointerLogicalX, state.pointerLogicalY, sweepRadius);
    }

    if (state.deflectorCooldown <= 0) {
      const threatNear = state.projectiles.some(
        (p) => !p.fromPlayer && Math.hypot(p.x - SHIP_X, p.y - SHIP_Y) <= DEFLECTOR_PULSE_RADIUS + 42
      );
      if (threatNear) {
        g.lineStyle(1.4, 0x00f0ff, 0.34);
        this.drawDashedCircle(g, SHIP_X, SHIP_Y, DEFLECTOR_PULSE_RADIUS, 0.1, 0.1);
      }
    }

    if (state.activeTarget) {
      const isLocked = state.lockedTargetId === state.activeTarget.id;
      g.lineStyle(1, isLocked ? 0x00f0ff : 0x8b9bb4, isLocked ? 0.42 : 0.18);
      this.drawDashedLine(g, SHIP_X, SHIP_Y, state.activeTarget.x, state.activeTarget.y, 6, 6);
    }
  }

  private renderShockwaves(state: RenderFrameState): void {
    const fx = this.fxGraphics;
    for (const sw of state.shockwaves) {
      const alpha = Math.max(0, sw.life / sw.maxLife);
      fx.lineStyle(sw.lineWidth * 2.4, hexToInt(sw.color), alpha * 0.45);
      fx.strokeCircle(sw.x, sw.y, sw.radius);
      fx.lineStyle(Math.max(1, sw.lineWidth * 0.7), 0xffffff, alpha);
      fx.strokeCircle(sw.x, sw.y, sw.radius);
    }
  }

  private renderLootOrbs(orbs: readonly LootOrb[], visualTime: number): void {
    const activeOrbIds = new Set<number>();

    for (const orb of orbs) {
      activeOrbIds.add(orb.id);
      const textureKey = this.resolveLootTextureKey(orb);
      if (!textureKey) {
        this.releaseOrbSprite(orb.id);
        this.renderLootOrbFallback(orb, visualTime);
        continue;
      }

      let sprite = this.orbSprites.get(orb.id);
      if (!sprite) {
        sprite = this.acquireOrbSprite(textureKey);
        this.orbSprites.set(orb.id, sprite);
      } else if (sprite.texture.key !== textureKey) {
        sprite.setTexture(textureKey);
      }

      const bobOffset = snapToArtGrid(Math.sin(visualTime * 5.2 + orb.id * 1.37) * ART_SCALE);
      const pulseAlpha = orb.magnetized ? 1 : 0.88 + 0.12 * Math.sin(visualTime * 6.5 + orb.id);

      sprite
        .setVisible(true)
        .setActive(true)
        .setPosition(snapToArtGrid(orb.x), snapToArtGrid(orb.y) + bobOffset)
        .setScale(ART_SCALE)
        .setAlpha(pulseAlpha);
    }

    this.pruneOrbSprites(activeOrbIds);
  }

  private resolveAvailableDropKey(candidates: readonly string[]): string | null {
    for (const key of candidates) {
      if (this.scene.textures.exists(key)) return key;
    }
    return null;
  }

  private resolveLootTextureKey(orb: LootOrb): string | null {
    if (orb.kind === 'nucleo' || orb.cores > 0) {
      return this.resolveAvailableDropKey(['drop-nova', 'drop-mineral-rare']);
    }

    if (orb.kind === 'mineral') {
      if (orb.mineralId) {
        return this.resolveAvailableDropKey([
          mineralTextureKey(orb.mineralId),
          'drop-mineral-rare',
        ]);
      }
      return this.resolveAvailableDropKey(['drop-mineral-rare', 'drop-credit']);
    }

    if (orb.mineralId && MINERALS[orb.mineralId].rarity !== 'common') {
      return this.resolveAvailableDropKey([
        mineralTextureKey(orb.mineralId),
        'drop-mineral-rare',
      ]);
    }

    if (orb.credits <= 0 && orb.xp > 0) {
      return this.resolveAvailableDropKey(['drop-xp', 'drop-credit', 'drop-mineral-rare']);
    }

    const preferredKey: DropSpriteKey = orb.id % 3 === 0 ? 'drop-xp' : 'drop-credit';
    return this.resolveAvailableDropKey([
      preferredKey,
      'drop-credit',
      'drop-xp',
      'drop-mineral-rare',
    ]);
  }

  private acquireOrbSprite(key: string): Phaser.GameObjects.Image {
    const recycled = this.freeOrbSprites.pop();
    if (recycled) {
      recycled.setTexture(key);
      return recycled;
    }
    const created = this.scene.add.image(0, 0, key).setOrigin(0.5, 0.5);
    this.lootLayer.add(created);
    return created;
  }

  private releaseOrbSprite(id: number, sprite?: Phaser.GameObjects.Image): void {
    const target = sprite ?? this.orbSprites.get(id);
    if (!target) return;
    target.clearTint();
    target.setVisible(false).setActive(false);
    this.orbSprites.delete(id);
    this.freeOrbSprites.push(target);
  }

  private pruneOrbSprites(activeOrbIds: ReadonlySet<number>): void {
    for (const [id, sprite] of this.orbSprites.entries()) {
      if (activeOrbIds.has(id)) continue;
      this.releaseOrbSprite(id, sprite);
    }
  }

  private renderLootOrbFallback(orb: LootOrb, visualTime: number): void {
    const g = this.worldGraphics;
    const fx = this.fxGraphics;
    const pulse = 1 + 0.16 * Math.sin(visualTime * 8 + orb.id);
    const color = hexToInt(orb.color);

    fx.fillStyle(color, 0.3);
    fx.fillCircle(orb.x, orb.y, orb.radius * 2.15 * pulse);

    if (orb.kind === 'nucleo') {
      g.save();
      g.translateCanvas(orb.x, orb.y);
      g.rotateCanvas(visualTime * 2.8 + orb.id);
      g.fillStyle(0x2a0838, 1);
      g.lineStyle(1.8, hexToInt(PALETTE.stellarCore), 1);
      g.beginPath();
      g.moveTo(0, -orb.radius * 1.1);
      g.lineTo(orb.radius * 0.9, 0);
      g.lineTo(0, orb.radius * 1.1);
      g.lineTo(-orb.radius * 0.9, 0);
      g.closePath();
      g.fillPath();
      g.strokePath();
      g.fillStyle(0xffffff, 1);
      g.fillCircle(0, 0, 2.2);
      g.restore();
      return;
    }

    g.fillStyle(color, 1);
    g.fillCircle(orb.x, orb.y, orb.radius);
    g.fillStyle(0xffffff, 0.88);
    g.fillCircle(orb.x, orb.y, orb.radius * 0.42);
  }

  private renderTargets(state: RenderFrameState): number {
    const theme = PLANETS[state.anomaliaActiva ? 6 : state.planetaActual].theme;
    const activeTargetIds = new Set<number>();
    let eliteIdx = 0;
    let weakpointIdx = 0;

    for (const t of state.targets) {
      activeTargetIds.add(t.id);
      this.renderTargetLockRing(t, state);
      this.renderTargetStatusAuras(t, state);

      const flashing = this.feel.isTargetFlashing(t.id);
      const renderedAsSprite = this.vfxPool.syncTarget(t, flashing);
      if (!renderedAsSprite) {
        this.renderTargetFallback(t, state, theme, flashing);
      }

      if (t.kind === 'jefe') {
        weakpointIdx = this.renderBossOverlays(t, state, weakpointIdx);
      } else if (t.hp < t.maxHp || t.eliteTrait) {
        eliteIdx = this.renderTargetHealthBar(t, theme.enemyAccent, theme.asteroidVein, eliteIdx);
      }
    }

    this.vfxPool.pruneTargets(activeTargetIds);
    this.vfxPool.hideUnusedWeakpoints(weakpointIdx);
    return eliteIdx;
  }

  private renderTargetLockRing(t: CombatTarget, state: RenderFrameState): void {
    if (!this.showHudOverlay || state.lockedTargetId !== t.id) return;
    this.worldGraphics.save();
    this.worldGraphics.translateCanvas(t.x, t.y);
    this.worldGraphics.rotateCanvas(state.visualTime * 2.0);
    this.worldGraphics.lineStyle(1.8, hexToInt(PALETTE.shipAndDrone), 0.95);
    this.drawDashedCircle(this.worldGraphics, 0, 0, t.radius + 9, 0.42, 0.28);
    this.worldGraphics.restore();
  }

  private renderTargetStatusAuras(t: CombatTarget, state: RenderFrameState): void {
    const g = this.worldGraphics;
    const fx = this.fxGraphics;

    if (t.eliteTrait) {
      const eliteColor = hexToInt(
        t.eliteTrait === 'blindado'
          ? PALETTE.warning
          : t.eliteTrait === 'veloz'
            ? PALETTE.stellarCore
            : PALETTE.boss
      );
      fx.save();
      fx.translateCanvas(t.x, t.y);
      fx.rotateCanvas(-state.visualTime * 1.5);
      fx.lineStyle(2, eliteColor, 1);
      fx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const r = k % 2 === 0 ? t.radius + 7 : t.radius + 2;
        const ex = Math.cos(a) * r;
        const ey = Math.sin(a) * r;
        if (k === 0) fx.moveTo(ex, ey);
        else fx.lineTo(ex, ey);
      }
      fx.closePath();
      fx.strokePath();
      fx.restore();
    }

    if (t.telegraph > 0) {
      fx.lineStyle(2, hexToInt(PALETTE.warning), t.telegraph * 0.9);
      fx.strokeCircle(t.x, t.y, t.radius + 5);
    }

    if (t.empStunTimer > 0) {
      g.lineStyle(1.8, hexToInt(PALETTE.shield), 0.95);
      this.drawDashedCircle(g, t.x, t.y, t.radius + 4, 0.35, 0.3);
    }
  }

  private renderTargetFallback(
    t: CombatTarget,
    state: RenderFrameState,
    theme: (typeof PLANETS)[1]['theme'],
    flashing: boolean
  ): void {
    const g = this.worldGraphics;
    const fillHex = flashing ? '#FFFFFF' : t.kind === 'jefe' ? PALETTE.boss : theme.enemyAccent;
    g.fillStyle(hexToInt(fillHex), 0.9);
    g.lineStyle(2, hexToInt(t.kind === 'asteroide' ? theme.asteroidVein : '#FFFFFF'), 0.9);
    g.fillCircle(t.x, t.y, t.radius);
    g.strokeCircle(t.x, t.y, t.radius);
    if (t.kind === 'jefe' && state.anomaliaActiva) {
      g.lineStyle(2, hexToInt(PALETTE.stellarCore), 0.8);
      g.strokeCircle(t.x, t.y, t.radius + 4);
    }
  }

  private renderBossOverlays(
    t: CombatTarget,
    state: RenderFrameState,
    weakpointIdx: number
  ): number {
    const g = this.worldGraphics;
    const fx = this.fxGraphics;
    const isPhase2 = t.bossPhase === 2 || t.hp < t.maxHp * 0.5;
    const auraColor = hexToInt(
      isPhase2 ? PALETTE.warning : state.anomaliaActiva ? PALETTE.stellarCore : PALETTE.boss
    );
    const auraAlpha = isPhase2 ? 0.55 + 0.2 * Math.sin(state.visualTime * 10) : 0.42;

    fx.lineStyle(isPhase2 ? 4 : 3.5, auraColor, auraAlpha);
    fx.strokeCircle(t.x, t.y, t.radius + 10);

    if (t.telegraph > 0.15) {
      this.renderBossTelegraphLines(t, isPhase2);
    }

    if ((t.bossSweepTelegraphRemaining ?? 0) > 0) {
      this.renderBossSweepTelegraph(t, state.visualTime);
    }

    if ((t.bossStunRemaining ?? 0) > 0) {
      g.lineStyle(2.5, hexToInt(PALETTE.shield), 0.95);
      this.drawDashedCircle(g, t.x, t.y, t.radius + 15, 0.25, 0.2);
    }

    return this.renderBossWeakpoints(t, state.visualTime, weakpointIdx);
  }

  private renderBossSweepTelegraph(boss: CombatTarget, visualTime: number): void {
    const remaining = boss.bossSweepTelegraphRemaining ?? 0;
    if (remaining <= 0) return;

    const progress = 1 - Math.min(1, remaining / 1.2);
    const pulse = 0.55 + 0.45 * Math.sin(visualTime * (14 + progress * 24));
    const aimAngle = Math.atan2(SHIP_Y - boss.y, SHIP_X - boss.x);
    const halfSpread = (1 - progress * 0.72) * 0.22;
    const beamDist = Math.hypot(SHIP_X - boss.x, SHIP_Y - boss.y);

    const g = this.worldGraphics;
    const fx = this.fxGraphics;

    fx.lineStyle(2.2, hexToInt(PALETTE.warning), 0.45 + 0.45 * pulse);
    for (const sign of [-1, 1]) {
      const a = aimAngle + sign * halfSpread;
      fx.beginPath();
      fx.moveTo(boss.x, boss.y);
      fx.lineTo(boss.x + Math.cos(a) * beamDist, boss.y + Math.sin(a) * beamDist);
      fx.strokePath();
    }

    g.lineStyle(2 + progress * 2.5, hexToInt(PALETTE.boss), 0.55 + 0.4 * pulse);
    this.drawDashedLine(g, boss.x, boss.y, SHIP_X, SHIP_Y, 10, 6);

    fx.lineStyle(3, hexToInt(PALETTE.warning), 0.85);
    fx.beginPath();
    fx.arc(
      boss.x,
      boss.y,
      boss.radius + 14,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * progress
    );
    fx.strokePath();
  }

  private renderBossWeakpoints(
    boss: CombatTarget,
    visualTime: number,
    startIndex: number
  ): number {
    const weakpoints = boss.bossWeakpoints;
    if (!weakpoints || weakpoints.length === 0) return startIndex;

    let idx = startIndex;
    const g = this.worldGraphics;
    const fx = this.fxGraphics;

    for (const wp of weakpoints) {
      if (wp.destroyed) continue;
      const wpAngle = boss.rotation + wp.offsetAngle;
      const wpX = boss.x + Math.cos(wpAngle) * wp.offsetDist;
      const wpY = boss.y + Math.sin(wpAngle) * wp.offsetDist;

      const synced = this.vfxPool.syncWeakpoint(idx, wpX, wpY, visualTime * 2.2 + wp.id);
      if (!synced) {
        g.fillStyle(hexToInt(PALETTE.warning), 0.95);
        g.lineStyle(1.6, 0xffffff, 0.9);
        g.fillCircle(wpX, wpY, 8);
        g.strokeCircle(wpX, wpY, 8);
      }

      const hpRatio = Math.max(0, wp.hp / Math.max(1, wp.maxHp));
      fx.lineStyle(2, hexToInt(PALETTE.warning), 0.75);
      fx.beginPath();
      fx.arc(wpX, wpY, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
      fx.strokePath();

      idx += 1;
    }

    return idx;
  }

  private renderBossTelegraphLines(t: CombatTarget, isPhase2: boolean): void {
    const aimAngle = Math.atan2(SHIP_Y - t.y, SHIP_X - t.x);
    const bossId = t.bossPlanetId ?? 1;
    const deltas =
      bossId === 1
        ? isPhase2
          ? [-0.14, 0, 0.14]
          : [0]
        : bossId === 2
          ? isPhase2
            ? [-0.36, -0.18, 0, 0.18, 0.36]
            : [-0.21, 0, 0.21]
          : bossId === 3
            ? isPhase2
              ? [-0.42, -0.1, 0.1, 0.42]
              : [-0.1, 0.1]
            : isPhase2
              ? [-0.36, -0.18, 0, 0.18, 0.36]
              : [-0.26, -0.13, 0, 0.13, 0.26];

    this.worldGraphics.lineStyle(1.2, hexToInt(PALETTE.boss), 0.2 + t.telegraph * 0.36);
    for (const d of deltas) {
      const a = aimAngle + d;
      this.drawDashedLine(
        this.worldGraphics,
        t.x + Math.cos(a) * (t.radius + 8),
        t.y + Math.sin(a) * (t.radius + 8),
        t.x + Math.cos(a) * 260,
        t.y + Math.sin(a) * 260,
        7,
        7
      );
    }
  }

  private renderTargetHealthBar(
    t: CombatTarget,
    enemyAccent: string,
    asteroidVein: string,
    eliteIdx: number
  ): number {
    const g = this.worldGraphics;
    const barW = t.eliteTrait ? 50 : 40;
    const barH = 4;
    const ratio = Math.max(0, t.hp / t.maxHp);
    const bx = snapToArtGrid(t.x - barW / 2);
    const by = snapToArtGrid(t.y - t.radius - 13);

    g.fillStyle(0x030508, 0.92);
    g.fillRect(bx, by, barW, barH);
    const fillHex = t.eliteTrait
      ? PALETTE.warning
      : t.kind === 'enemigo'
        ? enemyAccent
        : asteroidVein;
    g.fillStyle(hexToInt(fillHex), 1);
    g.fillRect(bx, by, barW * ratio, barH);

    if (t.eliteTrait && eliteIdx < MAX_ELITE_POOL) {
      const label = this.getOrCreateEliteLabel(eliteIdx);
      label.setPosition(t.x, t.y - t.radius - 15).setVisible(true);
      return eliteIdx + 1;
    }
    return eliteIdx;
  }

  private renderBeams(state: RenderFrameState): void {
    const fx = this.fxGraphics;
    for (const beam of state.beams) {
      const alpha = Math.max(0, beam.life / beam.maxLife);
      fx.lineStyle(beam.width * 3.0, hexToInt(beam.color), alpha * 0.55);
      fx.beginPath();
      fx.moveTo(beam.x1, beam.y1);
      fx.lineTo(beam.x2, beam.y2);
      fx.strokePath();

      fx.lineStyle(Math.max(1, beam.width * 0.75), 0xffffff, alpha);
      fx.beginPath();
      fx.moveTo(beam.x1, beam.y1);
      fx.lineTo(beam.x2, beam.y2);
      fx.strokePath();

      fx.fillStyle(0xffffff, alpha * 0.9);
      fx.fillCircle(beam.x2, beam.y2, beam.width * 1.15);
    }
  }

  private renderProjectiles(projectiles: readonly Projectile[]): void {
    const fx = this.fxGraphics;
    const activeIds = new Set<number>();

    for (const p of projectiles) {
      activeIds.add(p.id);
      if (this.vfxPool.syncProjectile(p)) {
        continue;
      }

      const color = hexToInt(p.color);
      if (p.fleetKind === 'corbeta') {
        this.renderCorbetaBolt(fx, p, color);
        continue;
      }
      if (p.fleetKind === 'fragata') {
        this.renderFragataCharge(fx, p, color);
        continue;
      }

      const tailFactor = p.fromPlayer ? 0.036 : 0.048;
      fx.lineStyle(p.radius * 2.1, color, 0.55);
      fx.beginPath();
      fx.moveTo(p.x, p.y);
      fx.lineTo(p.x - p.vx * tailFactor, p.y - p.vy * tailFactor);
      fx.strokePath();
      fx.fillStyle(color, 0.95);
      fx.fillCircle(p.x, p.y, p.radius * 1.1);
    }

    this.vfxPool.pruneProjectiles(activeIds);
  }

  private renderCorbetaBolt(
    fx: Phaser.GameObjects.Graphics,
    p: Projectile,
    color: number
  ): void {
    const ang = Math.atan2(p.vy, p.vx);
    fx.save();
    fx.translateCanvas(p.x, p.y);
    fx.rotateCanvas(ang);
    fx.lineStyle(4.6, color, 0.65);
    fx.beginPath();
    fx.moveTo(-18, 0);
    fx.lineTo(6, 0);
    fx.strokePath();
    fx.lineStyle(1.6, 0xffffff, 0.98);
    fx.beginPath();
    fx.moveTo(-14, 0);
    fx.lineTo(6, 0);
    fx.strokePath();
    fx.restore();
  }

  private renderFragataCharge(
    fx: Phaser.GameObjects.Graphics,
    p: Projectile,
    color: number
  ): void {
    const ang = Math.atan2(p.vy, p.vx);
    fx.save();
    fx.translateCanvas(p.x, p.y);
    fx.rotateCanvas(ang);
    fx.fillStyle(color, 0.85);
    fx.lineStyle(1.3, 0xffffff, 0.85);
    fx.beginPath();
    fx.moveTo(8, 0);
    fx.lineTo(0, -5);
    fx.lineTo(-7, 0);
    fx.lineTo(0, 5);
    fx.closePath();
    fx.fillPath();
    fx.strokePath();
    fx.restore();
  }

  private renderPlayerShip(state: RenderFrameState, feedback: FrameFeedbackEvents): void {
    const { stats, visualTime, mejoras, tecnologia } = state;
    const shipX = SHIP_X + feedback.recoilOffsetX;
    const shipY = SHIP_Y + feedback.recoilOffsetY;
    const g = this.worldGraphics;
    const fx = this.fxGraphics;

    if (state.sobrecargaTimer > 0) {
      fx.lineStyle(2, hexToInt(PALETTE.warning), 0.45 + 0.25 * Math.sin(visualTime * 12));
      fx.strokeCircle(shipX, shipY, 34);
    }

    if (state.escudoActual > 0) {
      const shieldRatio = Math.max(0.25, state.escudoActual / Math.max(1, stats.escudoMax));
      const shieldColor = hexToInt(
        tecnologia.escudoReflector ? '#67E8F9' : PALETTE.shield
      );
      fx.lineStyle(mejoras.cascoEscudo >= 15 ? 7 : 5.5, shieldColor, 0.22 + shieldRatio * 0.28);
      fx.strokeCircle(shipX, shipY, 28);
      fx.lineStyle(1.6, 0xe0f2fe, 0.55 + shieldRatio * 0.4);
      fx.strokeCircle(shipX, shipY, 28);
      if (mejoras.cascoEscudo >= 10) {
        fx.lineStyle(1.4, shieldColor, 0.35 + shieldRatio * 0.25);
        this.drawRegularPolygonStroke(fx, shipX, shipY, 6, 32, visualTime * 0.75);
      }
    }

    const cadBoost = mejoras.cadencia >= 10 ? 5 : 0;
    const flicker = 6 + cadBoost + ((Math.sin(visualTime * 52) + 1) * 0.5) * 6;
    const thrusterColor = hexToInt(
      state.sobrecargaTimer > 0 ? PALETTE.warning : PALETTE.shipAndDrone
    );

    fx.save();
    fx.translateCanvas(shipX, shipY);
    fx.rotateCanvas(state.shipAngle);
    fx.fillStyle(thrusterColor, 0.85);
    fx.beginPath();
    fx.moveTo(-13, -7);
    fx.lineTo(-22 - flicker, -4.5);
    fx.lineTo(-13, -2);
    fx.moveTo(-13, 2);
    fx.lineTo(-22 - flicker, 4.5);
    fx.lineTo(-13, 7);
    fx.fillPath();
    fx.restore();

    const spriteSynced = this.vfxPool.syncStation(
      state.stationTier,
      shipX,
      shipY,
      state.shipAngle,
      feedback.shipFlashing
    );
    if (!spriteSynced) {
      this.renderPlayerShipFallback(g, shipX, shipY, state.shipAngle, feedback.shipFlashing);
    }

    if (tecnologia.hazDesintegrador && state.disintegratorProgress > 0) {
      const readySoon = state.disintegratorProgress >= 5 / 6;
      fx.save();
      fx.translateCanvas(shipX, shipY);
      fx.rotateCanvas(state.shipAngle);
      fx.fillStyle(
        readySoon ? 0xffffff : hexToInt(PALETTE.stellarCore),
        0.45 + state.disintegratorProgress * 0.55
      );
      fx.fillCircle(23, 0, readySoon ? 3.4 : 2.1);
      fx.restore();
    }
  }

  private renderPlayerShipFallback(
    g: Phaser.GameObjects.Graphics,
    shipX: number,
    shipY: number,
    shipAngle: number,
    flashing: boolean
  ): void {
    g.save();
    g.translateCanvas(shipX, shipY);
    g.rotateCanvas(shipAngle);
    g.fillStyle(flashing ? 0xffffff : 0xf8fafc, 1);
    g.lineStyle(1.6, hexToInt(PALETTE.shipAndDrone), 1);
    g.beginPath();
    g.moveTo(22, 0);
    g.lineTo(-13, -15);
    g.lineTo(-9, 0);
    g.lineTo(-13, 15);
    g.closePath();
    g.fillPath();
    g.strokePath();
    g.restore();
  }

  private renderSupportDrones(state: RenderFrameState): void {
    const g = this.worldGraphics;
    const count = state.stats.cantidadDrones;
    const cyan = hexToInt(PALETTE.shipAndDrone);

    for (let d = 0; d < count; d++) {
      const offset = (d / count) * Math.PI * 2;
      const dx = SHIP_X + Math.cos(state.droneOrbitAngle + offset) * 44;
      const dy = SHIP_Y + Math.sin(state.droneOrbitAngle + offset) * 44;
      const droneAngle = state.activeTarget
        ? Math.atan2(state.activeTarget.y - dy, state.activeTarget.x - dx)
        : state.droneOrbitAngle + offset + Math.PI / 2;

      if (this.vfxPool.syncDrone(d, dx, dy, droneAngle)) {
        continue;
      }

      g.save();
      g.translateCanvas(dx, dy);
      g.rotateCanvas(droneAngle);
      g.fillStyle(0x030508, 1);
      g.lineStyle(1.6, cyan, 1);
      g.fillCircle(0, 0, 7.5);
      g.strokeCircle(0, 0, 7.5);
      g.restore();
    }

    this.vfxPool.hideUnusedDrones(count);
  }

  private acquireFleetSprite(index: number, key: FleetSpriteKey): Phaser.GameObjects.Image {
    const existing = this.fleetSprites[index];
    if (existing) {
      if (existing.texture.key !== key) {
        existing.setTexture(key);
      }
      return existing;
    }
    const created = this.scene.add.image(0, 0, key).setOrigin(0.5, 0.5);
    this.entityLayer.add(created);
    this.fleetSprites.push(created);
    return created;
  }

  private renderFleetShips(state: RenderFrameState): void {
    const g = this.worldGraphics;
    const formationMods = getFormationModifiers(state.fleetFormation);
    let usedSprites = 0;

    for (const unit of state.fleetUnits) {
      const def = FLEET_DEFINITIONS.find((f) => f.key === unit.key);
      if (!def) continue;

      const orbitRadius = def.radioOrbita * formationMods.orbitRadiusMult;
      const fx = snapToArtGrid(SHIP_X + Math.cos(unit.angle) * orbitRadius);
      const fy = snapToArtGrid(SHIP_Y + Math.sin(unit.angle) * orbitRadius);
      const tangentAngle =
        unit.key === 'corbeta' ? unit.angle - Math.PI / 2 : unit.angle + Math.PI / 2;
      const aimAngle = state.activeTarget
        ? Math.atan2(state.activeTarget.y - fy, state.activeTarget.x - fx)
        : tangentAngle;

      const textureKey = fleetShipSpriteKey(unit.key, state.fleetFormation);
      if (this.scene.textures.exists(textureKey)) {
        const sprite = this.acquireFleetSprite(usedSprites, textureKey);
        usedSprites += 1;
        sprite
          .setVisible(true)
          .setActive(true)
          .setPosition(fx, fy)
          .setScale(ART_SCALE)
          .setRotation(aimAngle + Math.PI / 2);
        continue;
      }

      g.save();
      g.translateCanvas(fx, fy);
      g.rotateCanvas(aimAngle);
      g.fillStyle(0x060a12, 1);
      g.lineStyle(1.6, hexToInt(def.color), 1);
      this.traceFleetHull(g, unit);
      g.fillPath();
      g.strokePath();
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(2, 0, 1.8);
      g.restore();
    }

    for (let i = usedSprites; i < this.fleetSprites.length; i++) {
      this.fleetSprites[i].setVisible(false).setActive(false);
    }
  }

  private traceFleetHull(g: Phaser.GameObjects.Graphics, unit: FleetUnitState): void {
    g.beginPath();
    if (unit.key === 'caza') {
      g.moveTo(11, 0);
      g.lineTo(-6, -6.5);
      g.lineTo(-3, 0);
      g.lineTo(-6, 6.5);
    } else if (unit.key === 'corbeta') {
      g.moveTo(13, -3);
      g.lineTo(13, 3);
      g.lineTo(-4, 7.5);
      g.lineTo(-9, 0);
      g.lineTo(-4, -7.5);
    } else {
      g.moveTo(13, 0);
      g.lineTo(4, -9.5);
      g.lineTo(-10, -8);
      g.lineTo(-10, 8);
      g.lineTo(4, 9.5);
    }
    g.closePath();
  }

  private renderParticles(particles: readonly Particle[]): void {
    const fx = this.fxGraphics;
    for (const pt of particles) {
      const color = hexToInt(pt.color);
      if (pt.shape === 'shard') {
        fx.save();
        fx.translateCanvas(pt.x, pt.y);
        fx.rotateCanvas(pt.rotation ?? 0);
        fx.fillStyle(color, pt.alpha * 0.35);
        fx.lineStyle(1.4, color, pt.alpha);
        fx.beginPath();
        fx.moveTo(pt.radius * 1.15, 0);
        fx.lineTo(-pt.radius * 0.75, -pt.radius * 0.65);
        fx.lineTo(-pt.radius * 0.45, pt.radius * 0.75);
        fx.closePath();
        fx.fillPath();
        fx.strokePath();
        fx.restore();
        continue;
      }

      const spd = Math.hypot(pt.vx, pt.vy);
      if (spd > 35) {
        fx.lineStyle(Math.max(1.2, pt.radius * 0.85), color, pt.alpha);
        fx.beginPath();
        fx.moveTo(pt.x, pt.y);
        fx.lineTo(pt.x - pt.vx * 0.045, pt.y - pt.vy * 0.045);
        fx.strokePath();
      }
      fx.fillStyle(color, pt.alpha);
      fx.fillCircle(pt.x, pt.y, pt.radius);
    }
  }

  private renderScreenOverlays(state: RenderFrameState, hitStopActive: boolean): void {
    const fx = this.fxGraphics;
    if (hitStopActive) {
      const pulse = 0.06 + 0.03 * Math.sin(this.fxPhase * 40);
      fx.lineStyle(6, 0xffffff, pulse);
      fx.strokeRect(
        this.bounds.left + 3,
        this.bounds.top + 3,
        this.bounds.width - 6,
        this.bounds.height - 6
      );
    }

    if (state.sectorTransitionFlash > 0) {
      fx.fillStyle(
        hexToInt(state.sectorTransitionColor),
        Math.min(0.28, state.sectorTransitionFlash * 0.28)
      );
      fx.fillRect(
        this.bounds.left - 24,
        this.bounds.top - 24,
        this.bounds.width + 48,
        this.bounds.height + 48
      );
    }
  }

  private renderFloatingTexts(floatingTexts: readonly FloatingText[]): void {
    const limit = Math.min(MAX_FLOATING_POOL, floatingTexts.length);
    for (let i = 0; i < limit; i++) {
      const ft = floatingTexts[i];
      const txt = this.getOrCreateFloatingText(i);
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.35);
      setTextCached(txt, ft.text, ft.color);
      txt.setPosition(ft.x, ft.y).setScale(ft.scale).setAlpha(alpha);
    }
    this.hidePoolTail(this.floatingTextPool, limit);
  }

  private drawDashedCircle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    dashAngle: number,
    gapAngle: number
  ): void {
    const step = dashAngle + gapAngle;
    const full = Math.PI * 2;
    for (let a = 0; a < full; a += step) {
      g.beginPath();
      g.arc(cx, cy, radius, a, Math.min(full, a + dashAngle));
      g.strokePath();
    }
  }

  private drawDashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dashLen: number,
    gapLen: number
  ): void {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const total = Math.hypot(dx, dy);
    if (total <= 0.001) return;

    const ux = dx / total;
    const uy = dy / total;
    const step = dashLen + gapLen;

    g.beginPath();
    for (let d = 0; d < total; d += step) {
      const end = Math.min(total, d + dashLen);
      g.moveTo(x1 + ux * d, y1 + uy * d);
      g.lineTo(x1 + ux * end, y1 + uy * end);
    }
    g.strokePath();
  }

  private drawRegularPolygonStroke(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    sides: number,
    radius: number,
    rotation: number
  ): void {
    g.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rotation + (i / sides) * Math.PI * 2;
      const px = cx + Math.cos(a) * radius;
      const py = cy + Math.sin(a) * radius;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.strokePath();
  }
}
