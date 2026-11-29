import Phaser from 'phaser';
import { spaceAudio } from '../game/audio';
import type { SpaceGameEngine } from '../game/engine';
import { formatCredits, formatInt } from '../game/formulas';
import {
  FLEET_FORMATIONS,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  PALETTE,
  PLANETS,
  RANDOM_EVENT_DEFINITIONS,
  SKILL_TREE_NODES_MAP,
  type MineralId,
} from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import { AudioMixerPopover, drawTacticalCornerBrackets } from './AudioMixerPopover';
import { fleetFormationIconKey, mineralTextureKey, type UiIconKey } from './assetKeys';
import {
  hudEvents,
  type BossUpdatedPayload,
  type CooldownsTickPayload,
  type ResourcesChangedPayload,
} from './hudEvents';
import { computeGameLayout, MIN_TOUCH_TARGET_PX, type GameLayout, type LayoutRect } from './layout';
import {
  PIXEL_PALETTE,
  drawPixelBar,
  drawPixelButton,
  drawPixelPanel,
  makePixelTextStyle,
} from './pixelUi';
import { sceneBridge } from './sceneBridge';

export type LayoutMetrics = GameLayout;

interface HudTouchButton {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  readonly subLabel?: Phaser.GameObjects.Text;
  readonly icon?: Phaser.GameObjects.Image | null;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  enabled: boolean;
  visible: boolean;
}

interface TrackerMineralSlot {
  readonly icon: Phaser.GameObjects.Image;
  readonly text: Phaser.GameObjects.Text;
}

const VISOR_PALETTE = {
  bgDeep: '#070b14',
  bgPanel: '#0d1526',
  border: '#1e2d4a',
  cyan: '#38bdf8',
  amber: '#f59e0b',
  emerald: '#10b981',
  purple: '#a855f7',
  crimson: '#ef4444',
} as const;

const MAX_MINERAL_SLOTS = 3;
const TOP_BAR_HEIGHT = 52;
const BOTTOM_BAR_HEIGHT = 62;
const MOBILE_ACTION_BTN_HEIGHT = 50;
const DESKTOP_ACTION_BTN_HEIGHT = 48;
const COMPACT_ARENA_WIDTH_PX = 620;

export class ArenaHud {
  private readonly scene: Phaser.Scene;
  private readonly rootContainer: Phaser.GameObjects.Container;
  private readonly hudGraphics: Phaser.GameObjects.Graphics;
  private readonly maskGraphics: Phaser.GameObjects.Graphics;
  private readonly hudMask: Phaser.Display.Masks.GeometryMask;

  private readonly texts: {
    sectorLabel: Phaser.GameObjects.Text;
    sectorProgress: Phaser.GameObjects.Text;
    credits: Phaser.GameObjects.Text;
    xpLabel: Phaser.GameObjects.Text;
    hullLabel: Phaser.GameObjects.Text;
    hullValue: Phaser.GameObjects.Text;
    shieldLabel: Phaser.GameObjects.Text;
    shieldValue: Phaser.GameObjects.Text;
    eventTitle: Phaser.GameObjects.Text;
    eventTimer: Phaser.GameObjects.Text;
    aimStatus: Phaser.GameObjects.Text;
    combo: Phaser.GameObjects.Text;
    overdrive: Phaser.GameObjects.Text;
    trackerHeader: Phaser.GameObjects.Text;
    trackerTitle: Phaser.GameObjects.Text;
    trackerProgress: Phaser.GameObjects.Text;
    alert: Phaser.GameObjects.Text;
  };

  private readonly mineralSlots: TrackerMineralSlot[] = [];
  private readonly creditsIcon: Phaser.GameObjects.Image | null;
  private readonly bossIcon: Phaser.GameObjects.Image | null;
  private readonly pinIcon: Phaser.GameObjects.Image | null;
  private readonly muteBtn: HudTouchButton;
  private readonly pauseBtn: HudTouchButton;
  private readonly drawerBtn: HudTouchButton;
  private readonly capsuleBtns: {
    deflector: HudTouchButton;
    nova: HudTouchButton;
    flota: HudTouchButton;
  };
  private readonly mixerPopover: AudioMixerPopover;

  private layout: GameLayout;
  private lastResources: ResourcesChangedPayload | null = null;
  private lastBoss: BossUpdatedPayload | null = null;
  private lastCooldowns: CooldownsTickPayload | null = null;
  private unsubModal: (() => void) | null = null;
  private unsubScreen: (() => void) | null = null;
  private unsubTab: (() => void) | null = null;
  private destroyed = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.layout = computeGameLayout(LOGICAL_WIDTH, LOGICAL_HEIGHT, false);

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

    for (let i = 0; i < MAX_MINERAL_SLOTS; i++) {
      const icon = scene.add
        .image(0, 0, mineralTextureKey('hierro'))
        .setDisplaySize(14, 14)
        .setVisible(false);
      const text = scene.add
        .text(0, 0, '', makePixelTextStyle(10, PALETTE.textSecondary))
        .setOrigin(0, 0.5)
        .setVisible(false);
      this.rootContainer.add([icon, text]);
      this.mineralSlots.push({ icon, text });
    }

    this.creditsIcon = this.createOptionalIcon('icon-credits', 14);
    this.bossIcon = this.createOptionalIcon('icon-boss', 14);
    this.pinIcon = this.createOptionalIcon('icon-pin', 12);

    this.muteBtn = this.createTouchButton('🔊', false, () => this.onToggleAudioMixer());
    this.pauseBtn = this.createTouchButton('⏸', false, () => this.onTogglePause());
    this.drawerBtn = this.createTouchButton('◀', false, () => this.onToggleDrawer());

    this.capsuleBtns = {
      deflector: this.createTouchButton(
        'DEFLECTOR',
        true,
        () => this.onTriggerDeflector(),
        'icon-deflector'
      ),
      nova: this.createTouchButton('NOVA', true, () => this.onActivateNova(), 'icon-nova'),
      flota: this.createTouchButton(
        'FLOTA',
        true,
        () => this.onCycleFleet(),
        'icon-fleet-vanguardia'
      ),
    };

    this.mixerPopover = new AudioMixerPopover(scene, this.rootContainer, {
      onToggleGlobalMute: () => this.onToggleGlobalMute(),
      onChanged: () => this.redrawAll(),
    });

    scene.events.on('resources:changed', this.handleResourcesChanged);
    scene.events.on('boss:updated', this.handleBossUpdated);
    scene.events.on('cooldowns:tick', this.handleCooldownsTick);
    this.unsubModal = sceneBridge.on('modal:changed', ({ modal }) => {
      if (modal !== null) this.mixerPopover.close();
    });
    this.unsubScreen = sceneBridge.on('screen:changed', ({ screen }) => {
      if (screen !== 'PLAYING') this.mixerPopover.close();
    });
    this.unsubTab = sceneBridge.on('tab:changed', () => {
      this.mixerPopover.close();
    });

    this.setLayout(this.layout);
  }

  getContainer(): Phaser.GameObjects.Container {
    return this.rootContainer;
  }

  setLayout(layout: LayoutMetrics): void {
    if (this.destroyed) return;
    this.layout = layout;

    const { arenaRect } = layout;
    this.rootContainer.setPosition(0, 0);
    this.rootContainer.setScale(1);

    this.maskGraphics.clear();
    this.maskGraphics.fillStyle(0xffffff, 1);
    this.maskGraphics.fillRect(arenaRect.x, arenaRect.y, arenaRect.width, arenaRect.height);

    this.redrawAll();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.scene.events.off('resources:changed', this.handleResourcesChanged);
    this.scene.events.off('boss:updated', this.handleBossUpdated);
    this.scene.events.off('cooldowns:tick', this.handleCooldownsTick);
    this.unsubModal?.();
    this.unsubModal = null;
    this.unsubScreen?.();
    this.unsubScreen = null;
    this.unsubTab?.();
    this.unsubTab = null;

    this.mixerPopover.destroy();
    this.rootContainer.clearMask(false);
    this.hudMask.destroy();
    this.maskGraphics.destroy();
    this.rootContainer.destroy(true);
  }

  private readonly handleResourcesChanged = (payload: ResourcesChangedPayload): void => {
    if (this.destroyed) return;
    this.lastResources = payload;
    this.redrawAll();
  };

  private readonly handleBossUpdated = (payload: BossUpdatedPayload): void => {
    if (this.destroyed) return;
    this.lastBoss = payload;
    this.redrawAll();
  };

  private readonly handleCooldownsTick = (payload: CooldownsTickPayload): void => {
    if (this.destroyed) return;
    this.lastCooldowns = payload;
    this.redrawAll();
  };

  private createTexts(): ArenaHud['texts'] {
    const monoSm = makePixelTextStyle(11, PALETTE.textPrimary);
    const monoXs = makePixelTextStyle(10, PALETTE.textPrimary);
    const titleDisplay = makePixelTextStyle(11, PALETTE.textPrimary, {
      variant: 'display',
      shadowOffset: 2,
    });

    const make = (style: Phaser.Types.GameObjects.Text.TextStyle, ox = 0, oy = 0) =>
      this.scene.add.text(0, 0, '', style).setOrigin(ox, oy).setVisible(false);

    return {
      sectorLabel: make(titleDisplay, 0, 0.5),
      sectorProgress: make(monoXs, 0, 0.5),
      credits: make(monoSm, 0, 0.5),
      xpLabel: make(monoXs, 0, 0.5),
      hullLabel: make(monoXs, 0, 0.5),
      hullValue: make(monoXs, 1, 0.5),
      shieldLabel: make(monoXs, 0, 0.5),
      shieldValue: make(monoXs, 1, 0.5),
      eventTitle: make(titleDisplay, 0, 0),
      eventTimer: make(monoSm, 1, 0),
      aimStatus: make(monoXs, 0.5, 0.5),
      combo: make(monoXs, 0.5, 0.5),
      overdrive: make(monoXs, 0.5, 0.5),
      trackerHeader: make(makePixelTextStyle(10, VISOR_PALETTE.cyan), 0, 0),
      trackerTitle: make(titleDisplay, 0, 0),
      trackerProgress: make(monoXs, 1, 0),
      alert: make(
        makePixelTextStyle(12, VISOR_PALETTE.amber, { variant: 'display', shadowOffset: 2 }),
        0.5,
        0.5
      ),
    };
  }

  private createOptionalIcon(key: UiIconKey, size: number): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(key)) return null;
    const img = this.scene.add.image(0, 0, key).setDisplaySize(size, size).setVisible(false);
    this.rootContainer.add(img);
    return img;
  }

  private createTouchButton(
    initialLabel: string,
    withSubLabel: boolean,
    onClick: () => void,
    iconKey?: UiIconKey
  ): HudTouchButton {
    const bg = this.scene.add.graphics();
    const label = this.scene.add
      .text(
        0,
        0,
        initialLabel,
        makePixelTextStyle(11, PALETTE.textPrimary, {
          variant: withSubLabel ? 'display' : 'body',
        })
      )
      .setOrigin(0.5);

    const icon =
      iconKey && this.scene.textures.exists(iconKey)
        ? this.scene.add.image(0, 0, iconKey).setDisplaySize(16, 16)
        : null;

    const subLabel = withSubLabel
      ? this.scene.add
          .text(0, 0, '', makePixelTextStyle(9, PALETTE.textSecondary))
          .setOrigin(0.5)
      : undefined;

    const zone = this.scene.add
      .zone(0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });

    this.rootContainer.add([bg, zone, label]);
    if (icon) this.rootContainer.add(icon);
    if (subLabel) this.rootContainer.add(subLabel);

    const btn: HudTouchButton = {
      bg,
      zone,
      label,
      subLabel,
      icon,
      x: 0,
      y: 0,
      w: MIN_TOUCH_TARGET_PX,
      h: MIN_TOUCH_TARGET_PX,
      hovered: false,
      enabled: true,
      visible: true,
    };

    zone.on('pointerover', () => {
      if (!btn.visible || this.destroyed) return;
      btn.hovered = true;
      this.redrawAll();
    });
    zone.on('pointerout', () => {
      btn.hovered = false;
      this.redrawAll();
    });
    zone.on('pointerup', () => {
      if (!btn.visible || !btn.enabled || this.destroyed) return;
      onClick();
    });

    return btn;
  }

  private placeTouchButton(
    btn: HudTouchButton,
    x: number,
    y: number,
    w: number,
    h: number,
    visible: boolean
  ): void {
    const safeW = Math.max(MIN_TOUCH_TARGET_PX, Math.round(w));
    const safeH = Math.max(MIN_TOUCH_TARGET_PX, Math.round(h));
    btn.x = Math.round(x);
    btn.y = Math.round(y);
    btn.w = safeW;
    btn.h = safeH;
    btn.visible = visible;

    btn.bg.setVisible(visible);
    btn.zone.setVisible(visible);
    btn.label.setVisible(visible);
    btn.subLabel?.setVisible(visible);
    btn.icon?.setVisible(visible);

    if (btn.zone.input) {
      btn.zone.input.enabled = visible;
    }
    if (!visible) return;

    btn.zone.setPosition(btn.x, btn.y).setSize(safeW, safeH);
    this.layoutButtonContents(btn);
  }

  private layoutButtonContents(btn: HudTouchButton): void {
    const hasIcon = Boolean(btn.icon && btn.icon.visible);
    if (hasIcon && btn.subLabel && btn.w >= 104) {
      const iconCenterX = btn.x + 16;
      btn.icon!.setPosition(iconCenterX, Math.round(btn.y + btn.h * 0.46));
      const textCenterX = btn.x + 26 + (btn.w - 30) / 2;
      btn.label.setPosition(Math.round(textCenterX), Math.round(btn.y + btn.h * 0.34));
      btn.subLabel.setPosition(Math.round(textCenterX), Math.round(btn.y + btn.h * 0.68));
      return;
    }

    const rowY = btn.subLabel ? btn.y + btn.h * 0.35 : btn.y + btn.h / 2;
    if (hasIcon) {
      const iconW = btn.icon!.displayWidth;
      const gap = 4;
      const totalW = iconW + gap + btn.label.width;
      const startX = btn.x + Math.max(4, (btn.w - totalW) / 2);
      btn.icon!.setPosition(Math.round(startX + iconW / 2), Math.round(rowY));
      btn.label.setPosition(
        Math.round(startX + iconW + gap + btn.label.width / 2),
        Math.round(rowY)
      );
    } else {
      btn.label.setPosition(Math.round(btn.x + btn.w / 2), Math.round(rowY));
    }

    if (btn.subLabel) {
      btn.subLabel.setPosition(Math.round(btn.x + btn.w / 2), Math.round(btn.y + btn.h * 0.7));
    }
  }

  private drawTouchButton(
    btn: HudTouchButton,
    label: string,
    fillColor: number,
    borderColor: number,
    textColor: string,
    enabled: boolean,
    options: {
      subLabel?: string;
      subColor?: string;
      fillPct?: number;
      iconKey?: UiIconKey;
      dotColor?: number;
    } = {}
  ): void {
    if (!btn.visible) return;
    btn.enabled = enabled;
    if (btn.zone.input) {
      btn.zone.input.cursor = enabled ? 'pointer' : 'not-allowed';
    }

    const hasAccent = enabled && borderColor !== hexToInt(VISOR_PALETTE.border);
    drawPixelButton(btn.bg, btn.x, btn.y, btn.w, btn.h, {
      fill: fillColor,
      bevelTop: hasAccent ? borderColor : PIXEL_PALETTE.bevelLightStrong,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      accentColor: borderColor,
      enabled,
      hovered: btn.hovered,
      active: hasAccent,
      progressRatio: options.fillPct,
      progressColor: borderColor,
      dotColor: options.dotColor,
      clear: true,
    });

    if (btn.icon && options.iconKey && this.scene.textures.exists(options.iconKey)) {
      if (btn.icon.texture.key !== options.iconKey) {
        btn.icon.setTexture(options.iconKey);
      }
      const iconSize = btn.subLabel ? 16 : 14;
      btn.icon.setDisplaySize(iconSize, iconSize).setVisible(true);
    }

    setTextCached(btn.label, label, textColor);
    if (btn.subLabel && options.subLabel !== undefined) {
      setTextCached(btn.subLabel, options.subLabel, options.subColor ?? PALETTE.textSecondary);
    }
    this.layoutButtonContents(btn);
  }

  private redrawAll(): void {
    if (this.destroyed) return;
    this.hudGraphics.clear();

    const { arenaRect, mode } = this.layout;
    if (arenaRect.width < 120 || arenaRect.height < 140) {
      this.hideAllElements();
      return;
    }

    const res = this.lastResources;
    const boss = this.lastBoss;
    const cd = this.lastCooldowns;
    if (!res || !boss || !cd) {
      this.hideAllElements();
      return;
    }

    const isCompact = arenaRect.width < COMPACT_ARENA_WIDTH_PX || mode === 'portrait';
    const topBarH = TOP_BAR_HEIGHT;
    const bottomBarH = BOTTOM_BAR_HEIGHT;

    const visorRect: LayoutRect = {
      x: arenaRect.x + 6,
      y: arenaRect.y + topBarH + 5,
      width: Math.max(40, arenaRect.width - 12),
      height: Math.max(40, arenaRect.height - topBarH - bottomBarH - 10),
    };

    this.renderTopTelemetryBar(res, boss, arenaRect, topBarH, mode, isCompact);
    this.renderVisorBezel(visorRect, isCompact);
    this.renderBottomVisorBar(cd, arenaRect, bottomBarH, isCompact);
    this.renderVisorOverlays(res, boss, cd, visorRect, isCompact);

    this.mixerPopover.layoutAndRender(
      arenaRect,
      arenaRect.x + arenaRect.width - 8,
      arenaRect.y + topBarH + 6
    );
  }

  private hideAllElements(): void {
    this.mixerPopover.close();
    for (const t of Object.values(this.texts)) {
      t.setVisible(false);
    }
    for (const slot of this.mineralSlots) {
      slot.icon.setVisible(false);
      slot.text.setVisible(false);
    }
    this.creditsIcon?.setVisible(false);
    this.bossIcon?.setVisible(false);
    this.pinIcon?.setVisible(false);
    this.placeTouchButton(this.muteBtn, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);
    this.placeTouchButton(this.pauseBtn, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);
    this.placeTouchButton(this.drawerBtn, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);
    this.placeTouchButton(this.capsuleBtns.deflector, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);
    this.placeTouchButton(this.capsuleBtns.nova, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);
    this.placeTouchButton(this.capsuleBtns.flota, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);
  }

  private renderTopTelemetryBar(
    res: ResourcesChangedPayload,
    bossState: BossUpdatedPayload,
    arenaRect: LayoutRect,
    topBarH: number,
    mode: GameLayout['mode'],
    isCompact: boolean
  ): void {
    const g = this.hudGraphics;
    const barX = Math.round(arenaRect.x);
    const barY = Math.round(arenaRect.y);
    const barW = Math.round(arenaRect.width);

    g.fillStyle(PIXEL_PALETTE.panelBgDeep, 0.96);
    g.fillRect(barX, barY, barW, topBarH);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(barX, barY + topBarH - 2, barW, 2);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 1);
    g.fillRect(barX, barY + topBarH - 3, barW, 1);

    const padX = 8;
    const btnY = barY + Math.floor((topBarH - MIN_TOUCH_TARGET_PX) / 2);
    const rightLimitX = this.layoutTopRightButtons(
      res,
      barX + barW - padX,
      btnY,
      mode,
      isCompact
    );

    const contentX = barX + padX;
    const contentW = Math.max(120, rightLimitX - contentX - 6);
    const pillY = barY + 6;
    const pillH = topBarH - 12;

    if (isCompact) {
      this.renderCompactTopTelemetry(res, bossState, contentX, pillY, contentW, pillH);
      return;
    }

    this.renderDesktopTopTelemetry(res, bossState, contentX, pillY, contentW, pillH);
  }

  private layoutTopRightButtons(
    res: ResourcesChangedPayload,
    rightEdgeX: number,
    btnY: number,
    mode: GameLayout['mode'],
    isCompact: boolean
  ): number {
    const gap = 4;
    const showDrawerToggle = mode === 'landscape';
    const pauseW = MIN_TOUCH_TARGET_PX;
    const muteW = isCompact ? MIN_TOUCH_TARGET_PX : 68;
    const drawerW = MIN_TOUCH_TARGET_PX;

    const pauseX = rightEdgeX - pauseW;
    const muteX = pauseX - gap - muteW;
    const drawerX = muteX - gap - drawerW;

    this.placeTouchButton(this.pauseBtn, pauseX, btnY, pauseW, MIN_TOUCH_TARGET_PX, true);
    this.placeTouchButton(this.muteBtn, muteX, btnY, muteW, MIN_TOUCH_TARGET_PX, true);
    this.placeTouchButton(
      this.drawerBtn,
      drawerX,
      btnY,
      drawerW,
      MIN_TOUCH_TARGET_PX,
      showDrawerToggle
    );

    const paused = sceneBridge.getScreen() === 'PAUSED';
    this.drawTouchButton(
      this.pauseBtn,
      paused ? '▶' : '⏸',
      hexToInt(paused ? VISOR_PALETTE.bgPanel : VISOR_PALETTE.bgDeep),
      hexToInt(paused ? VISOR_PALETTE.cyan : VISOR_PALETTE.border),
      paused ? VISOR_PALETTE.cyan : PALETTE.textPrimary,
      true
    );

    const mixerOpen = this.mixerPopover.isOpen();
    const muteLabel = isCompact
      ? res.silencio
        ? '🔇'
        : '🔊'
      : res.silencio
        ? '🔇 OFF'
        : '🔊 SFX';
    this.drawTouchButton(
      this.muteBtn,
      muteLabel,
      res.silencio ? 0x261018 : hexToInt(VISOR_PALETTE.bgPanel),
      hexToInt(
        res.silencio
          ? VISOR_PALETTE.crimson
          : mixerOpen
            ? VISOR_PALETTE.cyan
            : VISOR_PALETTE.border
      ),
      res.silencio
        ? VISOR_PALETTE.crimson
        : mixerOpen
          ? VISOR_PALETTE.cyan
          : PALETTE.textPrimary,
      true,
      { dotColor: hexToInt(res.silencio ? VISOR_PALETTE.crimson : VISOR_PALETTE.emerald) }
    );

    if (showDrawerToggle) {
      const open = this.layout.drawerOpen;
      this.drawTouchButton(
        this.drawerBtn,
        open ? '▶' : '◀',
        hexToInt(VISOR_PALETTE.bgPanel),
        hexToInt(open ? VISOR_PALETTE.cyan : VISOR_PALETTE.border),
        open ? VISOR_PALETTE.cyan : PALETTE.textPrimary,
        true
      );
    }

    return showDrawerToggle ? drawerX : muteX;
  }

  private renderDesktopTopTelemetry(
    res: ResourcesChangedPayload,
    bossState: BossUpdatedPayload,
    startX: number,
    pillY: number,
    totalW: number,
    pillH: number
  ): void {
    const g = this.hudGraphics;
    const gap = 6;
    const walletW = Math.max(154, Math.min(206, Math.floor(totalW * 0.32)));
    const sectorAreaW = Math.max(180, totalW - walletW - gap);

    drawPixelPanel(g, startX, pillY, sectorAreaW, pillH, {
      fill: PIXEL_PALETTE.panelBg,
      bevelTop: PIXEL_PALETTE.bevelLight,
      rivets: true,
    });

    const planet = PLANETS[res.planetaActual];
    const sectorCode = `SEC ${String(res.planetaActual).padStart(2, '0')}`;
    const sectorDotColor = bossState.anomaliaActiva ? VISOR_PALETTE.purple : VISOR_PALETTE.emerald;
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(Math.round(startX + 7), Math.round(pillY + 9), 6, 6);
    g.fillStyle(hexToInt(sectorDotColor), 1);
    g.fillRect(Math.round(startX + 8), Math.round(pillY + 10), 4, 4);

    const maxSectorChars = sectorAreaW < 270 ? 22 : 34;
    const fullSectorText = bossState.anomaliaActiva
      ? `ANOMALÍA · OLEADA ${bossState.oleadaAnomalia}`
      : `${sectorCode} · ${planet.nombre.toUpperCase()}`;
    setTextCached(
      this.texts.sectorLabel,
      truncateLabel(fullSectorText, maxSectorChars),
      bossState.anomaliaActiva ? VISOR_PALETTE.purple : PALETTE.textPrimary
    );
    this.texts.sectorLabel.setOrigin(0, 0.5).setPosition(Math.round(startX + 18), Math.round(pillY + 12));

    const progressData = this.resolveSectorProgress(bossState, res);
    const barX = Math.round(startX + 10);
    const barW = Math.max(60, sectorAreaW - 20);
    if (bossState.boss && this.bossIcon) {
      this.bossIcon.setPosition(barX + 7, Math.round(pillY + 28)).setVisible(true);
    } else {
      this.bossIcon?.setVisible(false);
    }

    const textOffsetX = bossState.boss && this.bossIcon ? 18 : 0;
    setTextCached(
      this.texts.sectorProgress,
      progressData.label,
      progressData.accentHex
    );
    this.texts.sectorProgress.setOrigin(0, 0.5).setPosition(barX + textOffsetX, Math.round(pillY + 28));

    const progBarX = Math.round(barX + textOffsetX + Math.min(barW - 50, this.texts.sectorProgress.width + 8));
    const progBarW = Math.max(36, barX + barW - progBarX);
    this.drawMiniBar(
      g,
      progBarX,
      pillY + 25,
      progBarW,
      6,
      progressData.ratio,
      hexToInt(progressData.accentHex)
    );

    const walletX = Math.round(startX + sectorAreaW + gap);
    drawPixelPanel(g, walletX, pillY, walletW, pillH, {
      fill: PIXEL_PALETTE.panelBg,
      bevelTop: PIXEL_PALETTE.bevelLight,
    });

    if (this.creditsIcon) {
      this.creditsIcon.setPosition(walletX + 14, Math.round(pillY + 12)).setVisible(true);
      this.texts.credits.setOrigin(0, 0.5).setPosition(walletX + 24, Math.round(pillY + 12));
    } else {
      this.texts.credits.setOrigin(0, 0.5).setPosition(walletX + 8, Math.round(pillY + 12));
    }
    setTextCached(this.texts.credits, formatCredits(res.creditos), PALETTE.mineralGold);

    const xpRatio = Math.max(0, Math.min(1, res.xp / Math.max(1, res.xpSiguiente)));
    setTextCached(
      this.texts.xpLabel,
      `NV ${res.rango} · ${Math.floor(xpRatio * 100)}%`,
      VISOR_PALETTE.purple
    );
    this.texts.xpLabel.setOrigin(0, 0.5).setPosition(walletX + 8, Math.round(pillY + 28));

    const xpBarX = Math.round(walletX + 8 + this.texts.xpLabel.width + 6);
    const xpBarW = Math.max(24, walletX + walletW - 8 - xpBarX);
    this.drawMiniBar(g, xpBarX, pillY + 25, xpBarW, 5, xpRatio, hexToInt(VISOR_PALETTE.purple));
  }

  private renderCompactTopTelemetry(
    res: ResourcesChangedPayload,
    bossState: BossUpdatedPayload,
    startX: number,
    pillY: number,
    totalW: number,
    pillH: number
  ): void {
    const g = this.hudGraphics;
    const gap = 5;
    const walletW = Math.max(92, Math.min(132, Math.floor(totalW * 0.43)));
    const sectorW = Math.max(100, totalW - walletW - gap);

    drawPixelPanel(g, startX, pillY, walletW, pillH, {
      fill: PIXEL_PALETTE.panelBg,
      bevelTop: PIXEL_PALETTE.bevelLight,
    });

    if (this.creditsIcon) {
      this.creditsIcon.setPosition(Math.round(startX + 12), Math.round(pillY + 12)).setVisible(true);
      this.texts.credits.setOrigin(0, 0.5).setPosition(Math.round(startX + 22), Math.round(pillY + 12));
    } else {
      this.texts.credits.setOrigin(0, 0.5).setPosition(Math.round(startX + 6), Math.round(pillY + 12));
    }
    setTextCached(this.texts.credits, formatCredits(res.creditos), PALETTE.mineralGold);

    const xpRatio = Math.max(0, Math.min(1, res.xp / Math.max(1, res.xpSiguiente)));
    setTextCached(this.texts.xpLabel, `NV ${res.rango}`, VISOR_PALETTE.purple);
    this.texts.xpLabel.setOrigin(0, 0.5).setPosition(Math.round(startX + 7), Math.round(pillY + 29));

    const xpBarX = Math.round(startX + 7 + this.texts.xpLabel.width + 5);
    const xpBarW = Math.max(20, Math.round(startX + walletW - 7 - xpBarX));
    this.drawMiniBar(g, xpBarX, pillY + 26, xpBarW, 5, xpRatio, hexToInt(VISOR_PALETTE.purple));

    const sectorX = Math.round(startX + walletW + gap);
    drawPixelPanel(g, sectorX, pillY, sectorW, pillH, {
      fill: PIXEL_PALETTE.panelBg,
      bevelTop: PIXEL_PALETTE.bevelLight,
    });

    const sectorDotColor = bossState.anomaliaActiva ? VISOR_PALETTE.purple : VISOR_PALETTE.emerald;
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(sectorX + 6, Math.round(pillY + 9), 5, 5);
    g.fillStyle(hexToInt(sectorDotColor), 1);
    g.fillRect(sectorX + 7, Math.round(pillY + 10), 3, 3);

    const sectorTitle = bossState.anomaliaActiva
      ? `ANOM OL.${bossState.oleadaAnomalia}`
      : `SEC ${String(res.planetaActual).padStart(2, '0')}`;
    setTextCached(
      this.texts.sectorLabel,
      sectorTitle,
      bossState.anomaliaActiva ? VISOR_PALETTE.purple : PALETTE.textPrimary
    );
    this.texts.sectorLabel.setOrigin(0, 0.5).setPosition(sectorX + 15, Math.round(pillY + 12));

    const progressData = this.resolveSectorProgress(bossState, res);
    this.bossIcon?.setVisible(false);
    setTextCached(this.texts.sectorProgress, progressData.shortLabel, progressData.accentHex);
    this.texts.sectorProgress
      .setOrigin(1, 0.5)
      .setPosition(sectorX + sectorW - 7, Math.round(pillY + 12));

    this.drawMiniBar(
      g,
      sectorX + 7,
      pillY + 26,
      sectorW - 14,
      6,
      progressData.ratio,
      hexToInt(progressData.accentHex)
    );
  }

  private resolveSectorProgress(
    bossState: BossUpdatedPayload,
    res: ResourcesChangedPayload
  ): {
    label: string;
    shortLabel: string;
    ratio: number;
    accentHex: string;
  } {
    if (bossState.boss) {
      const boss = bossState.boss;
      const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
      const phase2 = boss.phase === 2 || boss.hp < boss.maxHp * 0.5;
      return {
        label: phase2 ? `JEFE F2 ${formatInt(boss.hp)}` : `JEFE ${formatInt(boss.hp)}`,
        shortLabel: 'JEFE',
        ratio,
        accentHex: phase2 ? VISOR_PALETTE.amber : VISOR_PALETTE.crimson,
      };
    }

    if (bossState.anomaliaActiva) {
      const ratio = Math.max(0, Math.min(1, bossState.anomalyWaveKills / 15));
      return {
        label: `BAJAS ${bossState.anomalyWaveKills}/15`,
        shortLabel: `${bossState.anomalyWaveKills}/15`,
        ratio,
        accentHex: VISOR_PALETTE.purple,
      };
    }

    const planet = PLANETS[res.planetaActual];
    const progress = bossState.objetivosPorPlaneta[res.planetaActual];
    const ratio = Math.max(0, Math.min(1, progress / Math.max(1, planet.umbralJefe)));
    return {
      label: `OLEADA ${formatInt(progress)}/${formatInt(planet.umbralJefe)}`,
      shortLabel: `${formatInt(progress)}/${formatInt(planet.umbralJefe)}`,
      ratio,
      accentHex: progress >= planet.umbralJefe ? VISOR_PALETTE.emerald : VISOR_PALETTE.crimson,
    };
  }

  private renderVisorBezel(visorRect: LayoutRect, isCompact: boolean): void {
    const g = this.hudGraphics;
    const { x, y, width, height } = visorRect;
    if (width < 24 || height < 24) return;

    g.lineStyle(1, hexToInt(VISOR_PALETTE.border), 0.72);
    g.strokeRect(x, y, width, height);

    const midY = Math.round(y + height / 2);
    g.lineStyle(1, hexToInt(VISOR_PALETTE.border), 0.55);
    g.beginPath();
    g.moveTo(x, midY);
    g.lineTo(x + 5, midY);
    g.moveTo(x + width - 5, midY);
    g.lineTo(x + width, midY);
    g.strokePath();

    const bracketLen = isCompact ? 10 : 14;
    drawTacticalCornerBrackets(
      g,
      x,
      y,
      width,
      height,
      hexToInt(VISOR_PALETTE.cyan),
      bracketLen
    );
  }

  private renderBottomVisorBar(
    cd: CooldownsTickPayload,
    arenaRect: LayoutRect,
    bottomBarH: number,
    isCompact: boolean
  ): void {
    const g = this.hudGraphics;
    const barX = Math.round(arenaRect.x);
    const barY = Math.round(arenaRect.y + arenaRect.height - bottomBarH);
    const barW = Math.round(arenaRect.width);

    g.fillStyle(PIXEL_PALETTE.panelBgDeep, 0.96);
    g.fillRect(barX, barY, barW, bottomBarH);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(barX, barY, barW, 2);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 1);
    g.fillRect(barX, barY + 2, barW, 1);

    if (isCompact) {
      this.renderMobileBottomBar(cd, barX, barY, barW, bottomBarH);
      return;
    }

    this.renderDesktopBottomBar(cd, barX, barY, barW, bottomBarH);
  }

  private renderDesktopBottomBar(
    cd: CooldownsTickPayload,
    barX: number,
    barY: number,
    barW: number,
    barH: number
  ): void {
    const padX = 10;
    const gap = 8;
    const vitalsW = Math.max(182, Math.min(234, Math.floor(barW * 0.34)));
    const vitalsH = barH - 12;
    const vitalsY = barY + 6;

    this.renderVitalsPanel(cd, barX + padX, vitalsY, vitalsW, vitalsH, 10, false);

    const actionsX = barX + padX + vitalsW + 10;
    const actionsW = Math.max(240, barX + barW - padX - actionsX);
    const fleetW = Math.max(92, Math.min(118, Math.floor(actionsW * 0.25)));
    const mainBtnW = Math.max(MIN_TOUCH_TARGET_PX, Math.floor((actionsW - fleetW - gap * 2) / 2));
    const btnH = Math.max(DESKTOP_ACTION_BTN_HEIGHT, MIN_TOUCH_TARGET_PX);
    const btnY = barY + Math.floor((barH - btnH) / 2);

    this.placeTouchButton(this.capsuleBtns.deflector, actionsX, btnY, mainBtnW, btnH, true);
    this.placeTouchButton(
      this.capsuleBtns.nova,
      actionsX + mainBtnW + gap,
      btnY,
      mainBtnW,
      btnH,
      true
    );
    this.placeTouchButton(
      this.capsuleBtns.flota,
      actionsX + (mainBtnW + gap) * 2,
      btnY,
      Math.max(MIN_TOUCH_TARGET_PX, actionsW - (mainBtnW + gap) * 2),
      btnH,
      true
    );

    this.drawDeflectorButton(cd, false);
    this.drawNovaButton(cd, false);
    this.drawFleetButton(cd);
  }

  private renderMobileBottomBar(
    cd: CooldownsTickPayload,
    barX: number,
    barY: number,
    barW: number,
    barH: number
  ): void {
    const padX = 8;
    const gap = 6;
    const innerW = Math.max(200, barW - padX * 2);
    const vitalsW = Math.max(106, Math.min(156, Math.floor(innerW * 0.35)));
    const actionW = Math.max(MIN_TOUCH_TARGET_PX, Math.floor((innerW - vitalsW - gap * 2) / 2));
    const btnH = Math.max(MOBILE_ACTION_BTN_HEIGHT, MIN_TOUCH_TARGET_PX);
    const btnY = barY + Math.floor((barH - btnH) / 2);

    const deflX = barX + padX;
    const vitalsX = deflX + actionW + gap;
    const novaX = vitalsX + vitalsW + gap;
    const novaW = Math.max(MIN_TOUCH_TARGET_PX, barX + barW - padX - novaX);

    this.placeTouchButton(this.capsuleBtns.deflector, deflX, btnY, actionW, btnH, true);
    this.renderVitalsPanel(cd, vitalsX, btnY, vitalsW, btnH, 6, true);
    this.placeTouchButton(this.capsuleBtns.nova, novaX, btnY, novaW, btnH, true);
    this.placeTouchButton(this.capsuleBtns.flota, 0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX, false);

    this.drawDeflectorButton(cd, true);
    this.drawNovaButton(cd, true);
  }

  private renderVitalsPanel(
    cd: CooldownsTickPayload,
    x: number,
    y: number,
    w: number,
    h: number,
    segments: number,
    compact: boolean
  ): void {
    const g = this.hudGraphics;
    const hullPct = Math.max(0, Math.min(1, cd.cascoActual / Math.max(1, cd.cascoMax)));
    const shieldPct = Math.max(0, Math.min(1, cd.escudoActual / Math.max(1, cd.escudoMax)));
    const hullCritical = hullPct < 0.35;
    const shieldCritical = cd.escudoMax > 0 && shieldPct < 0.25;

    const hullColorHex = hullCritical ? VISOR_PALETTE.crimson : VISOR_PALETTE.emerald;
    const shieldColorHex = shieldCritical ? VISOR_PALETTE.crimson : VISOR_PALETTE.cyan;

    drawPixelPanel(g, x, y, w, h, {
      fill: PIXEL_PALETTE.panelBg,
      bevelTop: hullCritical ? hexToInt(VISOR_PALETTE.crimson) : PIXEL_PALETTE.bevelLight,
      accentColor: hullCritical ? hexToInt(VISOR_PALETTE.crimson) : undefined,
      rivets: !compact,
    });

    setTextCached(this.texts.hullLabel, 'CASCO', hullColorHex);
    setTextCached(this.texts.hullValue, `${Math.round(hullPct * 100)}%`, hullColorHex);
    setTextCached(this.texts.shieldLabel, 'ESCUDO', shieldColorHex);
    setTextCached(this.texts.shieldValue, `${Math.round(shieldPct * 100)}%`, shieldColorHex);

    const pad = compact ? 6 : 8;
    const labelW = 44;
    const valW = 34;
    const meterX = x + pad + labelW;
    const meterW = Math.max(40, w - pad * 2 - labelW - valW);

    const rows = [
      {
        labelObj: this.texts.hullLabel,
        valObj: this.texts.hullValue,
        pct: hullPct,
        colorHex: hullColorHex,
        rowY: y + Math.round(h * 0.28),
      },
      {
        labelObj: this.texts.shieldLabel,
        valObj: this.texts.shieldValue,
        pct: shieldPct,
        colorHex: shieldColorHex,
        rowY: y + Math.round(h * 0.72),
      },
    ];

    for (const row of rows) {
      const barY = compact ? row.rowY + 2 : row.rowY - 4;
      const barX = compact ? x + pad : meterX;
      const barWidth = compact ? w - pad * 2 : meterW;
      const barHeight = compact ? 5 : 8;
      const textY = compact ? row.rowY - 6 : row.rowY;

      row.labelObj.setPosition(x + pad, textY);
      row.valObj.setPosition(x + w - pad, textY);
      this.drawSegmentedBar(
        g,
        barX,
        barY,
        barWidth,
        barHeight,
        row.pct,
        hexToInt(row.colorHex),
        segments
      );
    }
  }

  private drawDeflectorButton(cd: CooldownsTickPayload, compact: boolean): void {
    const deflReady = cd.deflectorCooldown <= 0;
    const deflPct = deflReady
      ? 1
      : Math.max(0, 1 - cd.deflectorCooldown / Math.max(0.01, cd.deflectorMaxCooldown));

    this.drawTouchButton(
      this.capsuleBtns.deflector,
      'DEFLECTOR',
      deflReady ? 0x0a2136 : hexToInt(VISOR_PALETTE.bgPanel),
      hexToInt(deflReady ? VISOR_PALETTE.cyan : VISOR_PALETTE.border),
      deflReady ? PALETTE.textPrimary : PALETTE.textSecondary,
      deflReady,
      {
        subLabel: deflReady
          ? compact
            ? 'LISTO'
            : '[SPC] LISTO'
          : `${cd.deflectorCooldown.toFixed(1)}s`,
        subColor: deflReady ? VISOR_PALETTE.cyan : PALETTE.textSecondary,
        fillPct: deflPct,
        iconKey: 'icon-deflector',
        dotColor: deflReady ? hexToInt(VISOR_PALETTE.cyan) : undefined,
      }
    );
  }

  private drawNovaButton(cd: CooldownsTickPayload, compact: boolean): void {
    const novaReady = cd.novaCharge >= 100;
    const novaPct = Math.max(0, Math.min(1, cd.novaCharge / 100));

    this.drawTouchButton(
      this.capsuleBtns.nova,
      'NOVA',
      novaReady ? 0x261a08 : hexToInt(VISOR_PALETTE.bgPanel),
      hexToInt(novaReady ? VISOR_PALETTE.amber : VISOR_PALETTE.border),
      novaReady ? VISOR_PALETTE.amber : PALETTE.textSecondary,
      novaReady,
      {
        subLabel: novaReady
          ? compact
            ? '¡LISTA!'
            : '[R] ¡LISTA!'
          : compact
            ? `${Math.floor(cd.novaCharge)}%`
            : `[R] ${Math.floor(cd.novaCharge)}%`,
        subColor: novaReady ? PALETTE.mineralGold : PALETTE.textSecondary,
        fillPct: novaPct,
        iconKey: 'icon-nova',
        dotColor: novaReady ? hexToInt(VISOR_PALETTE.amber) : undefined,
      }
    );
  }

  private drawFleetButton(cd: CooldownsTickPayload): void {
    const formDef = FLEET_FORMATIONS.find((f) => f.key === cd.fleetFormation) ?? FLEET_FORMATIONS[0];
    this.drawTouchButton(
      this.capsuleBtns.flota,
      'FLOTA [F]',
      hexToInt(VISOR_PALETTE.bgPanel),
      hexToInt(formDef.color),
      PALETTE.textPrimary,
      true,
      {
        subLabel: formDef.nombre.toUpperCase(),
        subColor: formDef.color,
        iconKey: fleetFormationIconKey(cd.fleetFormation),
        dotColor: hexToInt(formDef.color),
      }
    );
  }

  private renderVisorOverlays(
    res: ResourcesChangedPayload,
    bossState: BossUpdatedPayload,
    cd: CooldownsTickPayload,
    visorRect: LayoutRect,
    isCompact: boolean
  ): void {
    const centerX = visorRect.x + visorRect.width / 2;
    const innerTopY = visorRect.y + 8;
    const maxBannerW = Math.max(180, Math.min(320, visorRect.width - 28));

    const afterEventY = this.renderEventBanner(bossState, centerX, innerTopY, maxBannerW);
    this.renderTacticalStatusPills(cd, visorRect, afterEventY, isCompact);

    const trackerTopY = this.renderPinnedTracker(res, visorRect, isCompact);
    const alertBottomY = Math.min(visorRect.y + visorRect.height - 8, trackerTopY - 6);
    this.renderAlertBanner(
      cd.alertaTexto ?? bossState.alertaTexto,
      centerX,
      alertBottomY,
      visorRect.width
    );
  }

  private renderEventBanner(
    bossState: BossUpdatedPayload,
    centerX: number,
    topY: number,
    maxW: number
  ): number {
    const activeEvent = bossState.activeEvent;
    const evDef = activeEvent
      ? RANDOM_EVENT_DEFINITIONS.find((d) => d.key === activeEvent.key)
      : undefined;

    if (!activeEvent || !evDef) {
      this.texts.eventTitle.setVisible(false);
      this.texts.eventTimer.setVisible(false);
      return topY;
    }

    const bannerW = Math.round(maxW);
    const bannerX = Math.round(centerX - bannerW / 2);
    const pct = Math.max(0, Math.min(1, activeEvent.remainingSec / Math.max(0.01, activeEvent.durationSec)));
    const colorInt = hexToInt(evDef.color);

    drawPixelPanel(this.hudGraphics, bannerX, topY, bannerW, 30, {
      fill: PIXEL_PALETTE.panelBgDeep,
      fillAlpha: 0.94,
      bevelTop: colorInt,
    });
    drawTacticalCornerBrackets(this.hudGraphics, bannerX, topY, bannerW, 30, colorInt, 6);

    setTextCached(this.texts.eventTitle, evDef.nombre, evDef.color);
    this.texts.eventTitle.setPosition(bannerX + 10, Math.round(topY + 5));

    setTextCached(this.texts.eventTimer, `${Math.ceil(activeEvent.remainingSec)}s`, PALETTE.textPrimary);
    this.texts.eventTimer.setPosition(bannerX + bannerW - 10, Math.round(topY + 5));

    this.drawMiniBar(this.hudGraphics, bannerX + 10, topY + 20, bannerW - 20, 4, pct, colorInt);
    return topY + 36;
  }

  private renderTacticalStatusPills(
    cd: CooldownsTickPayload,
    visorRect: LayoutRect,
    topY: number,
    isCompact: boolean
  ): void {
    const showAim = cd.lockedTargetId !== null;
    const showCombo = cd.orbCombo >= 2 && cd.orbComboTimer > 0;
    const showOverdrive = cd.sobrecargaRestanteSeg > 0;

    if (!showAim) this.texts.aimStatus.setVisible(false);
    if (!showCombo) this.texts.combo.setVisible(false);
    if (!showOverdrive) this.texts.overdrive.setVisible(false);
    if (!showAim && !showCombo && !showOverdrive) return;

    const pillH = 20;
    const rightX = visorRect.x + visorRect.width - 10;
    let cursorY = isCompact ? topY : visorRect.y + 8;

    const drawPill = (
      textObj: Phaser.GameObjects.Text,
      label: string,
      accentHex: string,
      pillW: number
    ) => {
      const px = Math.round(rightX - pillW);
      const py = Math.round(cursorY);
      const accentInt = hexToInt(accentHex);
      drawPixelPanel(this.hudGraphics, px, py, pillW, pillH, {
        fill: PIXEL_PALETTE.panelBgDeep,
        fillAlpha: 0.92,
        bevelTop: accentInt,
        accentColor: accentInt,
      });
      setTextCached(textObj, label, accentHex);
      textObj.setPosition(Math.round(px + pillW / 2), Math.round(py + pillH / 2));
      cursorY += pillH + 4;
    };

    if (showAim) {
      drawPill(this.texts.aimStatus, 'OBJ. FIJADO', VISOR_PALETTE.cyan, 108);
    }
    if (showCombo) {
      drawPill(this.texts.combo, `RACHA ×${cd.orbCombo}`, VISOR_PALETTE.purple, 96);
    }
    if (showOverdrive) {
      drawPill(
        this.texts.overdrive,
        `SOBREC. ${Math.ceil(cd.sobrecargaRestanteSeg)}s`,
        VISOR_PALETTE.amber,
        108
      );
    }
  }

  private renderPinnedTracker(
    res: ResourcesChangedPayload,
    visorRect: LayoutRect,
    isCompact: boolean
  ): number {
    for (const slot of this.mineralSlots) {
      slot.icon.setVisible(false);
      slot.text.setVisible(false);
    }

    const pinnedNode = res.pinnedSkillNode ? SKILL_TREE_NODES_MAP[res.pinnedSkillNode] : undefined;
    const activeContract = res.contratoActivo;
    if ((!pinnedNode && !activeContract) || (isCompact && visorRect.height < 220)) {
      this.pinIcon?.setVisible(false);
      this.texts.trackerHeader.setVisible(false);
      this.texts.trackerTitle.setVisible(false);
      this.texts.trackerProgress.setVisible(false);
      return visorRect.y + visorRect.height;
    }

    const trackerH = 54;
    const trackerW = Math.round(Math.min(220, Math.max(166, visorRect.width - 20)));
    const trackerX = Math.round(visorRect.x + 10);
    const trackerY = Math.round(visorRect.y + visorRect.height - trackerH - 8);

    drawPixelPanel(this.hudGraphics, trackerX, trackerY, trackerW, trackerH, {
      fill: PIXEL_PALETTE.panelBgDeep,
      fillAlpha: 0.92,
      bevelTop: PIXEL_PALETTE.bevelLight,
    });

    if (pinnedNode) {
      return this.renderPinnedSkillNode(res, pinnedNode, trackerX, trackerY, trackerW, trackerH);
    }

    this.pinIcon?.setVisible(false);
    return this.renderPinnedContract(res, trackerX, trackerY, trackerW, trackerH);
  }

  private renderPinnedSkillNode(
    res: ResourcesChangedPayload,
    node: (typeof SKILL_TREE_NODES_MAP)[keyof typeof SKILL_TREE_NODES_MAP],
    x: number,
    y: number,
    w: number,
    h: number
  ): number {
    const prereqMet = !node.requires || res.skillNodes[node.requires];
    const mineralEntries = Object.entries(node.mineralCosts) as [MineralId, number][];
    const hasMinerals = mineralEntries.every(([id, req]) => (res.minerales[id] ?? 0) >= req);
    const ready = prereqMet && hasMinerals && res.creditos >= node.creditCost;

    drawTacticalCornerBrackets(
      this.hudGraphics,
      x,
      y,
      w,
      h,
      hexToInt(ready ? VISOR_PALETTE.emerald : node.color),
      6
    );

    setTextCached(this.texts.trackerHeader, 'NODO FIJADO', node.color);
    if (this.pinIcon) {
      this.pinIcon.setPosition(x + 14, y + 10).setVisible(true);
      this.texts.trackerHeader.setPosition(x + 23, y + 4);
    } else {
      this.texts.trackerHeader.setPosition(x + 8, y + 4);
    }

    setTextCached(
      this.texts.trackerProgress,
      ready ? 'LISTO ✓' : `${formatCredits(res.creditos)}/${formatCredits(node.creditCost)}`,
      ready ? VISOR_PALETTE.emerald : PALETTE.mineralGold
    );
    this.texts.trackerProgress.setPosition(x + w - 8, y + 4);

    setTextCached(this.texts.trackerTitle, node.nombre, PALETTE.textPrimary);
    this.texts.trackerTitle.setPosition(x + 8, y + 17);

    this.renderMineralChipRow(
      mineralEntries.slice(0, MAX_MINERAL_SLOTS).map(([id, req]) => ({
        id,
        label: `${res.minerales[id] ?? 0}/${req}`,
        ok: (res.minerales[id] ?? 0) >= req,
      })),
      x + 8,
      y + 41
    );

    return y;
  }

  private renderPinnedContract(
    res: ResourcesChangedPayload,
    x: number,
    y: number,
    w: number,
    h: number
  ): number {
    const contract = res.contratoActivo!;
    const done = contract.progreso >= contract.meta;
    const accentHex = done ? VISOR_PALETTE.emerald : VISOR_PALETTE.cyan;
    drawTacticalCornerBrackets(this.hudGraphics, x, y, w, h, hexToInt(accentHex), 6);

    setTextCached(this.texts.trackerHeader, 'CONTRATO', VISOR_PALETTE.cyan);
    this.texts.trackerHeader.setPosition(x + 8, y + 4);

    setTextCached(
      this.texts.trackerProgress,
      `${formatInt(contract.progreso)}/${formatInt(contract.meta)}`,
      accentHex
    );
    this.texts.trackerProgress.setPosition(x + w - 8, y + 4);

    setTextCached(this.texts.trackerTitle, contract.titulo, PALETTE.textPrimary);
    this.texts.trackerTitle.setPosition(x + 8, y + 17);

    const pct = Math.max(0, Math.min(1, contract.progreso / Math.max(1, contract.meta)));
    this.drawMiniBar(this.hudGraphics, x + 8, y + 32, w - 16, 3, pct, hexToInt(accentHex));

    if (contract.recompensaMineralId) {
      this.renderMineralChipRow(
        [
          {
            id: contract.recompensaMineralId,
            label: `+${contract.recompensaMineralCantidad ?? 1} · +${formatCredits(contract.recompensaCreditos)}`,
            ok: true,
          },
        ],
        x + 8,
        y + 44
      );
    }

    return y;
  }

  private renderMineralChipRow(
    chips: ReadonlyArray<{ id: MineralId; label: string; ok: boolean }>,
    startX: number,
    centerY: number
  ): void {
    let cursorX = startX;
    for (let i = 0; i < Math.min(chips.length, this.mineralSlots.length); i++) {
      const chip = chips[i];
      const slot = this.mineralSlots[i];
      const texKey = mineralTextureKey(chip.id);
      if (this.scene.textures.exists(texKey)) {
        slot.icon.setTexture(texKey).setPosition(cursorX + 7, centerY).setVisible(true);
        cursorX += 17;
      }
      setTextCached(
        slot.text,
        chip.label,
        chip.ok ? VISOR_PALETTE.emerald : PALETTE.textSecondary
      );
      slot.text.setPosition(cursorX, centerY);
      cursorX += slot.text.width + 10;
    }
  }

  private renderAlertBanner(
    alertaTexto: string | null,
    centerX: number,
    anchorBottomY: number,
    visorWidth: number
  ): void {
    if (!alertaTexto) {
      this.texts.alert.setVisible(false);
      return;
    }

    const alertW = Math.round(Math.max(190, Math.min(420, visorWidth - 24)));
    const alertX = Math.round(centerX - alertW / 2);
    const alertY = Math.round(anchorBottomY - 28);
    const g = this.hudGraphics;

    drawPixelPanel(g, alertX, alertY, alertW, 26, {
      fill: PIXEL_PALETTE.panelBgDeep,
      fillAlpha: 0.94,
      bevelTop: hexToInt(VISOR_PALETTE.amber),
      bevelBottom: hexToInt(VISOR_PALETTE.amber),
      accentColor: hexToInt(VISOR_PALETTE.amber),
    });

    setTextCached(this.texts.alert, alertaTexto, VISOR_PALETTE.amber);
    this.texts.alert.setPosition(Math.round(centerX), Math.round(alertY + 13));
  }

  private runEngineAction(action: (engine: SpaceGameEngine) => void): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
    action(engine);
    hudEvents.emitImmediate(engine);
    sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
  }

  private onToggleAudioMixer(): void {
    spaceAudio.unlockFromUserGesture();
    const opening = !this.mixerPopover.isOpen();
    if (opening && this.layout.mode === 'portrait' && this.layout.portraitDrawerExpanded) {
      hudEvents.setPortraitDrawerExpanded(false);
    }
    this.mixerPopover.toggle();
    spaceAudio.playUiClick();
    this.redrawAll();
  }

  private onToggleGlobalMute(): void {
    spaceAudio.unlockFromUserGesture();
    if (sceneBridge.getEngine()) {
      this.runEngineAction((engine) => engine.toggleMute());
      return;
    }
    spaceAudio.setMuted(!spaceAudio.isMuted());
    this.redrawAll();
  }

  private onTogglePause(): void {
    spaceAudio.unlockFromUserGesture();
    const screen = sceneBridge.getScreen();
    if (screen === 'PLAYING') {
      sceneBridge.setActiveModal('PAUSE');
      sceneBridge.setScreen('PAUSED');
    } else if (screen === 'PAUSED') {
      sceneBridge.setActiveModal(null);
      sceneBridge.setScreen('PLAYING');
    }
    const engine = sceneBridge.getEngine();
    if (engine) hudEvents.emitImmediate(engine);
  }

  private onToggleDrawer(): void {
    spaceAudio.unlockFromUserGesture();
    hudEvents.toggleDrawerOpen();
  }

  private onTriggerDeflector(): void {
    this.runEngineAction((engine) => engine.triggerDeflectorPulse());
  }

  private onActivateNova(): void {
    this.runEngineAction((engine) => engine.activarNovaOrbital());
  }

  private onCycleFleet(): void {
    this.runEngineAction((engine) => engine.ciclarFormacionFlota());
  }

  private drawMiniBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    fillColor: number
  ): void {
    drawPixelBar(g, x, y, w, h, ratio, fillColor, { frameWidth: 1 });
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
    drawPixelBar(g, x, y, w, h, pct, fillColor, {
      segments,
      segmentGap: 2,
      frameWidth: h >= 8 ? 2 : 1,
    });
  }
}

function truncateLabel(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value;
  return `${value.slice(0, Math.max(1, maxChars - 1))}…`;
}
