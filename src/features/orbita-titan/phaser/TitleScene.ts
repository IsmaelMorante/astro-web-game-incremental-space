import Phaser from 'phaser';
import { spaceAudio } from '../game/audio';
import { createInitialStars } from '../game/entities';
import { formatCredits, formatInt, formatTimeMMSS } from '../game/formulas';
import { clearSaveData, loadSaveData } from '../game/storage';
import {
  ART_HEIGHT,
  ART_SCALE,
  ART_WIDTH,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  PLANETS,
  createInitialSaveData,
  type SaveDataV2,
  type Star,
} from '../game/types';
import { snapToArtGrid } from './ArenaBackdrop';
import { hexToInt } from './ArenaRenderer';
import { sectorBackgroundKey } from './assetKeys';
import { routeKeyInput } from './InputRouter';
import { MIN_TOUCH_TARGET_PX } from './layout';
import {
  PIXEL_PALETTE,
  drawPixelButton,
  drawPixelCornerBrackets,
  drawPixelPanel,
  makePixelTextStyle,
} from './pixelUi';
import { sceneBridge } from './sceneBridge';

interface ArcadeButton {
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  width: number;
  height: number;
  readonly primary: boolean;
  hovered: boolean;
}

interface FeatureBadgeSpec {
  readonly label: string;
  readonly color: string;
}

interface FeatureBadgeRefs {
  readonly spec: FeatureBadgeSpec;
  readonly text: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
}

const V2_BADGES: readonly FeatureBadgeSpec[] = [
  { label: '6 SECTORES', color: PALETTE.shipAndDrone },
  { label: '16 MINERALES', color: PALETTE.mineralGold },
  { label: '24 HABILIDADES', color: PALETTE.positive },
  { label: 'SALTO HIPERESPACIAL', color: PALETTE.stellarCore },
];

export class TitleScene extends Phaser.Scene {
  private backdropSprite: Phaser.GameObjects.Image | null = null;
  private bgGraphics!: Phaser.GameObjects.Graphics;
  private emblemGraphics!: Phaser.GameObjects.Graphics;
  private cardGraphics!: Phaser.GameObjects.Graphics;
  private stationSprite: Phaser.GameObjects.Image | null = null;
  private droneSprites: Phaser.GameObjects.Image[] = [];
  private badgeRefs: FeatureBadgeRefs[] = [];

  private titleText!: Phaser.GameObjects.Text;
  private subtitleText!: Phaser.GameObjects.Text;
  private descText!: Phaser.GameObjects.Text;
  private summaryLinesText: Phaser.GameObjects.Text | null = null;
  private summaryTitleText: Phaser.GameObjects.Text | null = null;
  private legendText!: Phaser.GameObjects.Text;
  private promptHintText!: Phaser.GameObjects.Text;

  private primaryBtn!: ArcadeButton;
  private secondaryBtn: ArcadeButton | null = null;

  private stars: Star[] = [];
  private animTime = 0;
  private emblemCenter = { x: 400, y: 120, radius: 44 };
  private savedData: SaveDataV2 = createInitialSaveData();
  private hasExistingSave = false;
  private transitioning = false;
  private unsubLayout: (() => void) | null = null;

  constructor() {
    super('title');
  }

  init(): void {
    this.transitioning = false;
    this.animTime = 0;
    this.backdropSprite = null;
    this.stationSprite = null;
    this.droneSprites = [];
    this.badgeRefs = [];
    const loaded = loadSaveData();
    this.savedData = loaded.data;
    this.hasExistingSave = loaded.hasExistingSave;
    sceneBridge.setActiveModal(null);
    sceneBridge.setScreen('TITLE');
  }

  create(): void {
    this.stars = createInitialStars();

    const bgKey = sectorBackgroundKey(6);
    if (this.textures.exists(bgKey)) {
      this.backdropSprite = this.add.image(0, 0, bgKey).setOrigin(0.5).setAlpha(0.76);
    }

    this.bgGraphics = this.add.graphics();
    this.emblemGraphics = this.add.graphics();
    this.cardGraphics = this.add.graphics();

    if (this.textures.exists('station-t5')) {
      this.stationSprite = this.add
        .image(0, 0, 'station-t5')
        .setScale(ART_SCALE)
        .setOrigin(0.5);
    }
    if (this.textures.exists('drone-support')) {
      for (let i = 0; i < 2; i++) {
        this.droneSprites.push(
          this.add.image(0, 0, 'drone-support').setScale(ART_SCALE).setOrigin(0.5)
        );
      }
    }

    this.subtitleText = this.add
      .text(0, 0, 'OPERACIÓN SECTOR ORBITAL · V2', {
        ...makePixelTextStyle(11, PALETTE.shipAndDrone),
        letterSpacing: 2,
      })
      .setOrigin(0.5, 0);

    this.titleText = this.add
      .text(
        0,
        0,
        'ÓRBITA TITÁN',
        makePixelTextStyle(36, PALETTE.textPrimary, { variant: 'display', shadowOffset: 3 })
      )
      .setOrigin(0.5, 0);

    this.badgeRefs = V2_BADGES.map((spec) => ({
      spec,
      text: this.add
        .text(0, 0, spec.label, makePixelTextStyle(10, spec.color))
        .setOrigin(0.5),
      x: 0,
      y: 0,
      w: 110,
      h: 22,
    }));

    this.descText = this.add
      .text(
        0,
        0,
        'Combate orbital automático, fijación táctica, árbol de 24 habilidades, Maestría de Sector, Fiebre Mineral y Salto Hiperespacial.',
        {
          ...makePixelTextStyle(12, PALETTE.textSecondary, { bold: false, align: 'center' }),
          lineSpacing: 5,
          wordWrap: { width: 440 },
        }
      )
      .setOrigin(0.5, 0);

    this.summaryTitleText = null;
    this.summaryLinesText = null;
    if (this.hasExistingSave) {
      this.summaryTitleText = this.add
        .text(0, 0, 'BITÁCORA DETECTADA', makePixelTextStyle(11, PALETTE.positive, { variant: 'display' }))
        .setOrigin(0.5, 0);

      this.summaryLinesText = this.add
        .text(0, 0, this.buildSummaryText(), {
          ...makePixelTextStyle(11, PALETTE.textPrimary, { align: 'center' }),
          lineSpacing: 5,
        })
        .setOrigin(0.5, 0);
    }

    const btnW = Math.min(280, Math.max(220, this.scale.width - 48));
    this.primaryBtn = this.createArcadeButton(
      this.hasExistingSave ? 'Continuar partida' : 'Iniciar misión',
      btnW,
      48,
      true,
      () => this.startMission(this.hasExistingSave ? this.savedData : createInitialSaveData())
    );

    this.secondaryBtn = null;
    if (this.hasExistingSave) {
      this.secondaryBtn = this.createArcadeButton(
        'Nueva partida',
        btnW,
        MIN_TOUCH_TARGET_PX,
        false,
        () => {
          clearSaveData();
          this.startMission(createInitialSaveData());
        }
      );
    }

    this.promptHintText = this.add
      .text(
        0,
        0,
        this.hasExistingSave
          ? '[Enter / Espacio] Continuar partida'
          : '[Enter / Espacio] Iniciar misión',
        makePixelTextStyle(10, PALETTE.shipAndDrone)
      )
      .setOrigin(0.5, 0);

    this.legendText = this.add
      .text(
        0,
        0,
        'Espacio Deflector · R Nova · F Flota · Tab Objetivo · Q/W/E Módulos · Esc Pausa',
        {
          ...makePixelTextStyle(10, PALETTE.textSecondary, { bold: false, align: 'center' }),
          lineSpacing: 4,
          wordWrap: { width: 480 },
        }
      )
      .setOrigin(0.5, 0);

    this.input.on('pointerdown', this.handleFirstGesture);
    this.input.keyboard?.on('keydown', this.handleKeyDown);
    this.unsubLayout = sceneBridge.on('layout:changed', ({ layout }) => {
      this.layoutElements(layout.width, layout.height);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupListeners);
    this.layoutElements(this.scale.width, this.scale.height);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.animTime += dt;
    this.drawOrbitalBackground(this.scale.width, this.scale.height);
    this.animatePixelShowcase();
  }

  private animatePixelShowcase(): void {
    const { x: cx, y: cy, radius } = this.emblemCenter;
    if (this.stationSprite) {
      const bobY = Math.round(Math.sin(this.animTime * 1.8) * 2);
      this.stationSprite.setPosition(cx, cy + bobY);
      this.stationSprite.setRotation(Math.sin(this.animTime * 0.5) * 0.08);
    }
    if (this.droneSprites.length > 0) {
      const orbitR = radius * 0.92;
      this.droneSprites.forEach((drone, idx) => {
        const angle = this.animTime * 1.35 + idx * Math.PI;
        const dx = Math.round(cx + Math.cos(angle) * orbitR);
        const dy = Math.round(cy + Math.sin(angle) * orbitR * 0.62);
        drone.setPosition(dx, dy);
        drone.setRotation(angle + Math.PI / 2);
      });
    }
  }

  private readonly handleFirstGesture = (): void => {
    spaceAudio.unlockFromUserGesture();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    spaceAudio.unlockFromUserGesture();
    const action = routeKeyInput(
      {
        code: event.code,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        repeat: event.repeat,
      },
      sceneBridge.getInputContext()
    );

    if (action?.type === 'START_OR_CONTINUE') {
      event.preventDefault();
      this.startMission(this.hasExistingSave ? this.savedData : createInitialSaveData());
    }
  };

  private readonly cleanupListeners = (): void => {
    this.input.off('pointerdown', this.handleFirstGesture);
    this.input.keyboard?.off('keydown', this.handleKeyDown);
    this.unsubLayout?.();
    this.unsubLayout = null;
  };

  private buildSummaryText(): string {
    const planet = PLANETS[this.savedData.planetaActual];
    const parts = [
      `S${planet.id}: ${planet.nombre}`,
      `Créditos: ${formatCredits(this.savedData.creditos)}`,
    ];
    if (this.savedData.nucleos > 0) {
      parts.push(`Núcleos: ${formatInt(this.savedData.nucleos)}`);
    }
    if (this.savedData.fragmentosSingularidad > 0) {
      parts.push(`FS: ${formatInt(this.savedData.fragmentosSingularidad)}`);
    }
    if (this.savedData.prestigioNivel > 0) {
      parts.push(`Prestigio: Nv. ${this.savedData.prestigioNivel}`);
    }
    parts.push(`Tiempo: ${formatTimeMMSS(this.savedData.tiempoJugadoSegundos)}`);
    return parts.join('  ·  ');
  }

  private startMission(saveData: SaveDataV2): void {
    if (this.transitioning) return;
    this.transitioning = true;
    spaceAudio.unlockFromUserGesture();
    spaceAudio.playUpgrade();

    sceneBridge.initEngine(saveData);
    sceneBridge.setScreen('PLAYING');

    if (this.scene.manager.getScene('game')) {
      this.scene.start('game');
    }
  }

  private createArcadeButton(
    text: string,
    width: number,
    height: number,
    primary: boolean,
    onClick: () => void
  ): ArcadeButton {
    const safeW = Math.max(MIN_TOUCH_TARGET_PX, width);
    const safeH = Math.max(MIN_TOUCH_TARGET_PX, height);
    const container = this.add.container(0, 0);
    const bg = this.add.graphics();
    const label = this.add
      .text(
        0,
        0,
        text,
        makePixelTextStyle(primary ? 14 : 12, primary ? PIXEL_PALETTE.outerBorderHex : PALETTE.textPrimary, {
          variant: 'display',
          shadowOffset: primary ? 0 : 1,
        })
      )
      .setOrigin(0.5);

    container.add([bg, label]);
    container.setSize(safeW, safeH);
    container.setInteractive({ useHandCursor: true });

    const btn: ArcadeButton = {
      container,
      bg,
      label,
      width: safeW,
      height: safeH,
      primary,
      hovered: false,
    };
    this.redrawButton(btn, false);

    container.on('pointerover', () => {
      btn.hovered = true;
      this.redrawButton(btn, false);
    });
    container.on('pointerout', () => {
      btn.hovered = false;
      this.redrawButton(btn, false);
    });
    container.on('pointerdown', () => {
      spaceAudio.unlockFromUserGesture();
      this.redrawButton(btn, true);
    });
    container.on('pointerup', () => {
      this.redrawButton(btn, false);
      onClick();
    });

    return btn;
  }

  private resizeButton(btn: ArcadeButton, width: number): void {
    const safeW = Math.max(MIN_TOUCH_TARGET_PX, width);
    btn.width = safeW;
    btn.container.setSize(safeW, btn.height);
    this.redrawButton(btn, false);
  }

  private redrawButton(btn: ArcadeButton, pressed: boolean): void {
    const { bg, width, height, primary, hovered } = btn;
    const hw = Math.round(width / 2);
    const hh = Math.round(height / 2);

    if (primary) {
      const fill = pressed ? 0x0284c7 : hovered ? 0x7dd3fc : PIXEL_PALETTE.cyan;
      drawPixelButton(bg, -hw, -hh, width, height, {
        fill,
        bevelTop: pressed ? 0x0369a1 : 0xe0f2fe,
        bevelBottom: pressed ? 0xbae6fd : 0x0369a1,
        accentColor: PIXEL_PALETTE.cyan,
        enabled: true,
        hovered,
        active: true,
        clear: true,
      });
    } else {
      drawPixelButton(bg, -hw, -hh, width, height, {
        fill: pressed ? PIXEL_PALETTE.panelBg : hovered ? 0x182744 : PIXEL_PALETTE.panelBgAlt,
        bevelTop: hovered ? PIXEL_PALETTE.cyan : PIXEL_PALETTE.bevelLightStrong,
        bevelBottom: PIXEL_PALETTE.bevelDark,
        accentColor: PIXEL_PALETTE.cyan,
        enabled: true,
        hovered,
        clear: true,
      });
    }
  }

  private layoutElements(width: number, height: number): void {
    const compact = height < 640 || width < 520;
    const cx = Math.round(width / 2);
    const contentW = Math.min(560, Math.max(280, width - 32));
    const btnW = Math.min(280, Math.max(220, width - 48));
    this.resizeButton(this.primaryBtn, btnW);
    if (this.secondaryBtn) this.resizeButton(this.secondaryBtn, btnW);

    const emblemSize = compact ? 76 : 96;
    this.titleText.setFontSize(compact ? 24 : 36);
    this.descText.setFontSize(compact ? 12 : 13);
    this.descText.setWordWrapWidth(contentW - 12);
    this.legendText.setWordWrapWidth(contentW);

    const badgeRows = compact ? 2 : 1;
    const badgeH = 22;
    const badgeGap = 6;
    const badgesBlockH = badgeRows * badgeH + (badgeRows - 1) * badgeGap;

    const cardPaddingX = 16;
    const cardPaddingY = compact ? 9 : 12;
    let cardH = 0;
    if (this.hasExistingSave && this.summaryTitleText && this.summaryLinesText) {
      this.summaryLinesText.setWordWrapWidth(contentW - cardPaddingX * 2);
      cardH =
        cardPaddingY * 2 + this.summaryTitleText.height + 6 + this.summaryLinesText.height;
    }

    const gapSm = compact ? 8 : 11;
    const gapMd = compact ? 11 : 16;
    const buttonsH =
      this.primaryBtn.height + (this.secondaryBtn ? gapSm + this.secondaryBtn.height : 0);

    const totalH =
      emblemSize +
      gapSm +
      this.subtitleText.height +
      4 +
      this.titleText.height +
      gapSm +
      badgesBlockH +
      gapSm +
      this.descText.height +
      (cardH > 0 ? gapMd + cardH : 0) +
      gapMd +
      buttonsH +
      gapSm +
      this.promptHintText.height +
      gapMd +
      this.legendText.height;

    let y = Math.max(14, (height - totalH) / 2);

    const emblemY = Math.round(y + emblemSize / 2);
    this.emblemCenter = { x: cx, y: emblemY, radius: emblemSize / 2 };
    this.drawEmblemBackdrop(cx, emblemY, emblemSize / 2);
    this.animatePixelShowcase();
    y += emblemSize + gapSm;

    this.subtitleText.setPosition(cx, y);
    y += this.subtitleText.height + 4;

    this.titleText.setPosition(cx, y);
    y += this.titleText.height + gapSm;

    this.layoutFeatureBadges(cx, y, contentW, compact, badgeH, badgeGap);
    y += badgesBlockH + gapSm;

    this.descText.setPosition(cx, y);
    y += this.descText.height;

    this.cardGraphics.clear();
    this.drawBadgeBoxes();
    if (cardH > 0 && this.summaryTitleText && this.summaryLinesText) {
      y += gapMd;
      const cardX = Math.round(cx - contentW / 2);
      drawPixelPanel(this.cardGraphics, cardX, Math.round(y), contentW, Math.round(cardH), {
        fill: PIXEL_PALETTE.panelBg,
        fillAlpha: 0.94,
        bevelTop: PIXEL_PALETTE.bevelLightStrong,
        bevelBottom: PIXEL_PALETTE.bevelDark,
        accentColor: hexToInt(PALETTE.positive),
        rivets: true,
      });

      this.summaryTitleText.setPosition(cx, Math.round(y + cardPaddingY));
      this.summaryLinesText.setPosition(
        cx,
        Math.round(y + cardPaddingY + this.summaryTitleText.height + 6)
      );
      y += cardH;
    }

    y += gapMd;
    this.primaryBtn.container.setPosition(cx, y + this.primaryBtn.height / 2);
    y += this.primaryBtn.height;

    if (this.secondaryBtn) {
      y += gapSm;
      this.secondaryBtn.container.setPosition(cx, y + this.secondaryBtn.height / 2);
      y += this.secondaryBtn.height;
    }

    y += gapSm;
    this.promptHintText.setPosition(cx, y);
    y += this.promptHintText.height + gapMd;

    this.legendText.setPosition(cx, y);

    this.drawOrbitalBackground(width, height);
  }

  private layoutFeatureBadges(
    cx: number,
    startY: number,
    contentW: number,
    compact: boolean,
    badgeH: number,
    gap: number
  ): void {
    const cols = compact ? 2 : 4;
    const colW = Math.floor((contentW - gap * (cols - 1)) / cols);
    const totalRowW = colW * cols + gap * (cols - 1);
    const startX = cx - totalRowW / 2;

    this.badgeRefs.forEach((badge, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      badge.x = Math.round(startX + col * (colW + gap));
      badge.y = Math.round(startY + row * (badgeH + gap));
      badge.w = colW;
      badge.h = badgeH;
      badge.text.setFontSize('11px');
      badge.text.setPosition(Math.round(badge.x + badge.w / 2), Math.round(badge.y + badge.h / 2));
    });
  }

  private drawBadgeBoxes(): void {
    for (const badge of this.badgeRefs) {
      const accent = hexToInt(badge.spec.color);
      drawPixelPanel(this.cardGraphics, badge.x, badge.y, badge.w, badge.h, {
        fill: PIXEL_PALETTE.panelBgDeep,
        fillAlpha: 0.94,
        bevelTop: accent,
        bevelBottom: PIXEL_PALETTE.bevelDark,
        accentColor: accent,
      });
    }
  }

  private drawEmblemBackdrop(cx: number, cy: number, radius: number): void {
    const g = this.emblemGraphics;
    g.clear();

    g.fillStyle(0x060c18, 0.86);
    g.fillCircle(cx, cy, radius * 0.94);

    g.lineStyle(1.4, hexToInt(PALETTE.shipAndDrone), 0.45);
    g.strokeCircle(cx, cy, radius);
    g.lineStyle(1.2, hexToInt(PALETTE.stellarCore), 0.36);
    g.strokeEllipse(cx, cy, radius * 2.4, radius * 0.85);

    const bx = Math.round(cx - radius * 1.15);
    const by = Math.round(cy - radius * 0.95);
    const bw = Math.round(radius * 2.3);
    const bh = Math.round(radius * 1.9);
    drawPixelCornerBrackets(g, bx, by, bw, bh, hexToInt(PALETTE.shipAndDrone), 9);

    if (!this.stationSprite) {
      const s = radius * 0.34;
      g.fillStyle(0xf8fafc, 1);
      g.beginPath();
      g.moveTo(cx, cy - s * 1.3);
      g.lineTo(cx + s * 0.85, cy + s * 0.95);
      g.lineTo(cx, cy + s * 0.45);
      g.lineTo(cx - s * 0.85, cy + s * 0.95);
      g.closePath();
      g.fillPath();
    }
  }

  private drawOrbitalBackground(width: number, height: number): void {
    const g = this.bgGraphics;
    g.clear();

    const cx = width / 2;
    const cy = height / 2;

    if (this.backdropSprite) {
      const coverScale = Math.max(
        ART_SCALE,
        (width + 16) / ART_WIDTH,
        (height + 16) / ART_HEIGHT
      );
      const driftX = snapToArtGrid(Math.sin(this.animTime * 0.16) * 6);
      const driftY = snapToArtGrid(Math.cos(this.animTime * 0.12) * 4);
      this.backdropSprite
        .setPosition(Math.round(cx) + driftX, Math.round(cy) + driftY)
        .setScale(coverScale);

      g.fillStyle(0x030508, 0.34);
      g.fillRect(0, 0, width, height);
    } else {
      g.fillStyle(0x030508, 1);
      g.fillRect(0, 0, width, height);

      const maxR = Math.hypot(width, height) * 0.48;
      g.fillStyle(0x0d1526, 0.55);
      g.fillCircle(cx, cy, maxR * 0.6);
      g.fillStyle(0x1e113a, 0.28);
      g.fillCircle(width * 0.24, height * 0.25, maxR * 0.32);
      g.fillStyle(0x0e345a, 0.25);
      g.fillCircle(width * 0.78, height * 0.75, maxR * 0.34);
    }

    g.lineStyle(1, 0x1a2942, 0.14);
    const gridStep = 56;
    g.beginPath();
    for (let gx = 0; gx <= width; gx += gridStep) {
      g.moveTo(gx, 0);
      g.lineTo(gx, height);
    }
    for (let gy = 0; gy <= height; gy += gridStep) {
      g.moveTo(0, gy);
      g.lineTo(width, gy);
    }
    g.strokePath();

    const starPalette = [0x546e8f, 0x22d3ee, 0xfde047];
    for (const star of this.stars) {
      const sx = snapToArtGrid((star.x / LOGICAL_WIDTH) * width);
      const sy = snapToArtGrid((star.y / LOGICAL_HEIGHT) * height);
      const twinkle = 0.45 + 0.55 * Math.sin(this.animTime * star.twinkleSpeed + star.twinklePhase);
      const pxSize = star.layer === 2 ? ART_SCALE * 2 : ART_SCALE;
      g.fillStyle(starPalette[star.layer], star.alpha * twinkle * 0.85);
      g.fillRect(sx, sy, pxSize, pxSize);
    }

    const baseR = Math.min(width, height) * 0.34;
    const rings = [baseR * 0.65, baseR, baseR * 1.38];
    rings.forEach((r, idx) => {
      const dir = idx % 2 === 0 ? 1 : -1;
      const speed = 0.22 + idx * 0.1;
      const rot = this.animTime * speed * dir;

      g.lineStyle(ART_SCALE, idx === 1 ? 0x00f0ff : 0x1a2742, idx === 1 ? 0.22 : 0.45);
      g.strokeCircle(cx, cy, r);

      const orbX = snapToArtGrid(cx + Math.cos(rot) * r);
      const orbY = snapToArtGrid(cy + Math.sin(rot) * r);
      const dotColor = idx === 0 ? 0xffd600 : idx === 1 ? 0x00f0ff : 0xe040fb;
      const dotSize = idx === 1 ? ART_SCALE * 3 : ART_SCALE * 2;
      g.fillStyle(dotColor, 0.9);
      g.fillRect(orbX - dotSize / 2, orbY - dotSize / 2, dotSize, dotSize);
    });
  }
}
