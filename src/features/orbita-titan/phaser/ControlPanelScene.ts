import Phaser from 'phaser';
import { formatInt, getMineralSellValue } from '../game/formulas';
import {
  MINERAL_LIST,
  PALETTE,
  PLANETS,
  type GameScreen,
  type HudSnapshot,
  type PlanetId,
} from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import { drawTacticalCornerBrackets } from './AudioMixerPopover';
import type { ControlTab } from './InputRouter';
import { ScrollContainer } from './ScrollContainer';
import { hudEvents } from './hudEvents';
import { MIN_TOUCH_TARGET_PX, type GameLayout } from './layout';
import {
  PIXEL_PALETTE,
  drawPixelButton,
  drawPixelPanel,
  makePixelTextStyle,
} from './pixelUi';
import { sceneBridge } from './sceneBridge';
import { CargoTab } from './tabs/CargoTab';
import { FleetTab, StatsTab } from './tabs/FleetAndStatsTabs';
import { SectorsTab } from './tabs/SectorsTab';
import { SkillsTab } from './tabs/SkillsTab';
import { UpgradesTab } from './tabs/UpgradesAndTechTabs';
import type { PanelTabView, TabMountOptions } from './tabs/tabPrimitives';

interface TabButtonRefs {
  readonly key: ControlTab;
  readonly title: string;
  readonly shortTitle: string;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
}

interface FooterButtonRefs {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  enabled: boolean;
  onClick: () => void;
}

interface FooterButtonStyle {
  readonly label: string;
  readonly fillColor: number;
  readonly borderColor: number;
  readonly textColor: string;
  readonly enabled: boolean;
  readonly accentBarColor?: number;
  readonly onClick: () => void;
}

const CONSOLE_PALETTE = {
  bgDeep: '#070b14',
  bgPanel: '#0d1526',
  bgTabInactive: '#091120',
  border: '#1e2d4a',
  cyan: '#38bdf8',
  amber: '#f59e0b',
  emerald: '#10b981',
  purple: '#a855f7',
  crimson: '#ef4444',
  textMuted: '#64748b',
  textSecondary: '#8B9BB4',
} as const;

const DESKTOP_HEADER_HEIGHT_PX = 40;
const PORTRAIT_HANDLE_HEIGHT_PX = MIN_TOUCH_TARGET_PX;
const TAB_BAR_HEIGHT_PX = 48;
const FOOTER_BAR_HEIGHT_PX = 56;
const CHASSIS_INSET_PX = 4;

const TAB_SPECS: ReadonlyArray<{ key: ControlTab; title: string; shortTitle: string }> = [
  { key: 'upgrades', title: 'Mejoras', shortTitle: 'Mej.' },
  { key: 'skills', title: 'Árbol', shortTitle: 'Árbol' },
  { key: 'cargo', title: 'Carga', shortTitle: 'Carga' },
  { key: 'sectors', title: 'Sectores', shortTitle: 'Sect.' },
  { key: 'fleet', title: 'Flota', shortTitle: 'Flota' },
  { key: 'stats', title: 'Stats', shortTitle: 'Stats' },
];

function formatSectorCode(sectorId: PlanetId): string {
  return `S${String(sectorId).padStart(2, '0')}`;
}

export class ControlPanelScene extends Phaser.Scene {
  private bgGraphics: Phaser.GameObjects.Graphics | null = null;
  private bgBlockerZone: Phaser.GameObjects.Zone | null = null;
  private chassisFrameGraphics: Phaser.GameObjects.Graphics | null = null;

  private headerContainer: Phaser.GameObjects.Container | null = null;
  private headerBg: Phaser.GameObjects.Graphics | null = null;
  private headerZone: Phaser.GameObjects.Zone | null = null;
  private headerTitleText: Phaser.GameObjects.Text | null = null;
  private headerStatusText: Phaser.GameObjects.Text | null = null;
  private headerChevronText: Phaser.GameObjects.Text | null = null;
  private headerHovered = false;

  private scrollContainer: ScrollContainer | null = null;
  private tabBarContainer: Phaser.GameObjects.Container | null = null;
  private tabBarBg: Phaser.GameObjects.Graphics | null = null;
  private tabBarBlocker: Phaser.GameObjects.Zone | null = null;
  private tabButtons: TabButtonRefs[] = [];
  private tabs: Partial<Record<ControlTab, PanelTabView>> = {};

  private footerContainer: Phaser.GameObjects.Container | null = null;
  private footerBg: Phaser.GameObjects.Graphics | null = null;
  private footerBlocker: Phaser.GameObjects.Zone | null = null;
  private footerSellBtn: FooterButtonRefs | null = null;
  private footerSectorBtn: FooterButtonRefs | null = null;
  private footerHeight = FOOTER_BAR_HEIGHT_PX;

  private activeTab: ControlTab = 'upgrades';
  private effectiveLayout: GameLayout = hudEvents.computeEffectiveLayout(sceneBridge.getLayout());
  private lastSnapshot: HudSnapshot | null = null;

  private unsubLayout: (() => void) | null = null;
  private unsubDrawer: (() => void) | null = null;
  private unsubTab: (() => void) | null = null;
  private unsubSnapshot: (() => void) | null = null;
  private unsubScreen: (() => void) | null = null;

  constructor() {
    super('control-panel');
  }

  create(): void {
    this.activeTab = sceneBridge.getActiveTab();
    this.effectiveLayout = hudEvents.computeEffectiveLayout(sceneBridge.getLayout());
    this.lastSnapshot = null;
    this.headerHovered = false;
    this.footerHeight = FOOTER_BAR_HEIGHT_PX;

    this.bgGraphics = this.add.graphics();
    this.bgBlockerZone = this.add.zone(0, 0, 300, 300).setOrigin(0).setInteractive();

    this.scrollContainer = new ScrollContainer(this);

    const tabOptions: TabMountOptions = {
      canAcceptClick: (x, y) => this.canAcceptScrollClick(x, y),
      onEngineMutated: () => this.emitSnapshot(),
      onContentHeightChanged: (height) => this.scrollContainer?.setContentHeight(height),
    };

    const content = this.scrollContainer.getContentContainer();
    this.tabs = {
      upgrades: new UpgradesTab(this, content, tabOptions),
      skills: new SkillsTab(this, content, tabOptions),
      cargo: new CargoTab(this, content, tabOptions),
      sectors: new SectorsTab(this, content, tabOptions),
      fleet: new FleetTab(this, content, tabOptions),
      stats: new StatsTab(this, content, tabOptions),
    };

    this.createConsoleHeader();
    this.createTabBar();
    this.createFooterBar();
    this.chassisFrameGraphics = this.add.graphics();

    this.unsubLayout = sceneBridge.on('layout:changed', ({ layout }) => {
      this.applyLayout(layout);
    });
    this.unsubDrawer = hudEvents.on('drawer:changed', () => {
      this.applyLayout(sceneBridge.getLayout());
    });
    this.unsubTab = sceneBridge.on('tab:changed', ({ tab }) => {
      this.switchTab(tab);
    });
    this.unsubSnapshot = sceneBridge.on('snapshot:updated', ({ snapshot }) => {
      this.applySnapshot(snapshot);
    });
    this.unsubScreen = sceneBridge.on('screen:changed', ({ screen }) => {
      this.handleScreenChange(screen);
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup);

    this.switchTab(this.activeTab);
    this.applyLayout(sceneBridge.getLayout());

    const engine = sceneBridge.getEngine();
    if (engine) {
      hudEvents.emitImmediate(engine);
      this.applySnapshot(engine.getSnapshot());
    }
    this.handleScreenChange(sceneBridge.getScreen());
  }

  private createConsoleHeader(): void {
    const container = this.add.container(0, 0);
    const bg = this.add.graphics();
    const zone = this.add
      .zone(0, 0, 300, PORTRAIT_HANDLE_HEIGHT_PX)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });

    const titleText = this.add
      .text(
        0,
        0,
        'CONSOLA DE NAVEGACIÓN',
        makePixelTextStyle(11, PALETTE.textPrimary, { variant: 'display', shadowOffset: 2 })
      )
      .setOrigin(0, 0.5);

    const statusText = this.add
      .text(0, 0, '', makePixelTextStyle(10, CONSOLE_PALETTE.cyan))
      .setOrigin(1, 0.5);

    const chevronText = this.add
      .text(0, 0, '▲', makePixelTextStyle(11, CONSOLE_PALETTE.cyan))
      .setOrigin(0.5);

    container.add([bg, zone, titleText, statusText, chevronText]);

    zone.on('pointerover', () => {
      if (this.effectiveLayout.mode !== 'portrait') return;
      this.headerHovered = true;
      this.renderConsoleHeader();
    });
    zone.on('pointerout', () => {
      this.headerHovered = false;
      this.renderConsoleHeader();
    });
    zone.on('pointerup', () => {
      if (this.effectiveLayout.mode !== 'portrait' || !this.effectiveLayout.panelRect) return;
      hudEvents.togglePortraitDrawerExpanded();
    });

    this.headerContainer = container;
    this.headerBg = bg;
    this.headerZone = zone;
    this.headerTitleText = titleText;
    this.headerStatusText = statusText;
    this.headerChevronText = chevronText;
  }

  private createTabBar(): void {
    const container = this.add.container(0, 0);
    const bg = this.add.graphics();
    const blocker = this.add.zone(0, 0, 300, TAB_BAR_HEIGHT_PX).setOrigin(0).setInteractive();
    container.add([bg, blocker]);

    this.tabBarContainer = container;
    this.tabBarBg = bg;
    this.tabBarBlocker = blocker;
    this.tabButtons = [];

    for (const spec of TAB_SPECS) {
      const btnBg = this.add.graphics();
      const label = this.add
        .text(0, 0, spec.title, makePixelTextStyle(11, CONSOLE_PALETTE.textSecondary))
        .setOrigin(0.5);
      const zone = this.add
        .zone(0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });

      container.add([btnBg, zone, label]);

      const ref: TabButtonRefs = {
        key: spec.key,
        title: spec.title,
        shortTitle: spec.shortTitle,
        bg: btnBg,
        zone,
        label,
        x: 0,
        y: 2,
        w: MIN_TOUCH_TARGET_PX,
        h: MIN_TOUCH_TARGET_PX,
        hovered: false,
      };

      zone.on('pointerover', () => {
        ref.hovered = true;
        this.redrawTabButtons();
      });
      zone.on('pointerout', () => {
        ref.hovered = false;
        this.redrawTabButtons();
      });
      zone.on('pointerup', () => {
        sceneBridge.setActiveTab(spec.key);
      });

      this.tabButtons.push(ref);
    }
  }

  private createFooterBar(): void {
    const container = this.add.container(0, 0);
    const bg = this.add.graphics();
    const blocker = this.add.zone(0, 0, 300, FOOTER_BAR_HEIGHT_PX).setOrigin(0).setInteractive();
    container.add([bg, blocker]);

    this.footerContainer = container;
    this.footerBg = bg;
    this.footerBlocker = blocker;
    this.footerSellBtn = this.createFooterButton(container, 'SIN CARGA');
    this.footerSectorBtn = this.createFooterButton(container, 'SECTORES >');
  }

  private createFooterButton(
    parent: Phaser.GameObjects.Container,
    initialLabel: string
  ): FooterButtonRefs {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, initialLabel, makePixelTextStyle(11, PALETTE.textPrimary, { variant: 'display' }))
      .setOrigin(0.5);
    const zone = this.add
      .zone(0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });

    parent.add([bg, zone, label]);

    const btn: FooterButtonRefs = {
      bg,
      zone,
      label,
      x: 0,
      y: 0,
      w: MIN_TOUCH_TARGET_PX,
      h: MIN_TOUCH_TARGET_PX,
      hovered: false,
      enabled: true,
      onClick: () => undefined,
    };

    zone.on('pointerover', () => {
      btn.hovered = true;
      this.renderFooterBar();
    });
    zone.on('pointerout', () => {
      btn.hovered = false;
      this.renderFooterBar();
    });
    zone.on('pointerup', () => {
      if (!btn.enabled) return;
      btn.onClick();
    });

    return btn;
  }

  private canAcceptScrollClick(x: number, y: number): boolean {
    if (sceneBridge.getScreen() === 'TITLE') return false;
    if (this.effectiveLayout.panelRect === null) return false;
    if (sceneBridge.getActiveModal() !== null || sceneBridge.getTalentDraft() !== null) {
      return false;
    }
    return this.scrollContainer?.canAcceptClick(x, y) ?? false;
  }

  private emitSnapshot(): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
    hudEvents.emitImmediate(engine);
    sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
  }

  private handleScreenChange(screen: GameScreen): void {
    if (screen === 'TITLE') {
      this.setPanelVisibility(false);
      this.scene.stop();
      return;
    }
    this.applyLayout(sceneBridge.getLayout());
  }

  private setZoneEnabled(zone: Phaser.GameObjects.Zone | null, enabled: boolean): void {
    if (zone?.input) {
      zone.input.enabled = enabled;
    }
  }

  private setPanelVisibility(visible: boolean): void {
    this.bgGraphics?.setVisible(visible);
    this.bgBlockerZone?.setVisible(visible);
    this.setZoneEnabled(this.bgBlockerZone, visible);
    this.chassisFrameGraphics?.setVisible(visible);

    this.headerContainer?.setVisible(visible);
    if (!visible) {
      this.setZoneEnabled(this.headerZone, false);
    }

    this.tabBarContainer?.setVisible(visible);
    this.setZoneEnabled(this.tabBarBlocker, visible);
    for (const btn of this.tabButtons) {
      this.setZoneEnabled(btn.zone, visible);
    }

    this.footerContainer?.setVisible(visible);
    this.setZoneEnabled(this.footerBlocker, visible);
    this.setZoneEnabled(this.footerSellBtn?.zone ?? null, visible);
    this.setZoneEnabled(this.footerSectorBtn?.zone ?? null, visible);

    this.scrollContainer?.setVisible(visible);
  }

  private applyLayout(baseLayout: GameLayout): void {
    const layout = hudEvents.computeEffectiveLayout(baseLayout);
    this.effectiveLayout = layout;

    if (layout.isTitle || !layout.panelRect) {
      this.setPanelVisibility(false);
      return;
    }

    this.setPanelVisibility(true);
    const { x, y, width, height } = layout.panelRect;
    this.drawPanelChassis(x, y, width, height, layout.mode);

    const headerH =
      layout.mode === 'landscape' ? DESKTOP_HEADER_HEIGHT_PX : PORTRAIT_HANDLE_HEIGHT_PX;
    this.layoutConsoleHeader(layout, x, y, width, headerH);

    const tabBarY = y + headerH;
    this.layoutTabBar(x, tabBarY, width);

    const footerH = height >= headerH + TAB_BAR_HEIGHT_PX + FOOTER_BAR_HEIGHT_PX
      ? FOOTER_BAR_HEIGHT_PX
      : Math.max(0, height - headerH - TAB_BAR_HEIGHT_PX);
    const footerY = y + height - footerH;

    const scrollY = tabBarY + TAB_BAR_HEIGHT_PX;
    const scrollH = Math.max(0, footerY - scrollY);
    this.scrollContainer?.setVisible(scrollH > 0);
    this.scrollContainer?.setViewport({ x, y: scrollY, width, height: scrollH });

    this.layoutFooterBar(x, footerY, width, footerH);

    let activeHeight = 0;
    for (const [key, tabView] of Object.entries(this.tabs)) {
      if (!tabView) continue;
      const h = tabView.setWidth(width);
      if (key === this.activeTab) {
        activeHeight = h;
      }
    }
    this.scrollContainer?.setContentHeight(activeHeight);

    if (this.lastSnapshot) {
      this.applySnapshot(this.lastSnapshot);
    }
  }

  private drawPanelChassis(
    x: number,
    y: number,
    width: number,
    height: number,
    mode: GameLayout['mode']
  ): void {
    if (!this.bgGraphics || !this.bgBlockerZone || !this.chassisFrameGraphics) return;

    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(width);
    const ph = Math.round(height);

    drawPixelPanel(this.bgGraphics, px, py, pw, ph, {
      fill: hexToInt(CONSOLE_PALETTE.bgPanel),
      fillAlpha: 1,
      bevelTop: PIXEL_PALETTE.bevelLightStrong,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      innerBorder: hexToInt(CONSOLE_PALETTE.border),
      rivets: true,
      clear: true,
    });

    const inset = CHASSIS_INSET_PX;
    const innerW = Math.max(2, pw - inset * 2);
    const innerH = Math.max(2, ph - inset * 2);
    this.bgGraphics.lineStyle(1, hexToInt(CONSOLE_PALETTE.border), 0.72);
    this.bgGraphics.strokeRect(px + inset, py + inset, innerW, innerH);

    this.bgGraphics.fillStyle(hexToInt(CONSOLE_PALETTE.cyan), 0.4);
    if (mode === 'landscape') {
      this.bgGraphics.fillRect(px + 2, py + 16, 2, Math.max(4, ph - 32));
    } else {
      this.bgGraphics.fillRect(px + 16, py + 2, Math.max(4, pw - 32), 2);
    }

    this.bgBlockerZone.setPosition(px, py).setSize(pw, ph);

    this.chassisFrameGraphics.clear();
    if (innerW > 24 && innerH > 24) {
      drawTacticalCornerBrackets(
        this.chassisFrameGraphics,
        px + inset,
        py + inset,
        innerW,
        innerH,
        hexToInt(CONSOLE_PALETTE.cyan),
        9
      );
    }
  }

  private layoutConsoleHeader(
    layout: GameLayout,
    x: number,
    y: number,
    width: number,
    headerH: number
  ): void {
    if (!this.headerContainer || !this.headerZone) return;
    this.headerContainer.setVisible(true).setPosition(x, y);

    const isPortrait = layout.mode === 'portrait';
    this.headerZone.setPosition(0, 0).setSize(width, headerH);
    this.setZoneEnabled(this.headerZone, isPortrait);
    if (this.headerZone.input) {
      this.headerZone.input.cursor = isPortrait ? 'pointer' : 'default';
    }

    this.renderConsoleHeader();
  }

  private renderConsoleHeader(): void {
    if (
      !this.headerBg ||
      !this.headerTitleText ||
      !this.headerStatusText ||
      !this.headerChevronText
    ) {
      return;
    }

    const panelRect = this.effectiveLayout.panelRect;
    if (!panelRect) return;

    const width = panelRect.width;
    const isPortrait = this.effectiveLayout.mode === 'portrait';
    const headerH = isPortrait ? PORTRAIT_HANDLE_HEIGHT_PX : DESKTOP_HEADER_HEIGHT_PX;
    const midY = Math.round(headerH / 2);

    const g = this.headerBg;
    g.clear();
    g.fillStyle(PIXEL_PALETTE.panelHeader, 0.99);
    g.fillRect(0, 0, width, headerH);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 1);
    g.fillRect(CHASSIS_INSET_PX, 2, Math.max(4, width - CHASSIS_INSET_PX * 2), 1);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(CHASSIS_INSET_PX, headerH - 2, Math.max(4, width - CHASSIS_INSET_PX * 2), 2);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 0.9);
    g.fillRect(CHASSIS_INSET_PX, headerH - 3, Math.max(4, width - CHASSIS_INSET_PX * 2), 1);

    const ledColorHex = this.resolveConsoleLedColor();
    const ledColor = hexToInt(ledColorHex);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(13, midY - 3, 6, 6);
    g.fillStyle(ledColor, 1);
    g.fillRect(14, midY - 2, 4, 4);

    const title = isPortrait && width < 420 ? 'CONSOLA NAV' : 'CONSOLA DE NAVEGACIÓN';
    setTextCached(this.headerTitleText, title, PALETTE.textPrimary);
    this.headerTitleText.setPosition(26, midY);

    if (isPortrait) {
      const expanded = this.effectiveLayout.portraitDrawerExpanded;
      const gripW = 28;
      const gripX = Math.round(width / 2 - gripW / 2 - 8);
      const gripColor = hexToInt(
        expanded || this.headerHovered ? CONSOLE_PALETTE.cyan : CONSOLE_PALETTE.border
      );
      g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
      g.fillRect(gripX, midY - 2, gripW, 4);
      g.fillStyle(gripColor, 1);
      g.fillRect(gripX + 1, midY - 1, gripW - 2, 2);

      this.headerChevronText.setVisible(true);
      setTextCached(
        this.headerChevronText,
        expanded ? '▼' : '▲',
        expanded || this.headerHovered ? CONSOLE_PALETTE.cyan : PALETTE.textPrimary
      );
      this.headerChevronText.setPosition(gripX + gripW + 12, midY);

      const cargoLabel = this.lastSnapshot
        ? `CARGA ${formatInt(this.computeTotalMinerals(this.lastSnapshot))}`
        : 'CARGA 0';
      setTextCached(this.headerStatusText, cargoLabel, CONSOLE_PALETTE.cyan);
      this.headerStatusText.setPosition(width - 12, midY);
      return;
    }

    this.headerChevronText.setVisible(false);
    const sectorBadge = this.lastSnapshot
      ? this.lastSnapshot.anomaliaActiva
        ? `ANOM · OL.${this.lastSnapshot.oleadaAnomalia}`
        : formatSectorCode(this.lastSnapshot.planetaActual)
      : 'S01';
    setTextCached(this.headerStatusText, sectorBadge, ledColorHex);
    this.headerStatusText.setPosition(width - 22, midY);

    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(width - 16, midY - 3, 6, 6);
    g.fillStyle(ledColor, 1);
    g.fillRect(width - 15, midY - 2, 4, 4);
  }

  private resolveConsoleLedColor(): string {
    if (!this.lastSnapshot) return CONSOLE_PALETTE.emerald;
    if (this.lastSnapshot.anomaliaActiva) return CONSOLE_PALETTE.purple;
    if (this.lastSnapshot.jefeActivo) return CONSOLE_PALETTE.crimson;
    return CONSOLE_PALETTE.emerald;
  }

  private layoutTabBar(x: number, y: number, width: number): void {
    if (!this.tabBarContainer || !this.tabBarBg || !this.tabBarBlocker) return;
    this.tabBarContainer.setPosition(x, y);
    this.tabBarBlocker.setSize(width, TAB_BAR_HEIGHT_PX);

    this.tabBarBg.clear();
    this.tabBarBg.fillStyle(PIXEL_PALETTE.panelBgDeep, 0.98);
    this.tabBarBg.fillRect(0, 0, width, TAB_BAR_HEIGHT_PX);
    this.tabBarBg.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    this.tabBarBg.fillRect(
      CHASSIS_INSET_PX,
      TAB_BAR_HEIGHT_PX - 2,
      Math.max(4, width - CHASSIS_INSET_PX * 2),
      2
    );

    const count = this.tabButtons.length;
    const padX = width >= 300 ? 8 : 2;
    const gap = width >= 300 ? 3 : 1;
    const availW = Math.max(120, width - padX * 2 - gap * Math.max(0, count - 1));
    const tabW = Math.floor(availW / Math.max(1, count));
    const tabH = MIN_TOUCH_TARGET_PX;
    const tabY = Math.round((TAB_BAR_HEIGHT_PX - tabH) / 2);

    this.tabButtons.forEach((btn, idx) => {
      const bx = padX + idx * (tabW + gap);
      const w = idx === count - 1 ? Math.max(tabW, width - padX - bx) : tabW;
      btn.x = bx;
      btn.y = tabY;
      btn.w = w;
      btn.h = tabH;
      btn.zone.setPosition(bx, tabY).setSize(w, tabH);
      btn.label.setPosition(Math.round(bx + w / 2), Math.round(tabY + tabH / 2 + 1));
    });

    this.redrawTabButtons();
  }

  private redrawTabButtons(): void {
    for (const btn of this.tabButtons) {
      const active = btn.key === this.activeTab;
      if (active) {
        drawPixelPanel(btn.bg, btn.x, btn.y, btn.w, btn.h, {
          fill: PIXEL_PALETTE.panelBgAlt,
          bevelTop: hexToInt(CONSOLE_PALETTE.cyan),
          bevelBottom: PIXEL_PALETTE.panelBgAlt,
          accentColor: hexToInt(CONSOLE_PALETTE.cyan),
          accentSide: 'top',
          clear: true,
        });
      } else {
        drawPixelPanel(btn.bg, btn.x, btn.y, btn.w, btn.h, {
          fill: hexToInt(btn.hovered ? '#131f36' : CONSOLE_PALETTE.bgTabInactive),
          bevelTop: btn.hovered ? PIXEL_PALETTE.bevelLightStrong : PIXEL_PALETTE.bevelLight,
          bevelBottom: PIXEL_PALETTE.bevelDark,
          clear: true,
        });
      }

      const labelText = btn.w < 54 ? btn.shortTitle : btn.title;
      setTextCached(
        btn.label,
        labelText,
        active ? CONSOLE_PALETTE.cyan : btn.hovered ? PALETTE.textPrimary : CONSOLE_PALETTE.textSecondary
      );
    }
  }

  private layoutFooterBar(x: number, y: number, width: number, footerH: number): void {
    if (
      !this.footerContainer ||
      !this.footerBg ||
      !this.footerBlocker ||
      !this.footerSellBtn ||
      !this.footerSectorBtn
    ) {
      return;
    }

    const visible = footerH >= MIN_TOUCH_TARGET_PX;
    this.footerHeight = footerH;
    this.footerContainer.setVisible(visible).setPosition(x, y);
    this.setZoneEnabled(this.footerBlocker, visible);
    this.setZoneEnabled(this.footerSellBtn.zone, visible);
    this.setZoneEnabled(this.footerSectorBtn.zone, visible);
    if (!visible) return;

    this.footerBlocker.setSize(width, footerH);

    const padX = 10;
    const gap = 8;
    const innerW = Math.max(120, width - padX * 2);
    const sellW = Math.max(MIN_TOUCH_TARGET_PX, Math.floor((innerW - gap) * 0.38));
    const sectorW = Math.max(MIN_TOUCH_TARGET_PX, innerW - sellW - gap);
    const btnH = MIN_TOUCH_TARGET_PX;
    const btnY = Math.round((footerH - btnH) / 2);

    this.placeFooterButton(this.footerSellBtn, padX, btnY, sellW, btnH);
    this.placeFooterButton(this.footerSectorBtn, padX + sellW + gap, btnY, sectorW, btnH);

    this.renderFooterBar();
  }

  private placeFooterButton(
    btn: FooterButtonRefs,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    btn.x = Math.round(x);
    btn.y = Math.round(y);
    btn.w = Math.max(MIN_TOUCH_TARGET_PX, Math.round(w));
    btn.h = Math.max(MIN_TOUCH_TARGET_PX, Math.round(h));
    btn.zone.setPosition(btn.x, btn.y).setSize(btn.w, btn.h);
    btn.label.setPosition(Math.round(btn.x + btn.w / 2), Math.round(btn.y + btn.h / 2));
  }

  private renderFooterBar(): void {
    if (!this.footerBg || !this.footerSellBtn || !this.footerSectorBtn) return;
    const panelRect = this.effectiveLayout.panelRect;
    if (!panelRect || !this.footerContainer?.visible) return;

    const width = panelRect.width;
    const footerH = this.footerHeight;
    const g = this.footerBg;
    g.clear();
    g.fillStyle(PIXEL_PALETTE.panelHeader, 0.99);
    g.fillRect(0, 0, width, footerH);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(CHASSIS_INSET_PX, 0, Math.max(4, width - CHASSIS_INSET_PX * 2), 2);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 1);
    g.fillRect(CHASSIS_INSET_PX, 2, Math.max(4, width - CHASSIS_INSET_PX * 2), 1);

    this.drawFooterButton(this.footerSellBtn, this.resolveFooterSellSpec(this.footerSellBtn.w));
    this.drawFooterButton(this.footerSectorBtn, this.resolveFooterSectorSpec(this.footerSectorBtn.w));
  }

  private drawFooterButton(btn: FooterButtonRefs, spec: FooterButtonStyle): void {
    btn.enabled = spec.enabled;
    btn.onClick = spec.onClick;
    if (btn.zone.input) {
      btn.zone.input.cursor = spec.enabled ? 'pointer' : 'not-allowed';
    }

    const isAmberCta = spec.fillColor === hexToInt(CONSOLE_PALETTE.amber);
    drawPixelButton(btn.bg, btn.x, btn.y, btn.w, btn.h, {
      fill: spec.fillColor,
      bevelTop: spec.enabled
        ? isAmberCta
          ? 0xfcd34d
          : spec.borderColor
        : PIXEL_PALETTE.disabledBevelTop,
      bevelBottom: spec.enabled && isAmberCta ? 0x92400e : PIXEL_PALETTE.bevelDark,
      accentColor: spec.borderColor,
      accentBarColor: spec.accentBarColor,
      enabled: spec.enabled,
      hovered: btn.hovered,
      active: spec.enabled && isAmberCta,
      clear: true,
    });

    setTextCached(btn.label, spec.label, spec.textColor);
  }

  private resolveFooterSellSpec(btnWidth: number): FooterButtonStyle {
    const sellable = this.lastSnapshot ? this.computeSellableCredits(this.lastSnapshot) : 0;
    const canSell = sellable > 0;
    const compact = btnWidth < 110;
    const label = canSell
      ? `${compact ? 'REF' : 'VENDER'} +${formatInt(sellable)}`
      : compact
        ? 'REF 0'
        : 'SIN CARGA';

    return {
      label,
      fillColor: canSell ? 0x09211b : hexToInt(CONSOLE_PALETTE.bgTabInactive),
      borderColor: canSell ? hexToInt(CONSOLE_PALETTE.emerald) : hexToInt(CONSOLE_PALETTE.border),
      textColor: canSell ? CONSOLE_PALETTE.emerald : CONSOLE_PALETTE.textMuted,
      enabled: canSell,
      onClick: () => this.sellUnprotectedMinerals(),
    };
  }

  private resolveFooterSectorSpec(btnWidth: number): FooterButtonStyle {
    const s = this.lastSnapshot;
    if (!s) {
      return {
        label: 'SECTORES >',
        fillColor: hexToInt(CONSOLE_PALETTE.bgPanel),
        borderColor: hexToInt(CONSOLE_PALETTE.border),
        textColor: CONSOLE_PALETTE.cyan,
        enabled: true,
        onClick: () => sceneBridge.setActiveTab('sectors'),
      };
    }

    if (s.anomaliaActiva) {
      return {
        label: `SALTAR ${formatSectorCode(s.planetaActual)} >`,
        fillColor: 0x1d1136,
        borderColor: hexToInt(CONSOLE_PALETTE.purple),
        textColor: '#e9d5ff',
        enabled: true,
        accentBarColor: hexToInt(CONSOLE_PALETTE.purple),
        onClick: () => this.jumpToSector(s.planetaActual),
      };
    }

    if (s.planetaActual < s.planetasDesbloqueados) {
      const nextSector = (s.planetaActual + 1) as PlanetId;
      return {
        label: `SALTAR ${formatSectorCode(nextSector)} >`,
        fillColor: hexToInt(CONSOLE_PALETTE.amber),
        borderColor: 0xfcd34d,
        textColor: CONSOLE_PALETTE.bgDeep,
        enabled: true,
        onClick: () => this.jumpToSector(nextSector),
      };
    }

    const planet = PLANETS[s.planetaActual];
    const progress = s.objetivosPorPlaneta[s.planetaActual];
    const bossReady = s.jefeActivo === null && progress >= planet.umbralJefe;
    if (bossReady) {
      return {
        label: btnWidth >= 145 ? '⚔ INVOCAR JEFE' : 'INVOCAR JEFE',
        fillColor: 0x3b0d19,
        borderColor: hexToInt(CONSOLE_PALETTE.crimson),
        textColor: '#fecaca',
        enabled: true,
        accentBarColor: hexToInt(CONSOLE_PALETTE.crimson),
        onClick: () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          engine.invocarJefe();
          this.emitSnapshot();
        },
      };
    }

    if (s.jefeActivo) {
      return {
        label: btnWidth >= 140 ? 'SECTORES · JEFE' : 'SECTORES >',
        fillColor: 0x131d33,
        borderColor: hexToInt(CONSOLE_PALETTE.crimson),
        textColor: '#fca5a5',
        enabled: true,
        onClick: () => sceneBridge.setActiveTab('sectors'),
      };
    }

    const sectorProgressLabel =
      btnWidth >= 152
        ? `SECTORES (${formatInt(progress)}/${formatInt(planet.umbralJefe)})`
        : 'SECTORES >';
    return {
      label: sectorProgressLabel,
      fillColor: 0x0e1b31,
      borderColor: hexToInt(
        this.activeTab === 'sectors' ? CONSOLE_PALETTE.cyan : CONSOLE_PALETTE.border
      ),
      textColor: CONSOLE_PALETTE.cyan,
      enabled: true,
      onClick: () => sceneBridge.setActiveTab('sectors'),
    };
  }

  private jumpToSector(planetId: PlanetId): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
    engine.selectPlanet(planetId);
    this.emitSnapshot();
  }

  private sellUnprotectedMinerals(): void {
    const engine = sceneBridge.getEngine();
    if (!engine || !this.lastSnapshot) return;
    for (const def of MINERAL_LIST) {
      if (
        !this.lastSnapshot.proteccionMinerales[def.id] &&
        this.lastSnapshot.minerales[def.id] > 0
      ) {
        engine.venderMineral(def.id);
      }
    }
    this.emitSnapshot();
  }

  private computeSellableCredits(s: HudSnapshot): number {
    const reactorLv = s.mejoras.reactorIman;
    let total = 0;
    for (const def of MINERAL_LIST) {
      const count = s.minerales[def.id] || 0;
      if (!s.proteccionMinerales[def.id] && count > 0) {
        total += count * getMineralSellValue(def.id, reactorLv, false);
      }
    }
    return total;
  }

  private computeTotalMinerals(s: HudSnapshot): number {
    let total = 0;
    for (const def of MINERAL_LIST) {
      total += s.minerales[def.id] || 0;
    }
    return total;
  }

  private switchTab(tab: ControlTab): void {
    this.activeTab = tab;
    for (const [key, tabView] of Object.entries(this.tabs)) {
      tabView?.setVisible(key === tab);
    }
    this.redrawTabButtons();
    this.renderFooterBar();
    this.scrollContainer?.scrollTo(0);

    const activeView = this.tabs[tab];
    if (activeView && this.lastSnapshot && this.effectiveLayout.panelRect !== null) {
      const contentH = activeView.update(this.lastSnapshot);
      this.scrollContainer?.setContentHeight(contentH);
    }
  }

  private applySnapshot(snapshot: HudSnapshot): void {
    this.lastSnapshot = snapshot;
    if (this.effectiveLayout.isTitle || this.effectiveLayout.panelRect === null) {
      return;
    }

    const activeView = this.tabs[this.activeTab];
    if (activeView) {
      const contentH = activeView.update(snapshot);
      this.scrollContainer?.setContentHeight(contentH);
    }

    this.renderConsoleHeader();
    this.renderFooterBar();
  }

  private readonly cleanup = (): void => {
    this.unsubLayout?.();
    this.unsubLayout = null;
    this.unsubDrawer?.();
    this.unsubDrawer = null;
    this.unsubTab?.();
    this.unsubTab = null;
    this.unsubSnapshot?.();
    this.unsubSnapshot = null;
    this.unsubScreen?.();
    this.unsubScreen = null;

    for (const tabView of Object.values(this.tabs)) {
      tabView?.destroy();
    }
    this.tabs = {};

    this.scrollContainer?.destroy();
    this.scrollContainer = null;

    this.headerContainer?.destroy(true);
    this.headerContainer = null;
    this.headerBg = null;
    this.headerZone = null;
    this.headerTitleText = null;
    this.headerStatusText = null;
    this.headerChevronText = null;

    this.tabBarContainer?.destroy(true);
    this.tabBarContainer = null;
    this.tabBarBg = null;
    this.tabBarBlocker = null;
    this.tabButtons = [];

    this.footerContainer?.destroy(true);
    this.footerContainer = null;
    this.footerBg = null;
    this.footerBlocker = null;
    this.footerSellBtn = null;
    this.footerSectorBtn = null;

    this.chassisFrameGraphics?.destroy();
    this.chassisFrameGraphics = null;
    this.bgGraphics?.destroy();
    this.bgGraphics = null;
    this.bgBlockerZone?.destroy();
    this.bgBlockerZone = null;
  };
}
