import Phaser from 'phaser';
import type { GameScreen, HudSnapshot } from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import type { ControlTab } from './InputRouter';
import { PanelHeader } from './PanelHeader';
import { ScrollContainer } from './ScrollContainer';
import type { GameLayout } from './layout';
import { sceneBridge } from './sceneBridge';
import { FleetTab, StatsTab } from './tabs/FleetAndStatsTabs';
import { TechTreeTab, UpgradesTab, type TabMountOptions } from './tabs/UpgradesAndTechTabs';

interface TabButtonRefs {
  readonly key: ControlTab;
  readonly title: string;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
}

interface PanelTabView {
  setWidth(width: number): number;
  update(snapshot: HudSnapshot): number;
  setVisible(visible: boolean): void;
  destroy(): void;
}

const TAB_BAR_HEIGHT = 34;

const TAB_SPECS: ReadonlyArray<{ key: ControlTab; title: string }> = [
  { key: 'upgrades', title: 'Mejoras' },
  { key: 'tech', title: 'Tecnol.' },
  { key: 'fleet', title: 'Flota' },
  { key: 'stats', title: 'Stats' },
];

export class ControlPanelScene extends Phaser.Scene {
  private bgGraphics: Phaser.GameObjects.Graphics | null = null;
  private bgBlockerZone: Phaser.GameObjects.Zone | null = null;
  private scrollContainer: ScrollContainer | null = null;
  private tabBarContainer: Phaser.GameObjects.Container | null = null;
  private tabBarBg: Phaser.GameObjects.Graphics | null = null;
  private tabBarBlocker: Phaser.GameObjects.Zone | null = null;
  private tabButtons: TabButtonRefs[] = [];
  private panelHeader: PanelHeader | null = null;
  private tabs: Partial<Record<ControlTab, PanelTabView>> = {};

  private activeTab: ControlTab = 'upgrades';
  private lastSnapshot: HudSnapshot | null = null;
  private unsubLayout: (() => void) | null = null;
  private unsubTab: (() => void) | null = null;
  private unsubSnapshot: (() => void) | null = null;
  private unsubScreen: (() => void) | null = null;

  constructor() {
    super('control-panel');
  }

  create(): void {
    this.activeTab = sceneBridge.getActiveTab();

    this.bgGraphics = this.add.graphics();
    this.bgBlockerZone = this.add.zone(0, 0, 300, 300).setOrigin(0).setInteractive();

    this.scrollContainer = new ScrollContainer(this);

    const tabOptions: TabMountOptions = {
      canAcceptClick: (x, y) => this.canAcceptScrollClick(x, y),
      onEngineMutated: () => this.emitSnapshot(),
    };

    const content = this.scrollContainer.getContentContainer();
    this.tabs = {
      upgrades: new UpgradesTab(this, content, tabOptions),
      tech: new TechTreeTab(this, content, tabOptions),
      fleet: new FleetTab(this, content, tabOptions),
      stats: new StatsTab(this, content, tabOptions),
    };

    this.createTabBar();

    this.panelHeader = new PanelHeader(this, () => this.emitSnapshot());
    this.panelHeader.setOnHeightChange(() => {
      this.applyLayout(sceneBridge.getLayout());
    });

    this.unsubLayout = sceneBridge.on('layout:changed', ({ layout }) => {
      this.applyLayout(layout);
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
      this.applySnapshot(engine.getSnapshot());
    }
    this.handleScreenChange(sceneBridge.getScreen());
  }

  private createTabBar(): void {
    const container = this.add.container(0, 0);
    const bg = this.add.graphics();
    const blocker = this.add.zone(0, 0, 300, TAB_BAR_HEIGHT).setOrigin(0).setInteractive();
    container.add([bg, blocker]);

    this.tabBarContainer = container;
    this.tabBarBg = bg;
    this.tabBarBlocker = blocker;
    this.tabButtons = [];

    for (const spec of TAB_SPECS) {
      const btnBg = this.add.graphics();
      const label = this.add
        .text(0, 0, spec.title, {
          fontFamily: '"Oxanium", sans-serif',
          fontSize: '11.5px',
          fontStyle: 'bold',
          color: '#8B9BB4',
        })
        .setOrigin(0.5);
      const zone = this.add
        .zone(0, 0, 60, TAB_BAR_HEIGHT)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });

      container.add([btnBg, zone, label]);

      const ref: TabButtonRefs = {
        key: spec.key,
        title: spec.title,
        bg: btnBg,
        zone,
        label,
        x: 0,
        y: 0,
        w: 60,
        h: TAB_BAR_HEIGHT,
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

  private canAcceptScrollClick(x: number, y: number): boolean {
    if (sceneBridge.getScreen() === 'TITLE') return false;
    if (sceneBridge.getActiveModal() !== null || sceneBridge.getTalentDraft() !== null) {
      return false;
    }
    return this.scrollContainer?.canAcceptClick(x, y) ?? false;
  }

  private emitSnapshot(): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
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

  private setPanelVisibility(visible: boolean): void {
    this.bgGraphics?.setVisible(visible);
    this.bgBlockerZone?.setVisible(visible);
    this.panelHeader?.getContainer().setVisible(visible);
    this.tabBarContainer?.setVisible(visible);
    this.scrollContainer?.setVisible(visible);
  }

  private applyLayout(layout: GameLayout): void {
    if (layout.isTitle || !layout.panelRect) {
      this.setPanelVisibility(false);
      return;
    }

    this.setPanelVisibility(true);
    const { x, y, width, height } = layout.panelRect;

    if (this.bgGraphics && this.bgBlockerZone) {
      this.bgGraphics.clear();
      this.bgGraphics.fillStyle(0x04070d, 0.98);
      this.bgGraphics.fillRect(x, y, width, height);
      this.bgGraphics.lineStyle(1.2, 0x1a2742, 1);
      if (layout.mode === 'landscape') {
        this.bgGraphics.beginPath();
        this.bgGraphics.moveTo(x + 0.5, y);
        this.bgGraphics.lineTo(x + 0.5, y + height);
        this.bgGraphics.strokePath();
      } else {
        this.bgGraphics.beginPath();
        this.bgGraphics.moveTo(x, y + 0.5);
        this.bgGraphics.lineTo(x + width, y + 0.5);
        this.bgGraphics.strokePath();
      }
      this.bgBlockerZone.setPosition(x, y).setSize(width, height);
    }

    this.panelHeader?.setBounds(x, y, width);
    const headerH = this.panelHeader?.getHeight() ?? 278;

    this.layoutTabBar(x, y + headerH, width);

    const scrollY = y + headerH + TAB_BAR_HEIGHT;
    const scrollH = Math.max(0, height - headerH - TAB_BAR_HEIGHT);
    this.scrollContainer?.setViewport({ x, y: scrollY, width, height: scrollH });

    let activeHeight = 0;
    for (const [key, tabView] of Object.entries(this.tabs)) {
      if (!tabView) continue;
      const h = tabView.setWidth(width);
      if (key === this.activeTab) {
        activeHeight = h;
      }
    }
    this.scrollContainer?.setContentHeight(activeHeight);
  }

  private layoutTabBar(x: number, y: number, width: number): void {
    if (!this.tabBarContainer || !this.tabBarBg || !this.tabBarBlocker) return;
    this.tabBarContainer.setPosition(x, y);
    this.tabBarBlocker.setSize(width, TAB_BAR_HEIGHT);

    this.tabBarBg.clear();
    this.tabBarBg.fillStyle(0x060a12, 1);
    this.tabBarBg.fillRect(0, 0, width, TAB_BAR_HEIGHT);
    this.tabBarBg.lineStyle(1, 0x1a2742, 1);
    this.tabBarBg.beginPath();
    this.tabBarBg.moveTo(0, TAB_BAR_HEIGHT - 0.5);
    this.tabBarBg.lineTo(width, TAB_BAR_HEIGHT - 0.5);
    this.tabBarBg.strokePath();

    const count = this.tabButtons.length;
    const tabW = Math.floor(width / Math.max(1, count));
    this.tabButtons.forEach((btn, idx) => {
      const w = idx === count - 1 ? width - tabW * (count - 1) : tabW;
      const bx = idx * tabW;
      btn.x = bx;
      btn.y = 0;
      btn.w = w;
      btn.h = TAB_BAR_HEIGHT;
      btn.zone.setPosition(bx, 0).setSize(w, TAB_BAR_HEIGHT);
      btn.label.setPosition(bx + w / 2, TAB_BAR_HEIGHT / 2 - 1);
    });

    this.redrawTabButtons();
  }

  private redrawTabButtons(): void {
    for (const btn of this.tabButtons) {
      const active = btn.key === this.activeTab;
      btn.bg.clear();
      if (active) {
        btn.bg.fillStyle(0x0a1c2b, 1);
        btn.bg.fillRect(btn.x, 0, btn.w, btn.h);
        btn.bg.fillStyle(hexToInt('#00F0FF'), 1);
        btn.bg.fillRect(btn.x + 6, btn.h - 2.5, Math.max(8, btn.w - 12), 2.5);
      } else if (btn.hovered) {
        btn.bg.fillStyle(0x0b1220, 0.9);
        btn.bg.fillRect(btn.x, 0, btn.w, btn.h);
      }

      const labelText = this.tabButtons.length > 0 && btn.w < 78 ? btn.title.slice(0, 6) : btn.title;
      setTextCached(
        btn.label,
        labelText,
        active ? '#00F0FF' : btn.hovered ? '#F8FAFC' : '#8B9BB4'
      );
    }
  }

  private switchTab(tab: ControlTab): void {
    this.activeTab = tab;
    for (const [key, tabView] of Object.entries(this.tabs)) {
      tabView?.setVisible(key === tab);
    }
    this.redrawTabButtons();
    this.scrollContainer?.scrollTo(0);

    const activeView = this.tabs[tab];
    if (activeView && this.lastSnapshot) {
      const contentH = activeView.update(this.lastSnapshot);
      this.scrollContainer?.setContentHeight(contentH);
    }
  }

  private applySnapshot(snapshot: HudSnapshot): void {
    this.lastSnapshot = snapshot;
    this.panelHeader?.update(snapshot);
    const activeView = this.tabs[this.activeTab];
    if (activeView) {
      const contentH = activeView.update(snapshot);
      this.scrollContainer?.setContentHeight(contentH);
    }
  }

  private readonly cleanup = (): void => {
    this.unsubLayout?.();
    this.unsubLayout = null;
    this.unsubTab?.();
    this.unsubTab = null;
    this.unsubSnapshot?.();
    this.unsubSnapshot = null;
    this.unsubScreen?.();
    this.unsubScreen = null;

    this.panelHeader?.destroy();
    this.panelHeader = null;

    for (const tabView of Object.values(this.tabs)) {
      tabView?.destroy();
    }
    this.tabs = {};

    this.scrollContainer?.destroy();
    this.scrollContainer = null;

    this.tabBarContainer?.destroy(true);
    this.tabBarContainer = null;
    this.tabBarBg = null;
    this.tabBarBlocker = null;
    this.tabButtons = [];

    this.bgGraphics?.destroy();
    this.bgGraphics = null;
    this.bgBlockerZone?.destroy();
    this.bgBlockerZone = null;
  };
}
