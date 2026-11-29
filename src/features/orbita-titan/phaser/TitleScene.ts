import Phaser from 'phaser';
import { spaceAudio } from '../game/audio';
import { createInitialStars } from '../game/entities';
import { formatCredits, formatInt, formatTimeMMSS } from '../game/formulas';
import { clearSaveData, loadSaveData } from '../game/storage';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  PLANETS,
  createInitialSaveData,
  type SaveDataV1,
  type Star,
} from '../game/types';
import { routeKeyInput } from './InputRouter';
import { sceneBridge } from './sceneBridge';

interface ArcadeButton {
  readonly container: Phaser.GameObjects.Container;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  readonly width: number;
  readonly height: number;
  readonly primary: boolean;
  hovered: boolean;
}

export class TitleScene extends Phaser.Scene {
  private bgGraphics!: Phaser.GameObjects.Graphics;
  private emblemGraphics!: Phaser.GameObjects.Graphics;
  private cardGraphics!: Phaser.GameObjects.Graphics;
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
  private savedData: SaveDataV1 = createInitialSaveData();
  private hasExistingSave = false;
  private transitioning = false;
  private unsubLayout: (() => void) | null = null;

  constructor() {
    super('title');
  }

  init(): void {
    this.transitioning = false;
    this.animTime = 0;
    const loaded = loadSaveData();
    this.savedData = loaded.data;
    this.hasExistingSave = loaded.hasExistingSave;
    sceneBridge.setActiveModal(null);
    sceneBridge.setScreen('TITLE');
  }

  create(): void {
    this.stars = createInitialStars();

    this.bgGraphics = this.add.graphics();
    this.emblemGraphics = this.add.graphics();
    this.cardGraphics = this.add.graphics();

    this.subtitleText = this.add
      .text(0, 0, 'OPERACIÓN SECTOR ORBITAL', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.shipAndDrone,
        letterSpacing: 3,
      })
      .setOrigin(0.5, 0);

    this.titleText = this.add
      .text(0, 0, 'ÓRBITA TITÁN', {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: '44px',
        fontStyle: 'bold',
        color: PALETTE.textPrimary,
      })
      .setOrigin(0.5, 0);

    this.descText = this.add
      .text(
        0,
        0,
        'Combate orbital automático, fijación táctica por puntero, 4 sectores planetarios, jefes con fase 2 y salto hiperespacial.',
        {
          fontFamily: '"DM Sans", sans-serif',
          fontSize: '14px',
          color: PALETTE.textSecondary,
          align: 'center',
          lineSpacing: 5,
          wordWrap: { width: 420 },
        }
      )
      .setOrigin(0.5, 0);

    this.summaryTitleText = null;
    this.summaryLinesText = null;
    if (this.hasExistingSave) {
      this.summaryTitleText = this.add
        .text(0, 0, 'BITÁCORA DETECTADA', {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: PALETTE.positive,
        })
        .setOrigin(0.5, 0);

      this.summaryLinesText = this.add
        .text(0, 0, this.buildSummaryText(), {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '12px',
          color: PALETTE.textPrimary,
          align: 'center',
          lineSpacing: 5,
        })
        .setOrigin(0.5, 0);
    }

    const btnW = Math.min(260, Math.max(210, this.scale.width - 48));
    this.primaryBtn = this.createArcadeButton(
      this.hasExistingSave ? 'Continuar partida' : 'Iniciar misión',
      btnW,
      46,
      true,
      () => this.startMission(this.hasExistingSave ? this.savedData : createInitialSaveData())
    );

    this.secondaryBtn = null;
    if (this.hasExistingSave) {
      this.secondaryBtn = this.createArcadeButton('Nueva partida', btnW, 42, false, () => {
        clearSaveData();
        this.startMission(createInitialSaveData());
      });
    }

    this.promptHintText = this.add
      .text(
        0,
        0,
        this.hasExistingSave
          ? '[Enter / Espacio] Continuar partida'
          : '[Enter / Espacio] Iniciar misión',
        {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '11px',
          color: PALETTE.shipAndDrone,
        }
      )
      .setOrigin(0.5, 0);

    this.legendText = this.add
      .text(
        0,
        0,
        '1/2/3 Postura · Espacio Deflector · Tab Objetivo · Q/W/E Módulos · Esc Pausa · M Silencio',
        {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '11px',
          color: PALETTE.textSecondary,
          align: 'center',
          lineSpacing: 4,
          wordWrap: { width: 460 },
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
      `Planeta ${planet.id}: ${planet.nombre}`,
      `Créditos: ${formatCredits(this.savedData.creditos)}`,
    ];
    if (this.savedData.nucleos > 0) {
      parts.push(`Núcleos: ${formatInt(this.savedData.nucleos)}`);
    }
    if (this.savedData.prestigioNivel > 0) {
      parts.push(`Prestigio: Nv. ${this.savedData.prestigioNivel}`);
    }
    parts.push(`Tiempo: ${formatTimeMMSS(this.savedData.tiempoJugadoSegundos)}`);
    return parts.join('  ·  ');
  }

  private startMission(saveData: SaveDataV1): void {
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
    const container = this.add.container(0, 0);
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, text, {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: primary ? '16px' : '14px',
        fontStyle: 'bold',
        color: primary ? '#030508' : PALETTE.textPrimary,
      })
      .setOrigin(0.5);

    container.add([bg, label]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const btn: ArcadeButton = { container, bg, label, width, height, primary, hovered: false };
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

  private redrawButton(btn: ArcadeButton, pressed: boolean): void {
    const { bg, width, height, primary, hovered } = btn;
    const hw = width / 2;
    const hh = height / 2;
    bg.clear();

    if (primary) {
      const fill = pressed ? 0x00c8d6 : hovered ? 0x4df5ff : 0x00f0ff;
      bg.fillStyle(fill, 1);
      bg.fillRoundedRect(-hw, -hh, width, height, 6);
      bg.lineStyle(1.5, 0xf8fafc, hovered ? 0.9 : 0.45);
      bg.strokeRoundedRect(-hw, -hh, width, height, 6);
    } else {
      bg.fillStyle(hovered ? 0x111c33 : 0x060a12, 0.92);
      bg.fillRoundedRect(-hw, -hh, width, height, 6);
      bg.lineStyle(1.5, hovered ? 0x00f0ff : 0x263a61, 1);
      bg.strokeRoundedRect(-hw, -hh, width, height, 6);
    }
  }

  private layoutElements(width: number, height: number): void {
    const compact = height < 620 || width < 480;
    const cx = width / 2;
    const contentW = Math.min(480, Math.max(268, width - 32));
    const emblemSize = compact ? 52 : 70;

    this.titleText.setFontSize(compact ? 32 : 44);
    this.descText.setFontSize(compact ? 12.5 : 14);
    this.descText.setWordWrapWidth(contentW - 12);
    this.legendText.setWordWrapWidth(contentW);

    const cardPaddingX = 16;
    const cardPaddingY = compact ? 10 : 12;
    let cardH = 0;
    if (this.hasExistingSave && this.summaryTitleText && this.summaryLinesText) {
      this.summaryLinesText.setWordWrapWidth(contentW - cardPaddingX * 2);
      cardH =
        cardPaddingY * 2 + this.summaryTitleText.height + 6 + this.summaryLinesText.height;
    }

    const gapSm = compact ? 8 : 12;
    const gapMd = compact ? 12 : 18;
    const buttonsH =
      this.primaryBtn.height + (this.secondaryBtn ? gapSm + this.secondaryBtn.height : 0);

    const totalH =
      emblemSize +
      gapSm +
      this.subtitleText.height +
      4 +
      this.titleText.height +
      gapSm +
      this.descText.height +
      (cardH > 0 ? gapMd + cardH : 0) +
      gapMd +
      buttonsH +
      gapSm +
      this.promptHintText.height +
      gapMd +
      this.legendText.height;

    let y = Math.max(16, (height - totalH) / 2);

    const emblemY = y + emblemSize / 2;
    this.drawEmblem(cx, emblemY, emblemSize / 2);
    y += emblemSize + gapSm;

    this.subtitleText.setPosition(cx, y);
    y += this.subtitleText.height + 4;

    this.titleText.setPosition(cx, y);
    y += this.titleText.height + gapSm;

    this.descText.setPosition(cx, y);
    y += this.descText.height;

    this.cardGraphics.clear();
    if (cardH > 0 && this.summaryTitleText && this.summaryLinesText) {
      y += gapMd;
      const cardX = cx - contentW / 2;
      this.cardGraphics.fillStyle(0x060a12, 0.88);
      this.cardGraphics.fillRoundedRect(cardX, y, contentW, cardH, 8);
      this.cardGraphics.lineStyle(1.2, 0x1a2742, 1);
      this.cardGraphics.strokeRoundedRect(cardX, y, contentW, cardH, 8);

      this.summaryTitleText.setPosition(cx, y + cardPaddingY);
      this.summaryLinesText.setPosition(
        cx,
        y + cardPaddingY + this.summaryTitleText.height + 6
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

  private drawEmblem(cx: number, cy: number, radius: number): void {
    const g = this.emblemGraphics;
    g.clear();

    g.lineStyle(1.4, 0x00f0ff, 0.45);
    g.strokeCircle(cx, cy, radius);
    g.lineStyle(1, 0xffd600, 0.35);
    g.strokeEllipse(cx, cy, radius * 2.4, radius * 0.78);

    g.fillStyle(0x060a12, 1);
    g.fillCircle(cx, cy, radius * 0.46);
    g.lineStyle(1.6, 0x00f0ff, 0.95);
    g.strokeCircle(cx, cy, radius * 0.46);

    const s = radius * 0.3;
    g.fillStyle(0xf8fafc, 1);
    g.beginPath();
    g.moveTo(cx, cy - s * 1.3);
    g.lineTo(cx + s * 0.85, cy + s * 0.95);
    g.lineTo(cx, cy + s * 0.45);
    g.lineTo(cx - s * 0.85, cy + s * 0.95);
    g.closePath();
    g.fillPath();
  }

  private drawOrbitalBackground(width: number, height: number): void {
    const g = this.bgGraphics;
    g.clear();

    g.fillStyle(0x030508, 1);
    g.fillRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;
    const maxR = Math.hypot(width, height) * 0.48;

    g.fillStyle(0x071226, 0.45);
    g.fillCircle(cx, cy, maxR * 0.52);
    g.fillStyle(0x0c1b36, 0.25);
    g.fillCircle(cx, cy, maxR * 0.3);

    for (const star of this.stars) {
      const sx = (star.x / LOGICAL_WIDTH) * width;
      const sy = (star.y / LOGICAL_HEIGHT) * height;
      const twinkle = 0.45 + 0.55 * Math.sin(this.animTime * star.twinkleSpeed + star.twinklePhase);
      g.fillStyle(0xf8fafc, star.alpha * twinkle * 0.8);
      g.fillRect(sx, sy, star.size, star.size);
    }

    const baseR = Math.min(width, height) * 0.34;
    const rings = [baseR * 0.65, baseR, baseR * 1.38];
    rings.forEach((r, idx) => {
      const dir = idx % 2 === 0 ? 1 : -1;
      const speed = 0.22 + idx * 0.1;
      const rot = this.animTime * speed * dir;

      g.lineStyle(1, idx === 1 ? 0x00f0ff : 0x1a2742, idx === 1 ? 0.22 : 0.45);
      g.strokeCircle(cx, cy, r);

      const orbX = cx + Math.cos(rot) * r;
      const orbY = cy + Math.sin(rot) * r;
      const dotColor = idx === 0 ? 0xffd600 : idx === 1 ? 0x00f0ff : 0xe040fb;
      g.fillStyle(dotColor, 0.85);
      g.fillCircle(orbX, orbY, idx === 1 ? 3.5 : 2.5);
    });
  }
}
