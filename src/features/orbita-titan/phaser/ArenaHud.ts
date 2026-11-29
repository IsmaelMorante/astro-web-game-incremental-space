import Phaser from 'phaser';
import { formatInt } from '../game/formulas';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  PLANETS,
  RANDOM_EVENT_DEFINITIONS,
  STANCE_DEFINITIONS,
  type RenderFrameState,
} from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import { computeGameLayout, type GameLayout } from './layout';

export type LayoutMetrics = GameLayout;

export class ArenaHud {
  private readonly scene: Phaser.Scene;
  private readonly rootContainer: Phaser.GameObjects.Container;
  private readonly hudGraphics: Phaser.GameObjects.Graphics;
  private readonly maskGraphics: Phaser.GameObjects.Graphics;
  private readonly hudMask: Phaser.Display.Masks.GeometryMask;

  private readonly texts: {
    shield: Phaser.GameObjects.Text;
    hull: Phaser.GameObjects.Text;
    stance: Phaser.GameObjects.Text;
    deflector: Phaser.GameObjects.Text;
    centerTitle: Phaser.GameObjects.Text;
    centerSub: Phaser.GameObjects.Text;
    eventTitle: Phaser.GameObjects.Text;
    eventTimer: Phaser.GameObjects.Text;
    aimStatus: Phaser.GameObjects.Text;
    combo: Phaser.GameObjects.Text;
    overdrive: Phaser.GameObjects.Text;
    holdFull: Phaser.GameObjects.Text;
    alert: Phaser.GameObjects.Text;
  };

  private visLeft = 0;
  private visTop = 0;
  private visWidth = LOGICAL_WIDTH;
  private visHeight = LOGICAL_HEIGHT;
  private destroyed = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.rootContainer = scene.add.container(0, 0);
    this.hudGraphics = scene.add.graphics();
    this.rootContainer.add(this.hudGraphics);

    this.maskGraphics = scene.make.graphics(undefined, false);
    this.hudMask = this.maskGraphics.createGeometryMask();
    this.rootContainer.setMask(this.hudMask);

    this.texts = this.createTexts();
    for (const t of Object.values(this.texts)) {
      this.rootContainer.add(t);
    }

    this.setLayout(computeGameLayout(LOGICAL_WIDTH, LOGICAL_HEIGHT, false));
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.rootContainer;
  }

  setLayout(layout: LayoutMetrics): void {
    if (this.destroyed) return;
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

  render(state: RenderFrameState): void {
    if (this.destroyed) return;
    this.hudGraphics.clear();

    const pad = this.visWidth < 560 ? 10 : 14;
    const leftX = this.visLeft + pad;
    const topY = this.visTop + pad;
    const centerX = this.visLeft + this.visWidth / 2;
    const bottomY = this.visTop + this.visHeight;
    const stackedTopHud = this.visWidth < 820;

    const leftBoxW = stackedTopHud
      ? Math.max(170, Math.min(220, Math.floor((this.visWidth - pad * 3) * 0.54)))
      : 224;
    const rightBoxW = stackedTopHud
      ? Math.max(132, Math.min(204, this.visWidth - pad * 3 - leftBoxW))
      : 212;
    const rightBoxX = this.visLeft + this.visWidth - pad - rightBoxW;

    this.renderLeftHudBox(state, leftX, topY, leftBoxW);

    const centerTopY = stackedTopHud ? topY + 78 : topY;
    const maxCenterW = stackedTopHud
      ? Math.max(220, Math.min(360, this.visWidth - pad * 2))
      : Math.max(220, Math.min(350, this.visWidth - leftBoxW - rightBoxW - pad * 4));

    const centerBottomY = this.renderCenterHudBox(state, centerX, centerTopY, maxCenterW);
    this.renderEventBanner(state, centerX, centerBottomY, maxCenterW);
    this.renderRightHudBoxes(state, rightBoxX, topY, rightBoxW);
    this.renderAlertBanner(state.alertaTexto, centerX, bottomY, pad);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.rootContainer.clearMask(false);
    this.hudMask.destroy();
    this.maskGraphics.destroy();
    this.rootContainer.destroy(true);
  }

  private createTexts(): ArenaHud['texts'] {
    const monoSm: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '10.5px',
      fontStyle: 'bold',
      color: PALETTE.textPrimary,
    };
    const monoXs: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '9.5px',
      fontStyle: 'bold',
      color: PALETTE.textPrimary,
    };
    const titleOx: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Oxanium", sans-serif',
      fontSize: '12.5px',
      fontStyle: 'bold',
      color: PALETTE.textPrimary,
    };

    const make = (style: Phaser.Types.GameObjects.Text.TextStyle, ox = 0, oy = 0) =>
      this.scene.add.text(0, 0, '', style).setOrigin(ox, oy).setVisible(false);

    return {
      shield: make(monoSm, 0, 0),
      hull: make(monoSm, 0, 0),
      stance: make(monoXs, 0, 0),
      deflector: make(monoXs, 1, 0),
      centerTitle: make(titleOx, 0.5, 0),
      centerSub: make(monoSm, 0.5, 0),
      eventTitle: make({ ...titleOx, fontSize: '11px' }, 0, 0),
      eventTimer: make(monoSm, 1, 0),
      aimStatus: make(monoSm, 0.5, 0.5),
      combo: make(monoSm, 0.5, 0.5),
      overdrive: make(monoSm, 0.5, 0.5),
      holdFull: make({ ...titleOx, fontSize: '10.5px' }, 0.5, 0.5),
      alert: make({ ...titleOx, fontSize: '11.5px', color: PALETTE.warning }, 0.5, 0.5),
    };
  }

  private renderLeftHudBox(
    state: RenderFrameState,
    leftX: number,
    topY: number,
    leftBoxW: number
  ): void {
    const g = this.hudGraphics;
    const { stats } = state;
    const stanceDef =
      STANCE_DEFINITIONS.find((s) => s.key === state.postura) ?? STANCE_DEFINITIONS[1];

    g.fillStyle(0x030508, 0.74);
    g.fillRect(leftX, topY, leftBoxW, 72);
    this.drawCornerBrackets(g, leftX, topY, leftBoxW, 72, hexToInt(PALETTE.shipAndDrone), 7);

    const barW = leftBoxW - 20;
    const shieldPct = Math.max(0, Math.min(1, state.escudoActual / Math.max(1, stats.escudoMax)));
    setTextCached(
      this.texts.shield,
      `ESC ${formatInt(state.escudoActual)}/${formatInt(stats.escudoMax)}`,
      PALETTE.shield
    );
    this.texts.shield.setPosition(leftX + 10, topY + 6);
    this.drawSegmentedBar(g, leftX + 10, topY + 20, barW, 5, shieldPct, hexToInt(PALETTE.shield), 12);

    const hullPct = Math.max(0, Math.min(1, state.cascoActual / Math.max(1, stats.cascoMax)));
    const hullColor = hullPct < 0.35 ? PALETTE.boss : PALETTE.textPrimary;
    setTextCached(
      this.texts.hull,
      `CAS ${formatInt(state.cascoActual)}/${formatInt(stats.cascoMax)}`,
      hullColor
    );
    this.texts.hull.setPosition(leftX + 10, topY + 29);
    this.drawSegmentedBar(
      g,
      leftX + 10,
      topY + 43,
      barW,
      5,
      hullPct,
      hexToInt(hullPct < 0.35 ? PALETTE.boss : '#F8FAFC'),
      12
    );

    setTextCached(
      this.texts.stance,
      `[${stanceDef.atajo}] ${stanceDef.nombre.slice(0, 6).toUpperCase()}`,
      stanceDef.color
    );
    this.texts.stance.setPosition(leftX + 10, topY + 53);

    const deflReady = state.deflectorCooldown <= 0;
    const deflLabel = deflReady
      ? leftBoxW < 195
        ? 'DEFL LISTO'
        : 'DEFLECTOR [ESP]'
      : `DEFL ${state.deflectorCooldown.toFixed(1)}s`;
    setTextCached(
      this.texts.deflector,
      deflLabel,
      deflReady ? PALETTE.positive : PALETTE.textSecondary
    );
    this.texts.deflector.setPosition(leftX + leftBoxW - 10, topY + 53);

    const deflPct = deflReady
      ? 1
      : Math.max(0, 1 - state.deflectorCooldown / Math.max(0.001, state.deflectorMaxCooldown));
    g.fillStyle(0x1a2742, 0.55);
    g.fillRect(leftX + 10, topY + 67, barW, 2);
    g.fillStyle(hexToInt(deflReady ? PALETTE.positive : PALETTE.shield), deflReady ? 0.9 : 0.65);
    g.fillRect(leftX + 10, topY + 67, barW * deflPct, 2);
  }

  private renderCenterHudBox(
    state: RenderFrameState,
    centerX: number,
    centerTopY: number,
    maxCenterW: number
  ): number {
    const g = this.hudGraphics;
    const boss = state.targets.find((t) => t.kind === 'jefe');

    if (boss) {
      const bossW = maxCenterW;
      const bossX = centerX - bossW / 2;
      const isPhase2 = boss.hp < boss.maxHp * 0.5;
      const accentHex = isPhase2 ? PALETTE.warning : PALETTE.boss;

      g.fillStyle(0x030508, 0.82);
      g.fillRect(bossX, centerTopY, bossW, 44);
      this.drawCornerBrackets(g, bossX, centerTopY, bossW, 44, hexToInt(accentHex), 9);

      setTextCached(
        this.texts.centerTitle,
        isPhase2 ? `JEFE: ${boss.name} · FASE 2` : `JEFE: ${boss.name}`,
        PALETTE.textPrimary
      );
      this.texts.centerTitle.setOrigin(0, 0).setPosition(bossX + 12, centerTopY + 5);

      setTextCached(
        this.texts.centerSub,
        `${formatInt(Math.max(0, boss.hp))} / ${formatInt(boss.maxHp)}`,
        accentHex
      );
      this.texts.centerSub.setOrigin(1, 0).setPosition(bossX + bossW - 12, centerTopY + 6);

      const bossRatio = Math.max(0, boss.hp / boss.maxHp);
      g.fillStyle(0x0d1322, 1);
      g.fillRect(bossX + 12, centerTopY + 26, bossW - 24, 7);
      g.fillStyle(hexToInt(accentHex), 1);
      g.fillRect(bossX + 12, centerTopY + 26, (bossW - 24) * bossRatio, 7);
      g.fillStyle(0xf8fafc, 1);
      g.fillRect(bossX + bossW / 2 - 0.5, centerTopY + 25, 1.5, 9);
      return centerTopY + 44;
    }

    const boxW = Math.min(290, maxCenterW);
    const boxX = centerX - boxW / 2;
    g.fillStyle(0x030508, state.anomaliaActiva ? 0.78 : 0.72);
    g.fillRect(boxX, centerTopY, boxW, 36);
    this.drawCornerBrackets(
      g,
      boxX,
      centerTopY,
      boxW,
      36,
      state.anomaliaActiva ? hexToInt(PALETTE.stellarCore) : 0x1a2742,
      7
    );

    if (state.anomaliaActiva) {
      setTextCached(
        this.texts.centerTitle,
        `Anomalía Infinita · Oleada ${state.oleadaAnomalia}`,
        PALETTE.stellarCore
      );
      setTextCached(
        this.texts.centerSub,
        `Bajas de oleada: ${state.anomalyWaveKills} / 15`,
        PALETTE.textPrimary
      );
    } else {
      const planet = PLANETS[state.planetaActual];
      const progress = state.objetivosPorPlaneta[state.planetaActual];
      setTextCached(this.texts.centerTitle, `${planet.id}. ${planet.nombre}`, PALETTE.textPrimary);
      setTextCached(
        this.texts.centerSub,
        `Objetivos: ${formatInt(progress)} / ${formatInt(planet.umbralJefe)}`,
        progress >= planet.umbralJefe ? PALETTE.positive : PALETTE.textSecondary
      );
    }

    this.texts.centerTitle.setOrigin(0.5, 0).setPosition(centerX, centerTopY + 4);
    this.texts.centerSub.setOrigin(0.5, 0).setPosition(centerX, centerTopY + 20);
    return centerTopY + 36;
  }

  private renderEventBanner(
    state: RenderFrameState,
    centerX: number,
    centerBottomY: number,
    maxCenterW: number
  ): void {
    const evDef = state.activeEvent
      ? RANDOM_EVENT_DEFINITIONS.find((d) => d.key === state.activeEvent!.key)
      : undefined;

    if (!state.activeEvent || !evDef) {
      this.texts.eventTitle.setVisible(false);
      this.texts.eventTimer.setVisible(false);
      return;
    }

    const bannerW = Math.min(320, maxCenterW);
    const bannerX = centerX - bannerW / 2;
    const bannerY = centerBottomY + 6;
    const pct = Math.max(0, Math.min(1, state.activeEvent.remainingSec / state.activeEvent.durationSec));
    const colorInt = hexToInt(evDef.color);

    const g = this.hudGraphics;
    g.fillStyle(0x030508, 0.85);
    g.fillRect(bannerX, bannerY, bannerW, 32);
    this.drawCornerBrackets(g, bannerX, bannerY, bannerW, 32, colorInt, 6);

    setTextCached(this.texts.eventTitle, evDef.nombre, evDef.color);
    this.texts.eventTitle.setPosition(bannerX + 10, bannerY + 4);

    setTextCached(
      this.texts.eventTimer,
      `${Math.ceil(state.activeEvent.remainingSec)}s`,
      PALETTE.textPrimary
    );
    this.texts.eventTimer.setPosition(bannerX + bannerW - 10, bannerY + 4);

    g.fillStyle(0x0d1322, 1);
    g.fillRect(bannerX + 10, bannerY + 21, bannerW - 20, 3);
    g.fillStyle(colorInt, 1);
    g.fillRect(bannerX + 10, bannerY + 21, (bannerW - 20) * pct, 3);
  }

  private renderRightHudBoxes(
    state: RenderFrameState,
    rightBoxX: number,
    topY: number,
    rightBoxW: number
  ): void {
    const g = this.hudGraphics;
    const rightCenterX = rightBoxX + rightBoxW / 2;
    const isManual = state.lockedTargetId !== null;

    g.fillStyle(0x030508, 0.72);
    g.fillRect(rightBoxX, topY, rightBoxW, 32);
    this.drawCornerBrackets(
      g,
      rightBoxX,
      topY,
      rightBoxW,
      32,
      isManual ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
      6
    );

    const aimText = isManual
      ? rightBoxW < 170
        ? 'OBJ. FIJADO'
        : 'FIJACIÓN MANUAL · PULSO'
      : 'AUTOAPUNTADO';
    setTextCached(
      this.texts.aimStatus,
      aimText,
      isManual ? PALETTE.shipAndDrone : PALETTE.textSecondary
    );
    this.texts.aimStatus.setPosition(rightCenterX, topY + 16);

    let rightY = topY + 38;
    if (state.orbCombo >= 2 && state.orbComboTimer > 0) {
      g.fillStyle(0x030508, 0.8);
      g.fillRect(rightBoxX, rightY, rightBoxW, 24);
      this.drawCornerBrackets(g, rightBoxX, rightY, rightBoxW, 24, hexToInt(PALETTE.stellarCore), 5);
      setTextCached(this.texts.combo, `RACHA ×${state.orbCombo}`, PALETTE.stellarCore);
      this.texts.combo.setPosition(rightCenterX, rightY + 12);
      rightY += 29;
    } else {
      this.texts.combo.setVisible(false);
    }

    if (state.sobrecargaTimer > 0) {
      g.fillStyle(0x030508, 0.8);
      g.fillRect(rightBoxX, rightY, rightBoxW, 24);
      this.drawCornerBrackets(g, rightBoxX, rightY, rightBoxW, 24, hexToInt(PALETTE.warning), 5);
      const label =
        rightBoxW < 175
          ? `SOBREC. ${Math.ceil(state.sobrecargaTimer)}s`
          : `SOBRECARGA +50% · ${Math.ceil(state.sobrecargaTimer)}s`;
      setTextCached(this.texts.overdrive, label, PALETTE.warning);
      this.texts.overdrive.setPosition(rightCenterX, rightY + 12);
      rightY += 29;
    } else {
      this.texts.overdrive.setVisible(false);
    }

    if (state.bodegaLlenaAviso && !state.mejoras.autoventa) {
      g.fillStyle(0x030508, 0.85);
      g.fillRect(rightBoxX, rightY, rightBoxW, 24);
      this.drawCornerBrackets(g, rightBoxX, rightY, rightBoxW, 24, hexToInt(PALETTE.warning), 5);
      const label = rightBoxW < 175 ? 'Bodega llena' : 'Bodega llena · Vende carga';
      setTextCached(this.texts.holdFull, label, PALETTE.warning);
      this.texts.holdFull.setPosition(rightCenterX, rightY + 12);
    } else {
      this.texts.holdFull.setVisible(false);
    }
  }

  private renderAlertBanner(
    alertaTexto: string | null,
    centerX: number,
    bottomY: number,
    pad: number
  ): void {
    if (!alertaTexto) {
      this.texts.alert.setVisible(false);
      return;
    }

    const alertW = Math.max(220, Math.min(460, this.visWidth - pad * 2));
    const alertX = centerX - alertW / 2;
    const g = this.hudGraphics;

    g.fillStyle(0x030508, 0.88);
    g.fillRect(alertX, bottomY - 44, alertW, 30);
    g.lineStyle(1.2, hexToInt(PALETTE.warning), 1);
    g.beginPath();
    g.moveTo(alertX, bottomY - 44);
    g.lineTo(alertX + alertW, bottomY - 44);
    g.moveTo(alertX, bottomY - 14);
    g.lineTo(alertX + alertW, bottomY - 14);
    g.strokePath();

    setTextCached(this.texts.alert, alertaTexto, PALETTE.warning);
    this.texts.alert.setPosition(centerX, bottomY - 29);
  }

  private drawCornerBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    len = 8
  ): void {
    g.lineStyle(1.5, color, 1);
    g.beginPath();
    g.moveTo(x, y + len);
    g.lineTo(x, y);
    g.lineTo(x + len, y);

    g.moveTo(x + w - len, y);
    g.lineTo(x + w, y);
    g.lineTo(x + w, y + len);

    g.moveTo(x, y + h - len);
    g.lineTo(x, y + h);
    g.lineTo(x + len, y + h);

    g.moveTo(x + w - len, y + h);
    g.lineTo(x + w, y + h);
    g.lineTo(x + w, y + h - len);
    g.strokePath();
  }

  private drawSegmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    fillColor: number,
    segments = 10
  ): void {
    const gap = 2;
    const segW = (w - gap * (segments - 1)) / segments;
    const filledFloat = pct * segments;
    for (let i = 0; i < segments; i++) {
      const sx = x + i * (segW + gap);
      g.fillStyle(0x1a2742, 0.55);
      g.fillRect(sx, y, segW, h);
      if (filledFloat > i) {
        const frac = Math.min(1, filledFloat - i);
        g.fillStyle(fillColor, 1);
        g.fillRect(sx, y, segW * frac, h);
      }
    }
  }
}
