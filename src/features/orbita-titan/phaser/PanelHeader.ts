import Phaser from 'phaser';
import {
  formatCredits,
  formatInt,
  formatTimeMMSS,
  getConsumableCost,
} from '../game/formulas';
import {
  CONSUMABLE_DEFINITIONS,
  PALETTE,
  STANCE_DEFINITIONS,
  UPGRADE_DEFINITIONS,
  type HudSnapshot,
} from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import { sceneBridge } from './sceneBridge';

export type UiSnapshot = HudSnapshot;

interface HeaderButton {
  readonly key: string;
  readonly zone: Phaser.GameObjects.Zone;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly label: Phaser.GameObjects.Text;
  readonly subLabel?: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  enabled: boolean;
  onClick: () => void;
}

const PAD_X = 12;
const PAD_TOP = 10;

export class PanelHeader {
  private readonly scene: Phaser.Scene;
  private readonly rootContainer: Phaser.GameObjects.Container;
  private readonly bgGraphics: Phaser.GameObjects.Graphics;
  private readonly blockerZone: Phaser.GameObjects.Zone;
  private readonly barsGraphics: Phaser.GameObjects.Graphics;
  private readonly onEngineMutated?: () => void;
  private onHeightChange?: (height: number) => void;

  private readonly creditsText: Phaser.GameObjects.Text;
  private readonly coresText: Phaser.GameObjects.Text;
  private readonly prestigeText: Phaser.GameObjects.Text;
  private readonly rankText: Phaser.GameObjects.Text;
  private readonly xpText: Phaser.GameObjects.Text;
  private readonly metricsText: Phaser.GameObjects.Text;
  private readonly eventTitleText: Phaser.GameObjects.Text;
  private readonly eventTimerText: Phaser.GameObjects.Text;
  private readonly cargoTitleText: Phaser.GameObjects.Text;
  private readonly cargoValueText: Phaser.GameObjects.Text;

  private readonly muteBtn: HeaderButton;
  private readonly pauseBtn: HeaderButton;
  private readonly resetBtn: HeaderButton;
  private readonly stanceBtns: HeaderButton[] = [];
  private readonly deflectorBtn: HeaderButton;
  private readonly aimBtn: HeaderButton;
  private readonly consumableBtns: HeaderButton[] = [];
  private readonly sellBtn: HeaderButton;
  private readonly autoSellBtn: HeaderButton;

  private width = 340;
  private height = 278;
  private lastSnapshot: UiSnapshot | null = null;
  private hasActiveEvent = false;
  private destroyed = false;

  constructor(scene: Phaser.Scene, onEngineMutated?: () => void) {
    this.scene = scene;
    this.onEngineMutated = onEngineMutated;
    this.rootContainer = scene.add.container(0, 0);
    this.bgGraphics = scene.add.graphics();
    this.blockerZone = scene.add.zone(0, 0, this.width, this.height).setOrigin(0).setInteractive();
    this.barsGraphics = scene.add.graphics();
    this.rootContainer.add([this.bgGraphics, this.blockerZone, this.barsGraphics]);

    const mono = (size: string, color: string = PALETTE.textPrimary, bold = true) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: size,
        fontStyle: bold ? 'bold' : 'normal',
        color,
      });

    const ox = (size: string, color: string = PALETTE.textPrimary) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: size,
        fontStyle: 'bold',
        color,
      });

    this.creditsText = mono('15px', PALETTE.mineralGold);
    this.coresText = mono('12px', PALETTE.stellarCore);
    this.prestigeText = mono('10px', PALETTE.stellarCore).setVisible(false);
    this.rankText = ox('11.5px', PALETTE.textPrimary);
    this.xpText = mono('10px', PALETTE.textSecondary).setOrigin(1, 0);
    this.metricsText = mono('10.5px', PALETTE.textSecondary, false);
    this.eventTitleText = ox('10.5px', PALETTE.warning).setVisible(false);
    this.eventTimerText = mono('10px', PALETTE.textPrimary).setOrigin(1, 0).setVisible(false);
    this.cargoTitleText = mono('10.5px', PALETTE.textPrimary);
    this.cargoValueText = mono('10.5px', PALETTE.positive).setOrigin(1, 0);

    this.rootContainer.add([
      this.creditsText,
      this.coresText,
      this.prestigeText,
      this.rankText,
      this.xpText,
      this.metricsText,
      this.eventTitleText,
      this.eventTimerText,
      this.cargoTitleText,
      this.cargoValueText,
    ]);

    this.muteBtn = this.createButton('mute', 'M', () => {
      const engine = sceneBridge.getEngine();
      if (!engine) return;
      engine.toggleMute();
      this.onEngineMutated?.();
    });
    this.pauseBtn = this.createButton('pause', 'P', () => {
      const screen = sceneBridge.getScreen();
      if (screen === 'PLAYING') {
        sceneBridge.setActiveModal('PAUSE');
        sceneBridge.setScreen('PAUSED');
      } else if (screen === 'PAUSED') {
        sceneBridge.setActiveModal(null);
        sceneBridge.setScreen('PLAYING');
      }
    });
    this.resetBtn = this.createButton('reset', 'Reset', () => {
      sceneBridge.setActiveModal('RESET_CONFIRM');
    });

    for (const def of STANCE_DEFINITIONS) {
      this.stanceBtns.push(
        this.createButton(`stance-${def.key}`, `[${def.atajo}] ${def.nombre.slice(0, 5)}`, () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          engine.setStance(def.key);
          this.onEngineMutated?.();
        })
      );
    }

    this.deflectorBtn = this.createButton('deflector', 'Deflector [Esp]', () => {
      const engine = sceneBridge.getEngine();
      if (!engine) return;
      engine.triggerDeflectorPulse();
      this.onEngineMutated?.();
    });
    this.aimBtn = this.createButton('aim', 'Autoapuntado', () => {
      const engine = sceneBridge.getEngine();
      if (!engine) return;
      engine.cycleTarget();
      this.onEngineMutated?.();
    });

    const hotkeys = ['Q', 'W', 'E'];
    CONSUMABLE_DEFINITIONS.forEach((def, idx) => {
      this.consumableBtns.push(
        this.createButton(
          `cons-${def.key}`,
          `[${hotkeys[idx]}] ${def.nombre.split(' ')[0]}`,
          () => {
            const engine = sceneBridge.getEngine();
            if (!engine) return;
            engine.useConsumable(def.key);
            this.onEngineMutated?.();
          },
          true
        )
      );
    });

    this.sellBtn = this.createButton('sell', 'Vender', () => {
      const engine = sceneBridge.getEngine();
      if (!engine) return;
      engine.sellAllCargo();
      this.onEngineMutated?.();
    });

    this.autoSellBtn = this.createButton('autosell', 'Autoventa', () => {
      const engine = sceneBridge.getEngine();
      if (!engine) return;
      engine.buyUpgrade('autoventa', 1);
      this.onEngineMutated?.();
    });

    this.layoutControls();
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.rootContainer;
  }

  getHeight(): number {
    return this.height;
  }

  setOnHeightChange(cb: (height: number) => void): void {
    this.onHeightChange = cb;
  }

  setBounds(x: number, y: number, width: number): void {
    if (this.destroyed) return;
    this.width = Math.max(260, width);
    this.rootContainer.setPosition(x, y);
    this.layoutControls();
    if (this.lastSnapshot) {
      this.renderSnapshotVisuals(this.lastSnapshot);
    }
  }

  update(snapshot: UiSnapshot): void {
    if (this.destroyed) return;
    this.lastSnapshot = snapshot;

    const eventNow = snapshot.eventoActivo !== null;
    if (eventNow !== this.hasActiveEvent) {
      this.hasActiveEvent = eventNow;
      this.layoutControls();
    }

    this.renderSnapshotVisuals(snapshot);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.rootContainer.destroy(true);
  }

  private createButton(
    key: string,
    initialLabel: string,
    onClick: () => void,
    withSubLabel = false
  ): HeaderButton {
    const bg = this.scene.add.graphics();
    const label = this.scene.add
      .text(0, 0, initialLabel, {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.textPrimary,
      })
      .setOrigin(0.5);

    const subLabel = withSubLabel
      ? this.scene.add
          .text(0, 0, '', {
            fontFamily: '"JetBrains Mono", monospace',
            fontSize: '9px',
            color: PALETTE.textSecondary,
          })
          .setOrigin(0.5)
      : undefined;

    const zone = this.scene.add.zone(0, 0, 40, 24).setOrigin(0).setInteractive({
      useHandCursor: true,
    });

    this.rootContainer.add([bg, zone, label]);
    if (subLabel) this.rootContainer.add(subLabel);

    const btn: HeaderButton = {
      key,
      zone,
      bg,
      label,
      subLabel,
      x: 0,
      y: 0,
      w: 40,
      h: 24,
      hovered: false,
      enabled: true,
      onClick,
    };

    zone.on('pointerover', () => {
      btn.hovered = true;
      if (this.lastSnapshot) this.renderSnapshotVisuals(this.lastSnapshot);
    });
    zone.on('pointerout', () => {
      btn.hovered = false;
      if (this.lastSnapshot) this.renderSnapshotVisuals(this.lastSnapshot);
    });
    zone.on('pointerup', () => {
      if (!btn.enabled) return;
      btn.onClick();
    });

    return btn;
  }

  private positionBtn(btn: HeaderButton, x: number, y: number, w: number, h: number): void {
    btn.x = x;
    btn.y = y;
    btn.w = w;
    btn.h = h;
    btn.zone.setPosition(x, y).setSize(w, h);
    if (btn.subLabel) {
      btn.label.setPosition(x + w / 2, y + h * 0.34);
      btn.subLabel.setPosition(x + w / 2, y + h * 0.72);
    } else {
      btn.label.setPosition(x + w / 2, y + h / 2);
    }
  }

  private layoutControls(): void {
    const innerW = this.width - PAD_X * 2;
    let y = PAD_TOP;

    const resetW = 48;
    const iconBtnW = 30;
    const gap = 5;
    this.positionBtn(this.resetBtn, PAD_X + innerW - resetW, y, resetW, 24);
    this.positionBtn(this.pauseBtn, PAD_X + innerW - resetW - gap - iconBtnW, y, iconBtnW, 24);
    this.positionBtn(
      this.muteBtn,
      PAD_X + innerW - resetW - gap * 2 - iconBtnW * 2,
      y,
      iconBtnW,
      24
    );

    this.creditsText.setPosition(PAD_X, y + 1);
    this.coresText.setPosition(PAD_X, y + 20);
    y += 40;

    this.rankText.setPosition(PAD_X, y);
    this.xpText.setPosition(PAD_X + innerW, y + 1);
    y += 24;

    this.metricsText.setPosition(PAD_X, y);
    y += 18;

    if (this.hasActiveEvent) {
      this.eventTitleText.setPosition(PAD_X + 8, y + 5);
      this.eventTimerText.setPosition(PAD_X + innerW - 8, y + 5);
      y += 28;
    }

    const stanceW = Math.floor((innerW - gap * 2) / 3);
    this.stanceBtns.forEach((btn, idx) => {
      this.positionBtn(btn, PAD_X + idx * (stanceW + gap), y, stanceW, 24);
    });
    y += 30;

    const halfW = Math.floor((innerW - gap) / 2);
    this.positionBtn(this.deflectorBtn, PAD_X, y, halfW, 24);
    this.positionBtn(this.aimBtn, PAD_X + halfW + gap, y, innerW - halfW - gap, 24);
    y += 30;

    const consW = Math.floor((innerW - gap * 2) / 3);
    this.consumableBtns.forEach((btn, idx) => {
      this.positionBtn(btn, PAD_X + idx * (consW + gap), y, consW, 34);
    });
    y += 40;

    this.cargoTitleText.setPosition(PAD_X, y);
    this.cargoValueText.setPosition(PAD_X + innerW, y);
    y += 24;

    const sellW = Math.floor((innerW - gap) * 0.44);
    this.positionBtn(this.sellBtn, PAD_X, y, sellW, 26);
    this.positionBtn(this.autoSellBtn, PAD_X + sellW + gap, y, innerW - sellW - gap, 26);
    y += 34;

    const prevHeight = this.height;
    this.height = y;
    this.blockerZone.setSize(this.width, this.height);

    this.bgGraphics.clear();
    this.bgGraphics.fillStyle(0x04070d, 0.98);
    this.bgGraphics.fillRect(0, 0, this.width, this.height);
    this.bgGraphics.lineStyle(1, 0x1a2742, 1);
    this.bgGraphics.beginPath();
    this.bgGraphics.moveTo(0, this.height - 0.5);
    this.bgGraphics.lineTo(this.width, this.height - 0.5);
    this.bgGraphics.strokePath();

    if (prevHeight !== this.height) {
      this.onHeightChange?.(this.height);
    }
  }

  private renderSnapshotVisuals(s: UiSnapshot): void {
    const innerW = this.width - PAD_X * 2;
    const g = this.barsGraphics;
    g.clear();

    setTextCached(this.creditsText, formatCredits(s.creditos), PALETTE.mineralGold);
    setTextCached(this.coresText, `${formatInt(s.nucleos)} Núcleos`, PALETTE.stellarCore);

    if (s.prestigioNivel > 0) {
      setTextCached(this.prestigeText, `★ Prestigio ${s.prestigioNivel}`, PALETTE.stellarCore);
      this.prestigeText.setPosition(PAD_X + this.coresText.width + 8, PAD_TOP + 21);
    } else {
      this.prestigeText.setVisible(false);
    }

    this.drawHeaderButton(
      this.muteBtn,
      s.silencio ? '🔇 M' : '🔊 M',
      s.silencio ? 0x2a1218 : 0x0b1220,
      s.silencio ? 0xff2e63 : 0x1a2742,
      s.silencio ? PALETTE.enemy : PALETTE.textPrimary,
      true
    );
    const paused = sceneBridge.getScreen() === 'PAUSED';
    this.drawHeaderButton(
      this.pauseBtn,
      paused ? '▶ P' : '⏸ P',
      paused ? 0x0a2530 : 0x0b1220,
      paused ? 0x00f0ff : 0x1a2742,
      paused ? PALETTE.shipAndDrone : PALETTE.textPrimary,
      true
    );
    this.drawHeaderButton(this.resetBtn, 'Reset', 0x1a0b12, 0x4c1d2b, '#FDA4AF', true);

    const xpY = PAD_TOP + 54;
    setTextCached(this.rankText, `Rango ${s.rango}`, PALETTE.textPrimary);
    setTextCached(
      this.xpText,
      `${formatInt(s.xp)} / ${formatInt(s.xpSiguiente)} XP`,
      PALETTE.textSecondary
    );
    const xpPct = Math.max(0, Math.min(1, s.xp / Math.max(1, s.xpSiguiente)));
    g.fillStyle(0x101829, 1);
    g.fillRoundedRect(PAD_X, xpY, innerW, 5, 2);
    g.fillStyle(hexToInt(PALETTE.stellarCore), 1);
    g.fillRoundedRect(PAD_X, xpY, innerW * xpPct, 5, 2);

    setTextCached(
      this.metricsText,
      `DPS ${formatInt(s.stats.dpsTotal)}/s · ${formatTimeMMSS(s.tiempoJugadoSegundos)} · Bajas ${formatInt(s.estadisticas.objetivosDestruidos)}`,
      PALETTE.textSecondary
    );

    let cursorY = PAD_TOP + 82;
    if (s.eventoActivo) {
      const evColor = hexToInt(s.eventoActivo.color);
      g.fillStyle(0x090f1d, 0.95);
      g.fillRoundedRect(PAD_X, cursorY, innerW, 22, 4);
      g.lineStyle(1, evColor, 0.75);
      g.strokeRoundedRect(PAD_X, cursorY, innerW, 22, 4);
      setTextCached(this.eventTitleText, s.eventoActivo.nombre, s.eventoActivo.color);
      setTextCached(
        this.eventTimerText,
        `${Math.ceil(s.eventoActivo.remainingSec)}s`,
        PALETTE.textPrimary
      );
      cursorY += 28;
    } else {
      this.eventTitleText.setVisible(false);
      this.eventTimerText.setVisible(false);
    }

    STANCE_DEFINITIONS.forEach((def, idx) => {
      const btn = this.stanceBtns[idx];
      const active = s.postura === def.key;
      const border = active ? hexToInt(def.color) : 0x1a2742;
      const fill = active ? 0x0e192d : 0x070c16;
      this.drawHeaderButton(
        btn,
        `[${def.atajo}] ${def.nombre.slice(0, 5)}`,
        fill,
        border,
        active ? def.color : PALETTE.textSecondary,
        true
      );
    });

    const deflReady = s.deflectorCooldown <= 0;
    this.drawHeaderButton(
      this.deflectorBtn,
      deflReady ? 'Deflector [Esp]' : `Defl ${s.deflectorCooldown.toFixed(1)}s`,
      deflReady ? 0x071f26 : 0x070c16,
      deflReady ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
      deflReady ? PALETTE.shipAndDrone : PALETTE.textSecondary,
      deflReady
    );

    const aimText = s.objetivoFijadoNombre
      ? `Fijado: ${s.objetivoFijadoNombre.slice(0, 11)}`
      : 'Autoapuntado [Tab]';
    this.drawHeaderButton(
      this.aimBtn,
      aimText,
      0x070c16,
      s.objetivoFijadoNombre ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
      s.objetivoFijadoNombre ? PALETTE.shipAndDrone : PALETTE.textSecondary,
      true
    );

    const hotkeys = ['Q', 'W', 'E'];
    CONSUMABLE_DEFINITIONS.forEach((def, idx) => {
      const btn = this.consumableBtns[idx];
      const cd = s.consumableCooldowns[def.key] ?? 0;
      const cost = getConsumableCost(def.key, s.planetaActual);
      const isOverdriveActive = def.key === 'sobrecarga' && s.sobrecargaRestanteSeg > 0;
      const canBuy = cd <= 0 && s.creditos >= cost;

      const sub = isOverdriveActive
        ? `ACT ${Math.ceil(s.sobrecargaRestanteSeg)}s`
        : cd > 0
          ? `CD ${cd.toFixed(1)}s`
          : formatCredits(cost);

      this.drawHeaderButton(
        btn,
        `[${hotkeys[idx]}] ${def.nombre.split(' ')[0]}`,
        canBuy ? 0x0a1426 : 0x060911,
        isOverdriveActive ? hexToInt(PALETTE.warning) : canBuy ? 0x25426e : 0x162035,
        canBuy || isOverdriveActive ? PALETTE.textPrimary : PALETTE.textSecondary,
        canBuy,
        sub,
        isOverdriveActive ? PALETTE.warning : canBuy ? PALETTE.mineralGold : PALETTE.textSecondary
      );
    });

    const cargoBarY = this.cargoTitleText.y + 16;
    const cap = Math.max(1, s.stats.capacidadBodega);
    const cargoPct = Math.max(0, Math.min(1, s.bodega.unidades / cap));
    const full = s.bodegaLlenaAviso && !s.mejoras.autoventa;

    setTextCached(
      this.cargoTitleText,
      s.mejoras.autoventa
        ? `Bodega ${s.bodega.unidades}/${cap} (Auto)`
        : `Bodega ${s.bodega.unidades}/${cap}`,
      full ? PALETTE.warning : PALETTE.textPrimary
    );
    setTextCached(
      this.cargoValueText,
      formatCredits(s.bodega.valorCreditos),
      s.bodega.valorCreditos > 0 ? PALETTE.positive : PALETTE.textSecondary
    );

    g.fillStyle(0x101829, 1);
    g.fillRoundedRect(PAD_X, cargoBarY, innerW, 6, 2);
    g.fillStyle(hexToInt(full ? PALETTE.warning : PALETTE.positive), 1);
    g.fillRoundedRect(PAD_X, cargoBarY, innerW * cargoPct, 6, 2);

    const canSell = s.bodega.unidades > 0 && !s.mejoras.autoventa;
    this.drawHeaderButton(
      this.sellBtn,
      canSell ? `Vender (+${formatInt(s.bodega.valorCreditos)})` : 'Bodega vacía',
      canSell ? 0x06261a : 0x070c16,
      canSell ? hexToInt(PALETTE.positive) : 0x1a2742,
      canSell ? PALETTE.positive : PALETTE.textSecondary,
      canSell
    );

    const autoUnlocked = s.mejoras.autoventa;
    const autoDef = UPGRADE_DEFINITIONS.find((u) => u.key === 'autoventa');
    const autoCost = autoDef ? autoDef.baseCoste : 500;
    const canBuyAuto = !autoUnlocked && s.creditos >= autoCost;
    this.drawHeaderButton(
      this.autoSellBtn,
      autoUnlocked ? 'Autoventa ACTIVA' : `Autoventa (${formatCredits(autoCost)})`,
      autoUnlocked ? 0x06261a : canBuyAuto ? 0x0a192e : 0x070c16,
      autoUnlocked ? hexToInt(PALETTE.positive) : canBuyAuto ? 0x00f0ff : 0x1a2742,
      autoUnlocked ? PALETTE.positive : canBuyAuto ? PALETTE.shipAndDrone : PALETTE.textSecondary,
      canBuyAuto
    );
  }

  private drawHeaderButton(
    btn: HeaderButton,
    label: string,
    fillColor: number,
    borderColor: number,
    textColor: string,
    enabled: boolean,
    subLabel?: string,
    subColor?: string
  ): void {
    btn.enabled = enabled;
    if (btn.zone.input) {
      btn.zone.input.cursor = enabled ? 'pointer' : 'not-allowed';
    }

    const g = btn.bg;
    g.clear();
    g.fillStyle(fillColor, enabled ? 0.96 : 0.65);
    g.fillRoundedRect(btn.x, btn.y, btn.w, btn.h, 4);
    g.lineStyle(1.2, borderColor, enabled && btn.hovered ? 1 : 0.8);
    g.strokeRoundedRect(btn.x, btn.y, btn.w, btn.h, 4);

    setTextCached(btn.label, label, textColor);
    if (btn.subLabel && subLabel !== undefined) {
      setTextCached(btn.subLabel, subLabel, subColor ?? PALETTE.textSecondary);
    }
  }
}
