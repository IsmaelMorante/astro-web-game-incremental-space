import Phaser from 'phaser';
import type { FleetUnitState } from '../game/entities';
import {
  DEFLECTOR_PULSE_RADIUS,
  FLEET_DEFINITIONS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  PLANETS,
  SHIP_X,
  SHIP_Y,
  type CombatTarget,
  type FloatingText,
  type LootOrb,
  type Particle,
  type PlanetId,
  type Projectile,
  type RenderFrameState,
} from '../game/types';
import { computeGameLayout, type GameLayout } from './layout';

const MAX_FLOATING_POOL = 64;
const MAX_ELITE_POOL = 8;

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
  private readonly bgGraphics: Phaser.GameObjects.Graphics;
  private readonly worldGraphics: Phaser.GameObjects.Graphics;
  private readonly fxGraphics: Phaser.GameObjects.Graphics;
  private readonly maskGraphics: Phaser.GameObjects.Graphics;
  private readonly arenaMask: Phaser.Display.Masks.GeometryMask;

  private readonly floatingTextPool: Phaser.GameObjects.Text[] = [];
  private readonly eliteLabelPool: Phaser.GameObjects.Text[] = [];

  private showHudOverlay: boolean;
  private layout: GameLayout;
  private visLeft = 0;
  private visTop = 0;
  private visWidth = LOGICAL_WIDTH;
  private visHeight = LOGICAL_HEIGHT;
  private fxPhase = 0;
  private destroyed = false;

  constructor(scene: Phaser.Scene, showHudOverlay = true) {
    this.scene = scene;
    this.showHudOverlay = showHudOverlay;
    this.layout = computeGameLayout(LOGICAL_WIDTH, LOGICAL_HEIGHT, true);

    this.rootContainer = scene.add.container(0, 0);
    this.bgGraphics = scene.add.graphics();
    this.worldGraphics = scene.add.graphics();
    this.fxGraphics = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);

    this.rootContainer.add([
      this.bgGraphics,
      this.worldGraphics,
      this.fxGraphics,
    ]);

    this.maskGraphics = scene.make.graphics(undefined, false);
    this.arenaMask = this.maskGraphics.createGeometryMask();
    this.rootContainer.setMask(this.arenaMask);

    this.setLayout(this.layout);
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.rootContainer;
  }

  setShowHudOverlay(show: boolean): void {
    this.showHudOverlay = show;
  }

  setLayout(layout: GameLayout): void {
    this.layout = layout;
    const { arenaRect, arenaViewport } = layout;
    const scale = Math.max(0.001, arenaViewport.scale);

    this.visLeft = (arenaRect.x - arenaViewport.offsetX) / scale;
    this.visTop = (arenaRect.y - arenaViewport.offsetY) / scale;
    this.visWidth = arenaRect.width / scale;
    this.visHeight = arenaRect.height / scale;

    this.rootContainer.setPosition(arenaViewport.offsetX, arenaViewport.offsetY);
    this.rootContainer.setScale(scale);

    this.maskGraphics.clear();
    this.maskGraphics.fillStyle(0xffffff, 1);
    this.maskGraphics.fillRect(arenaRect.x, arenaRect.y, arenaRect.width, arenaRect.height);
  }

  render(state: RenderFrameState, dt: number): void {
    if (this.destroyed) return;
    this.fxPhase += Math.max(0, dt);

    const { arenaViewport } = this.layout;
    const scale = Math.max(0.001, arenaViewport.scale);
    const shakeX =
      state.shakeIntensity > 0 ? (Math.random() - 0.5) * state.shakeIntensity * 2 : 0;
    const shakeY =
      state.shakeIntensity > 0 ? (Math.random() - 0.5) * state.shakeIntensity * 2 : 0;
    this.rootContainer.setPosition(
      arenaViewport.offsetX + shakeX * scale,
      arenaViewport.offsetY + shakeY * scale
    );

    this.bgGraphics.clear();
    this.worldGraphics.clear();
    this.fxGraphics.clear();

    const planet = PLANETS[state.anomaliaActiva ? 4 : state.planetaActual];
    this.renderBackground(state, planet.id);
    this.renderTacticalRings(state);
    this.renderShockwaves(state);
    this.renderLootOrbs(state.orbs, state.visualTime);
    const usedEliteLabels = this.renderTargets(state);
    this.hidePoolTail(this.eliteLabelPool, usedEliteLabels);

    this.renderBeams(state);
    this.renderProjectiles(state.projectiles);
    this.renderPlayerShip(state);
    this.renderSupportDrones(state);
    this.renderFleetShips(state);
    this.renderParticles(state.particles);
    this.renderScreenOverlays(state);
    this.renderFloatingTexts(state.floatingTexts);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.rootContainer.clearMask(false);
    this.arenaMask.destroy();
    this.maskGraphics.destroy();

    for (const txt of this.floatingTextPool) txt.destroy();
    this.floatingTextPool.length = 0;

    for (const txt of this.eliteLabelPool) txt.destroy();
    this.eliteLabelPool.length = 0;

    this.rootContainer.destroy(true);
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

  private renderBackground(state: RenderFrameState, planetId: PlanetId): void {
    const g = this.bgGraphics;
    const theme = PLANETS[planetId].theme;
    const bgEdgeHex = state.anomaliaActiva ? '#06020C' : theme.bgEdge;
    const bgCenterHex = state.anomaliaActiva ? '#19062C' : theme.bgCenter;

    g.fillStyle(hexToInt(bgEdgeHex), 1);
    g.fillRect(this.visLeft - 24, this.visTop - 24, this.visWidth + 48, this.visHeight + 48);

    const bgRadius = Math.max(540, Math.hypot(this.visWidth, this.visHeight) * 0.55);
    const centerColor = hexToInt(bgCenterHex);
    const glowSteps = 5;
    for (let i = glowSteps; i >= 1; i--) {
      const frac = i / glowSteps;
      g.fillStyle(centerColor, 0.14 * (1 - frac * 0.72));
      g.fillCircle(SHIP_X, SHIP_Y, bgRadius * frac);
    }

    this.renderWarpGrid(state, theme.particleColor);
    this.renderPlanetAtmosphere(state.anomaliaActiva ? 3 : planetId);

    for (const star of state.stars) {
      const sx = this.visLeft + (star.x / LOGICAL_WIDTH) * this.visWidth;
      const sy = this.visTop + (star.y / LOGICAL_HEIGHT) * this.visHeight;
      const twinkle = 0.6 + 0.4 * Math.sin(star.twinklePhase);
      g.fillStyle(0xf8fafc, star.alpha * twinkle * 0.78);
      g.fillRect(sx, sy, star.size, star.size);
    }

    const moteColor = hexToInt(state.anomaliaActiva ? PALETTE.stellarCore : theme.particleColor);
    for (const mote of state.ambientMotes) {
      const mx = this.visLeft + (mote.x / LOGICAL_WIDTH) * this.visWidth;
      const my = this.visTop + (mote.y / LOGICAL_HEIGHT) * this.visHeight;
      g.fillStyle(moteColor, mote.alpha * 0.7);
      g.fillRect(mx, my, mote.size, mote.size);
    }

    g.lineStyle(
      1,
      state.anomaliaActiva ? 0xe040fb : 0x00f0ff,
      state.anomaliaActiva ? 0.2 : 0.1
    );
    for (const r of [135, 215, 295]) {
      g.strokeEllipse(SHIP_X, SHIP_Y, r * 2.48, r * 1.72, 48);
    }

    if (state.activeEvent?.key === 'lluviaOro') {
      this.fxGraphics.lineStyle(2, hexToInt(PALETTE.mineralGold), 0.6);
      for (const m of state.meteorStreaks) {
        const mx = this.visLeft + (m.x / LOGICAL_WIDTH) * this.visWidth;
        const my = this.visTop + (m.y / LOGICAL_HEIGHT) * this.visHeight;
        const spd = Math.hypot(m.vx, m.vy) || 1;
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(mx, my);
        this.fxGraphics.lineTo(mx - (m.vx / spd) * m.len, my - (m.vy / spd) * m.len);
        this.fxGraphics.strokePath();
      }
    } else if (state.activeEvent?.key === 'fisuraNucleos') {
      g.lineStyle(48, 0xe040fb, 0.16);
      g.strokeCircle(SHIP_X, SHIP_Y, bgRadius * 0.85);
    }
  }

  private renderWarpGrid(state: RenderFrameState, accentHex: string): void {
    const warpGrid = state.warpGrid;
    if (warpGrid.length === 0) return;

    const g = this.bgGraphics;
    const cols = 19;
    const rows = 13;
    const cellSize = 50;
    const visRight = this.visLeft + this.visWidth;
    const visBottom = this.visTop + this.visHeight;
    const gridColor = hexToInt(state.anomaliaActiva ? '#E040FB' : accentHex);
    const lineAlpha = state.anomaliaActiva ? 0.14 : 0.11;

    g.lineStyle(1, gridColor, lineAlpha);
    g.beginPath();

    for (let r = 0; r < rows; r++) {
      const firstNode = warpGrid[r * cols];
      g.moveTo(this.visLeft < firstNode.x ? this.visLeft - 24 : firstNode.x, firstNode.y);
      if (this.visLeft < firstNode.x) g.lineTo(firstNode.x, firstNode.y);
      for (let c = 1; c < cols; c++) {
        const node = warpGrid[r * cols + c];
        g.lineTo(node.x, node.y);
      }
      const lastNode = warpGrid[r * cols + (cols - 1)];
      if (visRight > lastNode.x) g.lineTo(visRight + 24, lastNode.y);
    }

    for (let c = 0; c < cols; c++) {
      const firstNode = warpGrid[c];
      g.moveTo(firstNode.x, this.visTop < firstNode.y ? this.visTop - 24 : firstNode.y);
      if (this.visTop < firstNode.y) g.lineTo(firstNode.x, firstNode.y);
      for (let r = 1; r < rows; r++) {
        const node = warpGrid[r * cols + c];
        g.lineTo(node.x, node.y);
      }
      const lastNode = warpGrid[(rows - 1) * cols + c];
      if (visBottom > lastNode.y) g.lineTo(lastNode.x, visBottom + 24);
    }

    for (let y = -cellSize; y >= this.visTop - cellSize; y -= cellSize) {
      g.moveTo(this.visLeft - 24, y);
      g.lineTo(visRight + 24, y);
    }
    for (let y = LOGICAL_HEIGHT + cellSize; y <= visBottom + cellSize; y += cellSize) {
      g.moveTo(this.visLeft - 24, y);
      g.lineTo(visRight + 24, y);
    }
    for (let x = -cellSize; x >= this.visLeft - cellSize; x -= cellSize) {
      g.moveTo(x, this.visTop - 24);
      g.lineTo(x, visBottom + 24);
    }
    for (let x = LOGICAL_WIDTH + cellSize; x <= visRight + cellSize; x += cellSize) {
      g.moveTo(x, this.visTop - 24);
      g.lineTo(x, visBottom + 24);
    }
    g.strokePath();

    g.fillStyle(gridColor, 0.22);
    for (let r = 2; r < rows - 1; r += 2) {
      for (let c = 2; c < cols - 1; c += 2) {
        const node = warpGrid[r * cols + c];
        g.fillRect(node.x - 1, node.y - 1, 2, 2);
      }
    }
  }

  private renderPlanetAtmosphere(planetId: PlanetId): void {
    const g = this.bgGraphics;
    if (planetId === 2) {
      const ringX = this.visLeft + this.visWidth * 0.85;
      const ringY = this.visTop + this.visHeight * 0.18;
      g.lineStyle(14, 0x00f0ff, 0.14);
      this.drawRotatedEllipse(g, ringX, ringY, 280, 95, -0.35, 44);
      g.lineStyle(1.5, 0x38bdf8, 0.3);
      this.drawRotatedEllipse(g, ringX, ringY, 305, 108, -0.35, 44);
      return;
    }

    if (planetId === 3) {
      const n1x = this.visLeft + this.visWidth * 0.2;
      const n1y = this.visTop + this.visHeight * 0.23;
      for (let i = 3; i >= 1; i--) {
        g.fillStyle(0xe040fb, 0.045 * (4 - i));
        g.fillCircle(n1x, n1y, (260 * i) / 3);
      }
      const n2x = this.visLeft + this.visWidth * 0.82;
      const n2y = this.visTop + this.visHeight * 0.8;
      for (let i = 3; i >= 1; i--) {
        g.fillStyle(0x00f0ff, 0.035 * (4 - i));
        g.fillCircle(n2x, n2y, (280 * i) / 3);
      }
      return;
    }

    if (planetId === 4) {
      const outerR = Math.max(540, Math.hypot(this.visWidth, this.visHeight) * 0.55);
      g.lineStyle(60, 0xff1e56, 0.09);
      g.strokeCircle(SHIP_X, SHIP_Y, outerR * 0.82);
      g.lineStyle(40, 0xff9e00, 0.14);
      g.strokeCircle(SHIP_X, SHIP_Y, outerR * 0.96);
    }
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
    const g = this.worldGraphics;
    const fx = this.fxGraphics;

    for (const orb of orbs) {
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
      } else {
        g.fillStyle(color, 1);
        g.fillCircle(orb.x, orb.y, orb.radius);
        g.fillStyle(0xffffff, 0.88);
        g.fillCircle(orb.x, orb.y, orb.radius * 0.42);
      }
    }
  }

  private renderTargets(state: RenderFrameState): number {
    const theme = PLANETS[state.anomaliaActiva ? 4 : state.planetaActual].theme;
    let eliteIdx = 0;

    for (const t of state.targets) {
      if (this.showHudOverlay && state.lockedTargetId === t.id) {
        this.worldGraphics.save();
        this.worldGraphics.translateCanvas(t.x, t.y);
        this.worldGraphics.rotateCanvas(state.visualTime * 2.0);
        this.worldGraphics.lineStyle(1.8, hexToInt(PALETTE.shipAndDrone), 0.95);
        this.drawDashedCircle(this.worldGraphics, 0, 0, t.radius + 9, 0.42, 0.28);
        this.worldGraphics.restore();
      }

      if (t.kind === 'asteroide') {
        this.renderAsteroid(t, theme.asteroidBase, theme.asteroidVein, theme.asteroidShade);
      } else if (t.kind === 'enemigo') {
        this.renderEnemy(t, state.visualTime, theme.enemyAccent);
      } else {
        this.renderBoss(t, state);
      }

      if (t.kind !== 'jefe' && (t.hp < t.maxHp || t.eliteTrait)) {
        eliteIdx = this.renderTargetHealthBar(t, theme.enemyAccent, theme.asteroidVein, eliteIdx);
      }
    }

    return eliteIdx;
  }

  private renderAsteroid(
    t: CombatTarget,
    baseHex: string,
    veinHex: string,
    shadeHex: string
  ): void {
    const g = this.worldGraphics;
    const isGold = t.name === 'Meteorito de oro';
    const isCrystal = t.name === 'Cristal Estelar';
    const rockFill = hexToInt(isGold ? '#1F1404' : isCrystal ? '#1D062C' : baseHex);
    const rockEdge = hexToInt(isGold ? '#FFD600' : isCrystal ? '#E040FB' : veinHex);
    const facetWire = hexToInt(isGold ? '#FDE047' : isCrystal ? '#F0ABFC' : shadeHex);

    if (isGold || isCrystal) {
      this.fxGraphics.lineStyle(2, rockEdge, 0.5);
      this.fxGraphics.strokeCircle(t.x, t.y, t.radius + 5);
    }

    g.save();
    g.translateCanvas(t.x, t.y);
    g.rotateCanvas(t.rotation);

    const count = t.vertices.length;
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = t.radius * t.vertices[i];
      pts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
    }

    g.fillStyle(t.hitFlash > 0 ? 0xffffff : rockFill, t.hitFlash > 0 ? 0.92 : 0.94);
    g.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.fillPath();

    const ridgeX = -t.radius * 0.16;
    const ridgeY = t.radius * 0.12;
    g.lineStyle(1, facetWire, 1);
    g.beginPath();
    for (let i = 0; i < count; i++) {
      g.moveTo(ridgeX, ridgeY);
      g.lineTo(pts[i].x, pts[i].y);
      if (i % 2 === 0) {
        const next = pts[(i + 2) % count];
        g.moveTo(pts[i].x, pts[i].y);
        g.lineTo(next.x, next.y);
      }
    }
    g.strokePath();

    g.lineStyle(1.8, rockEdge, 1);
    g.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.strokePath();

    g.lineStyle(1.4, 0xfffbeb, 0.65);
    g.beginPath();
    g.moveTo(pts[0].x * 0.5, pts[0].y * 0.5);
    g.lineTo(ridgeX, ridgeY);
    g.lineTo(pts[4 % count].x * 0.55, pts[4 % count].y * 0.55);
    g.strokePath();

    g.restore();
  }

  private renderEnemy(t: CombatTarget, visualTime: number, accentHex: string): void {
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
      fx.rotateCanvas(-visualTime * 1.5);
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

    if (t.eliteTrait === 'blindado') {
      g.lineStyle(2.4, hexToInt(PALETTE.warning), 0.78);
      g.beginPath();
      g.arc(t.x, t.y, t.radius + 3, t.rotation - 0.85, t.rotation + 0.85);
      g.strokePath();
    }

    if (t.empStunTimer > 0) {
      g.lineStyle(1.8, hexToInt(PALETTE.shield), 0.95);
      this.drawDashedCircle(g, t.x, t.y, t.radius + 4, 0.35, 0.3);
    }

    g.save();
    g.translateCanvas(t.x, t.y);
    g.rotateCanvas(t.rotation);
    const scale = t.eliteTrait ? 1.24 : 1;
    g.scaleCanvas(scale, scale);

    const hullHex =
      t.eliteTrait === 'veloz'
        ? PALETTE.stellarCore
        : t.eliteTrait === 'blindado'
          ? PALETTE.warning
          : accentHex;

    g.fillStyle(t.hitFlash > 0 ? 0xffffff : hexToInt(hullHex), 1);
    g.lineStyle(1.4, t.hitFlash > 0 ? 0xffffff : 0xffe4e6, 1);
    g.beginPath();
    g.moveTo(20, 0);
    g.lineTo(-9, -16);
    g.lineTo(-4, -5);
    g.lineTo(-17, 0);
    g.lineTo(-4, 5);
    g.lineTo(-9, 16);
    g.closePath();
    g.fillPath();
    g.strokePath();

    g.fillStyle(0x030508, 1);
    g.beginPath();
    g.moveTo(7, 0);
    g.lineTo(-6, -7.5);
    g.lineTo(-6, 7.5);
    g.closePath();
    g.fillPath();

    g.fillStyle(t.telegraph > 0 ? 0xffffff : hexToInt(PALETTE.warning), 1);
    g.fillCircle(3, 0, 2.8);
    g.restore();
  }

  private renderBoss(t: CombatTarget, state: RenderFrameState): void {
    const g = this.worldGraphics;
    const fx = this.fxGraphics;
    const isPhase2 = t.hp < t.maxHp * 0.5;
    const auraColor = hexToInt(
      isPhase2 ? PALETTE.warning : state.anomaliaActiva ? PALETTE.stellarCore : PALETTE.boss
    );
    const auraAlpha = isPhase2 ? 0.55 + 0.2 * Math.sin(state.visualTime * 10) : 0.42;

    fx.lineStyle(isPhase2 ? 4 : 3.5, auraColor, auraAlpha);
    fx.strokeCircle(t.x, t.y, t.radius + 8);

    if (t.telegraph > 0) {
      g.lineStyle(2.6, hexToInt(PALETTE.warning), t.telegraph * 0.9);
      g.strokeCircle(t.x, t.y, t.radius + 7);
      if (t.telegraph > 0.15) {
        this.renderBossTelegraphLines(t, isPhase2);
      }
    }

    if (t.empStunTimer > 0) {
      g.lineStyle(2, hexToInt(PALETTE.shield), 0.95);
      this.drawDashedCircle(g, t.x, t.y, t.radius + 11, 0.25, 0.22);
    }

    g.save();
    g.translateCanvas(t.x, t.y);
    g.rotateCanvas(t.rotation);

    const wingFill = t.hitFlash > 0 ? 0xffffff : state.anomaliaActiva ? 0x4c1d95 : 0x9f1239;
    const wingStroke = state.anomaliaActiva ? 0xf0abfc : 0xff2e63;
    g.fillStyle(wingFill, 1);
    g.lineStyle(2, wingStroke, 1);
    g.beginPath();
    g.moveTo(22, -16);
    g.lineTo(-26, -32);
    g.lineTo(-34, -12);
    g.lineTo(-34, 12);
    g.lineTo(-26, 32);
    g.lineTo(22, 16);
    g.closePath();
    g.fillPath();
    g.strokePath();

    const coreFill =
      t.hitFlash > 0 ? 0xffffff : state.anomaliaActiva ? 0xe040fb : hexToInt(PALETTE.boss);
    g.fillStyle(coreFill, 1);
    g.lineStyle(1.4, 0xfff1f2, 1);
    g.beginPath();
    g.moveTo(39, 0);
    g.lineTo(14, -20);
    g.lineTo(-22, -20);
    g.lineTo(-28, 0);
    g.lineTo(-22, 20);
    g.lineTo(14, 20);
    g.closePath();
    g.fillPath();
    g.strokePath();

    const turretStroke = state.anomaliaActiva ? 0xe040fb : 0xff2e63;
    g.fillStyle(0x030508, 1);
    g.lineStyle(1.4, turretStroke, 1);
    g.fillRect(-6, -24, 16, 8);
    g.strokeRect(-6, -24, 16, 8);
    g.fillRect(-6, 16, 16, 8);
    g.strokeRect(-6, 16, 16, 8);

    g.fillStyle(t.telegraph > 0 ? 0xffffff : hexToInt(PALETTE.warning), 1);
    g.fillCircle(8, 0, 7);
    g.restore();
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
    const barH = 3.5;
    const ratio = Math.max(0, t.hp / t.maxHp);
    const bx = t.x - barW / 2;
    const by = t.y - t.radius - 13;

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

      fx.lineStyle(beam.width * 0.75, 0xffffff, alpha);
      fx.beginPath();
      fx.moveTo(beam.x1, beam.y1);
      fx.lineTo(beam.x2, beam.y2);
      fx.strokePath();
    }
  }

  private renderProjectiles(projectiles: readonly Projectile[]): void {
    const fx = this.fxGraphics;
    for (const p of projectiles) {
      const color = hexToInt(p.color);
      if (p.fleetKind === 'corbeta') {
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
        continue;
      }

      if (p.fleetKind === 'fragata') {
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
        continue;
      }

      const tailFactor = p.fromPlayer ? 0.036 : 0.048;
      fx.lineStyle(p.radius * 2.1, color, 0.55);
      fx.beginPath();
      fx.moveTo(p.x, p.y);
      fx.lineTo(p.x - p.vx * tailFactor, p.y - p.vy * tailFactor);
      fx.strokePath();

      fx.lineStyle(Math.max(1.2, p.radius * 0.8), 0xffffff, 0.95);
      fx.beginPath();
      fx.moveTo(p.x, p.y);
      fx.lineTo(p.x - p.vx * (tailFactor * 0.55), p.y - p.vy * (tailFactor * 0.55));
      fx.strokePath();

      fx.fillStyle(color, 0.95);
      fx.fillCircle(p.x, p.y, p.radius * 1.1);
    }
  }

  private renderPlayerShip(state: RenderFrameState): void {
    const { stats, visualTime, mejoras, tecnologia, postura } = state;
    const g = this.worldGraphics;
    const fx = this.fxGraphics;

    if (postura === 'asalto') {
      fx.save();
      fx.translateCanvas(SHIP_X, SHIP_Y);
      fx.rotateCanvas(visualTime * 1.4);
      fx.lineStyle(1.6, hexToInt(PALETTE.enemy), 0.28 + 0.14 * Math.sin(visualTime * 6));
      this.drawDashedCircle(fx, 0, 0, 35, 0.23, 0.34);
      fx.restore();
    } else if (postura === 'escudo') {
      fx.lineStyle(1.6, hexToInt(PALETTE.positive), 0.25 + 0.12 * Math.sin(visualTime * 4));
      this.drawRegularPolygonStroke(fx, SHIP_X, SHIP_Y, 8, 35, -visualTime * 0.8);
    }

    if (state.sobrecargaTimer > 0) {
      fx.lineStyle(2, hexToInt(PALETTE.warning), 0.45 + 0.25 * Math.sin(visualTime * 12));
      fx.strokeCircle(SHIP_X, SHIP_Y, 34);
    }

    if (state.escudoActual > 0) {
      const shieldRatio = Math.max(0.25, state.escudoActual / Math.max(1, stats.escudoMax));
      const shieldColor = hexToInt(
        postura === 'escudo'
          ? PALETTE.positive
          : tecnologia.escudoReflector
            ? '#67E8F9'
            : PALETTE.shield
      );
      fx.lineStyle(mejoras.cascoEscudo >= 15 ? 7 : 5.5, shieldColor, 0.22 + shieldRatio * 0.28);
      fx.strokeCircle(SHIP_X, SHIP_Y, 28);
      fx.lineStyle(1.6, 0xe0f2fe, 0.55 + shieldRatio * 0.4);
      fx.strokeCircle(SHIP_X, SHIP_Y, 28);
      fx.lineStyle(1.2, shieldColor, 0.35);
      fx.strokeCircle(SHIP_X, SHIP_Y, 24);
      if (mejoras.cascoEscudo >= 10) {
        fx.lineStyle(1.4, shieldColor, 0.35 + shieldRatio * 0.25);
        this.drawRegularPolygonStroke(fx, SHIP_X, SHIP_Y, 6, 32, visualTime * 0.75);
      }
    }

    const cadBoost = mejoras.cadencia >= 10 ? 5 : 0;
    const flicker = 6 + cadBoost + ((Math.sin(visualTime * 52) + 1) * 0.5) * 6;
    const thrusterColor = hexToInt(
      state.sobrecargaTimer > 0
        ? PALETTE.warning
        : postura === 'asalto'
          ? PALETTE.enemy
          : PALETTE.shipAndDrone
    );

    fx.save();
    fx.translateCanvas(SHIP_X, SHIP_Y);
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

    g.save();
    g.translateCanvas(SHIP_X, SHIP_Y);
    g.rotateCanvas(state.shipAngle);

    if (mejoras.danoCanon >= 10) {
      g.fillStyle(0x00f0ff, 1);
      g.fillRect(2, -14, 13, 2.5);
      g.fillRect(2, 11.5, 13, 2.5);
    }

    g.fillStyle(state.shipHitFlash > 0 ? 0xffffff : 0xcbd5e1, 1);
    g.lineStyle(1.4, hexToInt(postura === 'asalto' ? PALETTE.enemy : PALETTE.shipAndDrone), 1);
    g.beginPath();
    g.moveTo(14, 0);
    g.lineTo(-13, -17);
    g.lineTo(-9, -4);
    g.lineTo(-9, 4);
    g.lineTo(-13, 17);
    g.closePath();
    g.fillPath();
    g.strokePath();

    if (mejoras.cascoEscudo >= 5) {
      g.lineStyle(1.8, 0x00f0ff, 1);
      g.beginPath();
      g.moveTo(4, -12);
      g.lineTo(-10, -15);
      g.moveTo(4, 12);
      g.lineTo(-10, 15);
      g.strokePath();
    }

    g.fillStyle(state.shipHitFlash > 0 ? 0xffffff : 0xf8fafc, 1);
    g.lineStyle(1.6, 0x00f0ff, 1);
    g.beginPath();
    g.moveTo(22, 0);
    g.lineTo(-4, -10);
    g.lineTo(-13, -7);
    g.lineTo(-9, 0);
    g.lineTo(-13, 7);
    g.lineTo(-4, 10);
    g.closePath();
    g.fillPath();
    g.strokePath();

    if (mejoras.danoCanon >= 20) {
      g.fillStyle(hexToInt(PALETTE.mineralGold), 1);
      g.fillCircle(22, 0, 3);
    }

    if (tecnologia.hazDesintegrador && state.disintegratorProgress > 0) {
      const readySoon = state.disintegratorProgress >= 5 / 6;
      fx.save();
      fx.translateCanvas(SHIP_X, SHIP_Y);
      fx.rotateCanvas(state.shipAngle);
      fx.fillStyle(
        readySoon ? 0xffffff : hexToInt(PALETTE.stellarCore),
        0.45 + state.disintegratorProgress * 0.55
      );
      fx.fillCircle(23, 0, readySoon ? 3.4 : 2.1);
      fx.restore();
    }

    g.fillStyle(0x030508, 1);
    g.lineStyle(1.2, hexToInt(PALETTE.shipAndDrone), 1);
    g.fillEllipse(5, 0, 11, 5.2, 20);
    g.strokeEllipse(5, 0, 11, 5.2, 20);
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

      g.save();
      g.translateCanvas(dx, dy);
      g.rotateCanvas(droneAngle);
      g.fillStyle(0x030508, 1);
      g.lineStyle(1.6, cyan, 1);
      g.fillCircle(0, 0, 7.5);
      g.strokeCircle(0, 0, 7.5);

      g.fillStyle(0xf8fafc, 1);
      g.beginPath();
      g.moveTo(6.5, 0);
      g.lineTo(-3.5, -4);
      g.lineTo(-1.5, 0);
      g.lineTo(-3.5, 4);
      g.closePath();
      g.fillPath();

      g.fillStyle(cyan, 1);
      g.fillCircle(1, 0, 1.6);
      g.restore();
    }
  }

  private renderFleetShips(state: RenderFrameState): void {
    const g = this.worldGraphics;
    for (const unit of state.fleetUnits) {
      const def = FLEET_DEFINITIONS.find((f) => f.key === unit.key);
      if (!def) continue;

      const fx = SHIP_X + Math.cos(unit.angle) * def.radioOrbita;
      const fy = SHIP_Y + Math.sin(unit.angle) * def.radioOrbita;
      const angle = state.activeTarget
        ? Math.atan2(state.activeTarget.y - fy, state.activeTarget.x - fx)
        : unit.angle + Math.PI / 2;

      g.save();
      g.translateCanvas(fx, fy);
      g.rotateCanvas(angle);
      g.fillStyle(0x060a12, 1);
      g.lineStyle(1.6, hexToInt(def.color), 1);
      this.traceFleetHull(g, unit);
      g.fillPath();
      g.strokePath();
      g.fillStyle(0xf8fafc, 1);
      g.fillCircle(2, 0, 1.8);
      g.restore();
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

  private renderScreenOverlays(state: RenderFrameState): void {
    const fx = this.fxGraphics;
    if (state.hitstopTimer > 0) {
      const pulse = 0.06 + 0.03 * Math.sin(this.fxPhase * 40);
      fx.lineStyle(6, 0xffffff, pulse);
      fx.strokeRect(
        this.visLeft + 3,
        this.visTop + 3,
        this.visWidth - 6,
        this.visHeight - 6
      );
    }

    if (state.sectorTransitionFlash > 0) {
      fx.fillStyle(
        hexToInt(state.sectorTransitionColor),
        Math.min(0.28, state.sectorTransitionFlash * 0.28)
      );
      fx.fillRect(
        this.visLeft - 24,
        this.visTop - 24,
        this.visWidth + 48,
        this.visHeight + 48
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

  private drawRotatedEllipse(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    angle: number,
    steps = 40
  ): void {
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const lx = Math.cos(t) * rx;
      const ly = Math.sin(t) * ry;
      const px = cx + lx * cosA - ly * sinA;
      const py = cy + lx * sinA + ly * cosA;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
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
