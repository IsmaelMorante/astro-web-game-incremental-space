import Phaser from 'phaser';
import {
  ART_HEIGHT,
  ART_SCALE,
  ART_WIDTH,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  PLANETS,
  SHIP_X,
  SHIP_Y,
  type PlanetId,
  type RenderFrameState,
} from '../game/types';
import { sectorBackgroundKey } from './assetKeys';

export interface SectorParallaxPalette {
  readonly farStarHex: string;
  readonly midStarHex: string;
  readonly nearStarHex: string;
  readonly ringHex: string;
  readonly nebulaPrimaryHex: string;
  readonly nebulaSecondaryHex: string;
}

const SECTOR_PARALLAX_PALETTES: Record<PlanetId, SectorParallaxPalette> = {
  1: {
    farStarHex: '#546E8F',
    midStarHex: '#F59E0B',
    nearStarHex: '#FDE047',
    ringHex: '#22D3EE',
    nebulaPrimaryHex: '#1A2942',
    nebulaSecondaryHex: '#F59E0B',
  },
  2: {
    farStarHex: '#0284C7',
    midStarHex: '#22D3EE',
    nearStarHex: '#E0F2FE',
    ringHex: '#67E8F9',
    nebulaPrimaryHex: '#0E345A',
    nebulaSecondaryHex: '#22D3EE',
  },
  3: {
    farStarHex: '#A855F7',
    midStarHex: '#E879F9',
    nearStarHex: '#67E8F9',
    ringHex: '#E879F9',
    nebulaPrimaryHex: '#3B1764',
    nebulaSecondaryHex: '#22D3EE',
  },
  4: {
    farStarHex: '#9A3412',
    midStarHex: '#FF5E3A',
    nearStarHex: '#FDE047',
    ringHex: '#F59E0B',
    nebulaPrimaryHex: '#45121B',
    nebulaSecondaryHex: '#F59E0B',
  },
  5: {
    farStarHex: '#6D28D9',
    midStarHex: '#A855F7',
    nearStarHex: '#67E8F9',
    ringHex: '#E879F9',
    nebulaPrimaryHex: '#241046',
    nebulaSecondaryHex: '#67E8F9',
  },
  6: {
    farStarHex: '#0D9488',
    midStarHex: '#34D399',
    nearStarHex: '#FDE047',
    ringHex: '#34D399',
    nebulaPrimaryHex: '#0F3838',
    nebulaSecondaryHex: '#E879F9',
  },
};

const ANOMALY_PARALLAX_PALETTE: SectorParallaxPalette = {
  farStarHex: '#9333EA',
  midStarHex: '#E879F9',
  nearStarHex: '#FDE047',
  ringHex: '#E040FB',
  nebulaPrimaryHex: '#2A0845',
  nebulaSecondaryHex: '#FF1E56',
};

export interface ViewportBounds {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export function snapToArtGrid(value: number): number {
  return Math.round(value / ART_SCALE) * ART_SCALE;
}

export function getSectorParallaxPalette(
  planetId: PlanetId,
  anomaliaActiva: boolean
): SectorParallaxPalette {
  if (anomaliaActiva) return ANOMALY_PARALLAX_PALETTE;
  return SECTOR_PARALLAX_PALETTES[planetId];
}

const HYPERSPACE_DURATION_SEC = 0.4;

export class ArenaBackdrop {
  private readonly hexToInt: (hex: string) => number;
  private readonly scene?: Phaser.Scene;
  private readonly backdropLayer?: Phaser.GameObjects.Container;
  private sectorSprite: Phaser.GameObjects.Image | null = null;

  private initialized = false;
  private lastPlanetId: PlanetId = 1;
  private lastAnomalia = false;
  private hyperspaceRemaining = 0;

  constructor(
    hexToInt: (hex: string) => number,
    scene?: Phaser.Scene,
    backdropLayer?: Phaser.GameObjects.Container
  ) {
    this.hexToInt = hexToInt;
    this.scene = scene;
    this.backdropLayer = backdropLayer;
  }

  destroy(): void {
    this.sectorSprite?.destroy();
    this.sectorSprite = null;
  }

  render(
    bg: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    bounds: ViewportBounds,
    dt = 0
  ): void {
    const safeDt = Math.max(0, dt);
    this.updateHyperspaceState(state, safeDt);

    const effectivePlanetId: PlanetId = state.anomaliaActiva ? 6 : state.planetaActual;
    const theme = PLANETS[effectivePlanetId].theme;
    const palette = getSectorParallaxPalette(state.planetaActual, state.anomaliaActiva);
    const bgEdgeHex = state.anomaliaActiva ? '#06020C' : theme.bgEdge;
    const bgCenterHex = state.anomaliaActiva ? '#19062C' : theme.bgCenter;
    const hasSectorSprite = this.syncSectorSprite(
      effectivePlanetId,
      state.anomaliaActiva,
      bounds,
      state.visualTime
    );

    const bgRadius = Math.max(540, Math.hypot(bounds.width, bounds.height) * 0.55);
    if (!hasSectorSprite) {
      bg.fillStyle(this.hexToInt(bgEdgeHex), 1);
      bg.fillRect(bounds.left - 24, bounds.top - 24, bounds.width + 48, bounds.height + 48);

      const centerColor = this.hexToInt(bgCenterHex);
      for (let i = 5; i >= 1; i--) {
        const frac = i / 5;
        bg.fillStyle(centerColor, 0.16 * (1 - frac * 0.7));
        bg.fillCircle(SHIP_X, SHIP_Y, bgRadius * frac);
      }
    }

    this.renderWarpGrid(bg, state, bounds, theme.particleColor);
    this.renderSectorAtmosphere(bg, effectivePlanetId, state.anomaliaActiva, palette, bounds, state.visualTime);
    this.renderParallaxStars(bg, state, bounds, palette);
    this.renderAmbientMotes(bg, state, bounds, theme.particleColor);
    this.renderOrbitalGuideRings(bg, state, palette);
    this.renderBackgroundEventFx(bg, fx, state, bounds, bgRadius);
    this.renderHyperspaceTransition(fx, state, bounds);
  }

  private updateHyperspaceState(state: RenderFrameState, dt: number): void {
    if (!this.initialized) {
      this.initialized = true;
      this.lastPlanetId = state.planetaActual;
      this.lastAnomalia = state.anomaliaActiva;
      return;
    }

    if (state.planetaActual !== this.lastPlanetId || state.anomaliaActiva !== this.lastAnomalia) {
      this.lastPlanetId = state.planetaActual;
      this.lastAnomalia = state.anomaliaActiva;
      this.hyperspaceRemaining = HYPERSPACE_DURATION_SEC;
      return;
    }

    if (this.hyperspaceRemaining > 0) {
      this.hyperspaceRemaining = Math.max(0, this.hyperspaceRemaining - dt);
    }
  }

  private syncSectorSprite(
    planetId: PlanetId,
    anomaliaActiva: boolean,
    bounds: ViewportBounds,
    visualTime: number
  ): boolean {
    if (!this.scene || !this.backdropLayer) return false;

    const key = sectorBackgroundKey(planetId);
    if (!this.scene.textures.exists(key)) {
      this.sectorSprite?.setVisible(false);
      return false;
    }

    if (!this.sectorSprite) {
      this.sectorSprite = this.scene.add.image(SHIP_X, SHIP_Y, key).setOrigin(0.5);
      this.backdropLayer.add(this.sectorSprite);
    } else if (this.sectorSprite.texture.key !== key) {
      this.sectorSprite.setTexture(key);
    }

    const driftX = snapToArtGrid(Math.sin(visualTime * 0.17) * 6);
    const driftY = snapToArtGrid(Math.cos(visualTime * 0.13) * 4);
    const coverScale = Math.max(
      ART_SCALE,
      (bounds.width + 16) / ART_WIDTH,
      (bounds.height + 16) / ART_HEIGHT
    );

    this.sectorSprite
      .setVisible(true)
      .setPosition(SHIP_X + driftX, SHIP_Y + driftY)
      .setScale(coverScale);

    if (anomaliaActiva) {
      this.sectorSprite.setTint(0xe8b4ff).setAlpha(0.88);
    } else {
      this.sectorSprite.clearTint().setAlpha(0.92);
    }

    return true;
  }

  private renderHyperspaceTransition(
    fx: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    bounds: ViewportBounds
  ): void {
    if (this.hyperspaceRemaining <= 0) return;

    const progress = 1 - this.hyperspaceRemaining / HYPERSPACE_DURATION_SEC;
    const fade = Math.max(0, 1 - progress);
    const flashAlpha = Math.sin(Math.min(1, progress * 1.25) * Math.PI) * 0.36;

    if (flashAlpha > 0.005) {
      fx.fillStyle(0xbff8ff, flashAlpha);
      fx.fillRect(bounds.left - 24, bounds.top - 24, bounds.width + 48, bounds.height + 48);
    }

    for (const star of state.stars) {
      const sx = snapToArtGrid(bounds.left + (star.x / LOGICAL_WIDTH) * bounds.width);
      const sy = snapToArtGrid(bounds.top + (star.y / LOGICAL_HEIGHT) * bounds.height);
      const streakLen = snapToArtGrid((70 + star.layer * 55) * (0.35 + fade * 0.95));
      const streakColor = star.layer === 2 ? 0xffffff : 0x00f0ff;
      const streakHeight = star.layer === 2 ? ART_SCALE * 2 : ART_SCALE;

      fx.fillStyle(streakColor, Math.min(0.95, 0.3 + fade * 0.65));
      fx.fillRect(sx - streakLen * 0.5, sy, streakLen, streakHeight);
    }
  }

  private renderParallaxStars(
    g: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    bounds: ViewportBounds,
    palette: SectorParallaxPalette
  ): void {
    const layerColors = [
      this.hexToInt(palette.farStarHex),
      this.hexToInt(palette.midStarHex),
      this.hexToInt(palette.nearStarHex),
    ];

    for (const star of state.stars) {
      const parallaxMult = star.layer === 2 ? 1.0 : star.layer === 1 ? 0.92 : 0.85;
      const sx = snapToArtGrid(
        bounds.left + ((star.x * parallaxMult) / LOGICAL_WIDTH) * bounds.width
      );
      const sy = snapToArtGrid(bounds.top + (star.y / LOGICAL_HEIGHT) * bounds.height);
      const twinkle = 0.6 + 0.4 * Math.sin(star.twinklePhase);
      const pxSize = star.layer === 2 ? ART_SCALE * 2 : ART_SCALE;
      g.fillStyle(layerColors[star.layer], star.alpha * twinkle * 0.85);
      g.fillRect(sx, sy, pxSize, pxSize);
    }
  }

  private renderAmbientMotes(
    g: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    bounds: ViewportBounds,
    particleColorHex: string
  ): void {
    const moteColor = this.hexToInt(
      state.anomaliaActiva ? PALETTE.stellarCore : particleColorHex
    );
    for (const mote of state.ambientMotes) {
      const mx = snapToArtGrid(bounds.left + (mote.x / LOGICAL_WIDTH) * bounds.width);
      const my = snapToArtGrid(bounds.top + (mote.y / LOGICAL_HEIGHT) * bounds.height);
      const pxSize = Math.max(ART_SCALE, Math.round(mote.size / ART_SCALE) * ART_SCALE);
      g.fillStyle(moteColor, mote.alpha * 0.72);
      g.fillRect(mx, my, pxSize, pxSize);
    }
  }

  private renderOrbitalGuideRings(
    g: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    palette: SectorParallaxPalette
  ): void {
    const ringColor = this.hexToInt(palette.ringHex);
    const ringAlpha = state.anomaliaActiva ? 0.2 : 0.11;
    g.lineStyle(ART_SCALE, ringColor, ringAlpha);
    for (const r of [135, 215, 295]) {
      g.strokeEllipse(SHIP_X, SHIP_Y, r * 2.48, r * 1.72, 48);
    }
  }

  private renderBackgroundEventFx(
    bg: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    bounds: ViewportBounds,
    bgRadius: number
  ): void {
    if (state.activeEvent?.key === 'lluviaOro') {
      fx.lineStyle(ART_SCALE, this.hexToInt(PALETTE.mineralGold), 0.65);
      for (const m of state.meteorStreaks) {
        const mx = bounds.left + (m.x / LOGICAL_WIDTH) * bounds.width;
        const my = bounds.top + (m.y / LOGICAL_HEIGHT) * bounds.height;
        const spd = Math.hypot(m.vx, m.vy) || 1;
        fx.beginPath();
        fx.moveTo(mx, my);
        fx.lineTo(mx - (m.vx / spd) * m.len, my - (m.vy / spd) * m.len);
        fx.strokePath();
      }
      return;
    }

    if (state.activeEvent?.key === 'fisuraNucleos') {
      bg.lineStyle(48, 0xe040fb, 0.16);
      bg.strokeCircle(SHIP_X, SHIP_Y, bgRadius * 0.85);
    }
  }

  private renderWarpGrid(
    g: Phaser.GameObjects.Graphics,
    state: RenderFrameState,
    bounds: ViewportBounds,
    accentHex: string
  ): void {
    const warpGrid = state.warpGrid;
    if (warpGrid.length === 0) return;

    const cols = 19;
    const rows = 13;
    const cellSize = 50;
    const visRight = bounds.left + bounds.width;
    const visBottom = bounds.top + bounds.height;
    const gridColor = this.hexToInt(state.anomaliaActiva ? '#E040FB' : accentHex);
    const lineAlpha = state.anomaliaActiva ? 0.14 : 0.1;

    g.lineStyle(1, gridColor, lineAlpha);
    g.beginPath();

    for (let r = 0; r < rows; r++) {
      this.traceGridRow(g, warpGrid, r, cols, bounds.left, visRight);
    }

    for (let c = 0; c < cols; c++) {
      this.traceGridCol(g, warpGrid, c, cols, rows, bounds.top, visBottom);
    }

    this.traceExtraGridLines(g, bounds, visRight, visBottom, cellSize);
    g.strokePath();

    g.fillStyle(gridColor, 0.24);
    for (let r = 2; r < rows - 1; r += 2) {
      for (let c = 2; c < cols - 1; c += 2) {
        const node = warpGrid[r * cols + c];
        g.fillRect(snapToArtGrid(node.x) - 1, snapToArtGrid(node.y) - 1, ART_SCALE, ART_SCALE);
      }
    }
  }

  private traceGridRow(
    g: Phaser.GameObjects.Graphics,
    warpGrid: RenderFrameState['warpGrid'],
    row: number,
    cols: number,
    visLeft: number,
    visRight: number
  ): void {
    const firstNode = warpGrid[row * cols];
    g.moveTo(visLeft < firstNode.x ? visLeft - 24 : firstNode.x, firstNode.y);
    if (visLeft < firstNode.x) g.lineTo(firstNode.x, firstNode.y);
    for (let c = 1; c < cols; c++) {
      const node = warpGrid[row * cols + c];
      g.lineTo(node.x, node.y);
    }
    const lastNode = warpGrid[row * cols + (cols - 1)];
    if (visRight > lastNode.x) g.lineTo(visRight + 24, lastNode.y);
  }

  private traceGridCol(
    g: Phaser.GameObjects.Graphics,
    warpGrid: RenderFrameState['warpGrid'],
    col: number,
    cols: number,
    rows: number,
    visTop: number,
    visBottom: number
  ): void {
    const firstNode = warpGrid[col];
    g.moveTo(firstNode.x, visTop < firstNode.y ? visTop - 24 : firstNode.y);
    if (visTop < firstNode.y) g.lineTo(firstNode.x, firstNode.y);
    for (let r = 1; r < rows; r++) {
      const node = warpGrid[r * cols + col];
      g.lineTo(node.x, node.y);
    }
    const lastNode = warpGrid[(rows - 1) * cols + col];
    if (visBottom > lastNode.y) g.lineTo(lastNode.x, visBottom + 24);
  }

  private traceExtraGridLines(
    g: Phaser.GameObjects.Graphics,
    bounds: ViewportBounds,
    visRight: number,
    visBottom: number,
    cellSize: number
  ): void {
    for (let y = -cellSize; y >= bounds.top - cellSize; y -= cellSize) {
      g.moveTo(bounds.left - 24, y);
      g.lineTo(visRight + 24, y);
    }
    for (let y = LOGICAL_HEIGHT + cellSize; y <= visBottom + cellSize; y += cellSize) {
      g.moveTo(bounds.left - 24, y);
      g.lineTo(visRight + 24, y);
    }
    for (let x = -cellSize; x >= bounds.left - cellSize; x -= cellSize) {
      g.moveTo(x, bounds.top - 24);
      g.lineTo(x, visBottom + 24);
    }
    for (let x = LOGICAL_WIDTH + cellSize; x <= visRight + cellSize; x += cellSize) {
      g.moveTo(x, bounds.top - 24);
      g.lineTo(x, visBottom + 24);
    }
  }

  private renderSectorAtmosphere(
    g: Phaser.GameObjects.Graphics,
    planetId: PlanetId,
    anomaliaActiva: boolean,
    palette: SectorParallaxPalette,
    bounds: ViewportBounds,
    visualTime: number
  ): void {
    if (anomaliaActiva) {
      const outerR = Math.max(540, Math.hypot(bounds.width, bounds.height) * 0.55);
      g.lineStyle(54, this.hexToInt(palette.nebulaSecondaryHex), 0.11);
      g.strokeCircle(SHIP_X, SHIP_Y, outerR * 0.8);
      g.lineStyle(34, this.hexToInt(palette.ringHex), 0.15);
      g.strokeCircle(SHIP_X, SHIP_Y, outerR * 0.94);
      return;
    }

    const primary = this.hexToInt(palette.nebulaPrimaryHex);
    const secondary = this.hexToInt(palette.nebulaSecondaryHex);

    if (planetId === 1) {
      // S1: Iron dust belt bands
      g.fillStyle(primary, 0.24);
      g.fillEllipse(bounds.left + bounds.width * 0.18, bounds.top + bounds.height * 0.22, 260, 120);
      g.fillStyle(secondary, 0.06);
      g.fillEllipse(bounds.left + bounds.width * 0.82, bounds.top + bounds.height * 0.78, 280, 130);
      return;
    }

    if (planetId === 2) {
      // S2: Cobalt rings
      const ringX = bounds.left + bounds.width * 0.85;
      const ringY = bounds.top + bounds.height * 0.18;
      g.lineStyle(14, secondary, 0.14);
      this.drawRotatedEllipse(g, ringX, ringY, 280, 95, -0.35, 44);
      g.lineStyle(ART_SCALE, this.hexToInt(palette.ringHex), 0.32);
      this.drawRotatedEllipse(g, ringX, ringY, 305, 108, -0.35, 44);
      return;
    }

    if (planetId === 3) {
      // S3: Twin plasma nebulae
      const n1x = bounds.left + bounds.width * 0.2;
      const n1y = bounds.top + bounds.height * 0.23;
      const n2x = bounds.left + bounds.width * 0.82;
      const n2y = bounds.top + bounds.height * 0.8;
      for (let i = 3; i >= 1; i--) {
        g.fillStyle(this.hexToInt(palette.midStarHex), 0.05 * (4 - i));
        g.fillCircle(n1x, n1y, (250 * i) / 3);
        g.fillStyle(secondary, 0.04 * (4 - i));
        g.fillCircle(n2x, n2y, (270 * i) / 3);
      }
      return;
    }

    if (planetId === 4) {
      // S4: Solar corona embers
      const outerR = Math.max(540, Math.hypot(bounds.width, bounds.height) * 0.55);
      g.lineStyle(58, this.hexToInt(palette.midStarHex), 0.1);
      g.strokeCircle(SHIP_X, SHIP_Y, outerR * 0.82);
      g.lineStyle(36, secondary, 0.13);
      g.strokeCircle(SHIP_X, SHIP_Y, outerR * 0.96);
      return;
    }

    if (planetId === 5) {
      // S5: Gravity well accretion discs
      g.lineStyle(8, this.hexToInt(palette.midStarHex), 0.14);
      this.drawRotatedEllipse(g, SHIP_X, SHIP_Y, 360, 210, 0.24, 48);
      g.lineStyle(ART_SCALE, secondary, 0.22);
      this.drawRotatedEllipse(g, SHIP_X, SHIP_Y, 390, 228, 0.24, 48);
      return;
    }

    // S6: Chrono rifts
    const pulse = 0.14 + 0.06 * Math.sin(visualTime * 1.8);
    g.lineStyle(ART_SCALE, this.hexToInt(palette.midStarHex), pulse);
    this.drawRotatedEllipse(g, SHIP_X, SHIP_Y, 340, 170, -0.45, 36);
    g.lineStyle(ART_SCALE, secondary, pulse * 0.85);
    this.drawRotatedEllipse(g, SHIP_X, SHIP_Y, 340, 170, 0.45, 36);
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
}
