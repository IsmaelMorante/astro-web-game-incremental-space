import Phaser from 'phaser';
import {
  formatCredits,
  formatInt,
  getBulkUpgradePreview,
  getNextUpgradeDeltaLabel,
  getTotalCoreUpgradeLevel,
  getUpgradeEffectLabel,
  getUpgradeLevel,
} from '../../game/formulas';
import {
  PALETTE,
  STATION_TIERS,
  TECH_TREE_NODES,
  UPGRADE_DEFINITIONS,
  type TechNodeDefinition,
  type TechNodeKey,
  type UpgradeBuyAmount,
  type UpgradeDefinition,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import { MIN_TOUCH_TARGET_PX } from '../layout';
import { PIXEL_PALETTE, drawPixelBar, drawPixelPanel, makePixelTextStyle } from '../pixelUi';
import { sceneBridge } from '../sceneBridge';
import {
  TAB_GAP,
  TAB_PAD_X,
  createCardButton,
  drawBtn,
  drawCardBox,
  placeBtn,
  type InteractiveCardBtn,
  type PanelTabView,
  type TabMountOptions,
  type UiSnapshot,
} from './tabPrimitives';

export type { TabMountOptions } from './tabPrimitives';

interface UpgradeCardRefs {
  readonly def: UpgradeDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly titleText: Phaser.GameObjects.Text;
  readonly levelText: Phaser.GameObjects.Text;
  readonly effectText: Phaser.GameObjects.Text;
  readonly nextText: Phaser.GameObjects.Text;
  readonly milestoneText: Phaser.GameObjects.Text;
  readonly buyBtn: InteractiveCardBtn;
  barY: number;
  y: number;
  h: number;
}

interface TechNodeRefs {
  readonly def: TechNodeDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly titleText: Phaser.GameObjects.Text;
  readonly costText: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
}

export class UpgradesTab implements PanelTabView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly stationSummaryText: Phaser.GameObjects.Text;
  private readonly upgradesSectionText: Phaser.GameObjects.Text;
  private readonly amountBtns: { amount: UpgradeBuyAmount; btn: InteractiveCardBtn }[] = [];
  private readonly upgradeCards: UpgradeCardRefs[] = [];

  private width = 340;
  private contentHeight = 640;
  private visible = true;
  private buyAmount: UpgradeBuyAmount = 1;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    options: TabMountOptions
  ) {
    this.options = options;
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    const titlePx = (size: number, color: string = PALETTE.textPrimary) =>
      scene.add.text(0, 0, '', makePixelTextStyle(size, color));
    const mono = (size: number, color: string = PALETTE.textSecondary, bold = false) =>
      scene.add.text(0, 0, '', makePixelTextStyle(size, color, { bold }));

    this.stationSummaryText = mono(10, PALETTE.shipAndDrone, true);
    this.upgradesSectionText = mono(10, PALETTE.textSecondary, true);
    this.container.add([this.stationSummaryText, this.upgradesSectionText]);

    const amounts: UpgradeBuyAmount[] = [1, 10, 'max'];
    for (const amt of amounts) {
      const btn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          this.buyAmount = amt;
          refresh();
        },
        '10px'
      );
      this.amountBtns.push({ amount: amt, btn });
    }

    for (const def of UPGRADE_DEFINITIONS) {
      const bg = scene.add.graphics();
      const titleText = titlePx(13, PALETTE.textPrimary);
      const levelText = mono(11, PALETTE.shipAndDrone, true).setOrigin(1, 0);
      const effectText = mono(11, PALETTE.textPrimary);
      const nextText = mono(10, PALETTE.positive);
      const milestoneText = mono(10, PALETTE.mineralGold);
      this.container.add([bg, titleText, levelText, effectText, nextText, milestoneText]);

      const buyBtn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          engine.buyUpgrade(def.key, this.buyAmount);
          this.options.onEngineMutated?.();
        },
        '11px'
      );

      this.upgradeCards.push({
        def,
        bg,
        titleText,
        levelText,
        effectText,
        nextText,
        milestoneText,
        buyBtn,
        barY: 0,
        y: 0,
        h: 132,
      });
    }

    this.layoutAll();
  }

  setWidth(width: number): number {
    this.width = Math.max(260, width);
    this.layoutAll();
    if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    return this.contentHeight;
  }

  update(snapshot: UiSnapshot): number {
    if (this.destroyed) return this.contentHeight;
    this.lastSnapshot = snapshot;
    this.renderSnapshot(snapshot);
    return this.contentHeight;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.container.setVisible(visible);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy(true);
  }

  private layoutAll(): void {
    const innerW = this.width - TAB_PAD_X * 2;
    let y = 10;

    this.stationSummaryText.setPosition(TAB_PAD_X, y);
    y += 18;

    this.upgradesSectionText.setPosition(TAB_PAD_X, y + 14);
    const amtW = 46;
    const amtGap = 4;
    this.amountBtns.forEach((entry, idx) => {
      const bx = TAB_PAD_X + innerW - (3 - idx) * amtW - (2 - idx) * amtGap;
      placeBtn(entry.btn, bx, y, amtW, MIN_TOUCH_TARGET_PX);
    });
    y += MIN_TOUCH_TARGET_PX + 8;

    for (const card of this.upgradeCards) {
      const cardH = 134;
      card.y = y;
      card.h = cardH;
      card.titleText.setPosition(TAB_PAD_X + 10, y + 8);
      card.levelText.setPosition(TAB_PAD_X + innerW - 10, y + 9);
      card.effectText.setPosition(TAB_PAD_X + 10, y + 27);
      card.nextText.setPosition(TAB_PAD_X + 10, y + 43);
      card.milestoneText.setPosition(TAB_PAD_X + 10, y + 59);
      card.barY = y + 75;

      placeBtn(
        card.buyBtn,
        TAB_PAD_X + 10,
        y + cardH - MIN_TOUCH_TARGET_PX - 8,
        innerW - 20,
        MIN_TOUCH_TARGET_PX
      );
      y += cardH + TAB_GAP;
    }

    this.contentHeight = y + 6;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - TAB_PAD_X * 2;
    const totalLv = getTotalCoreUpgradeLevel(s.mejoras);
    const tierDef = STATION_TIERS[s.stationTier];

    setTextCached(
      this.stationSummaryText,
      `Chasis T${tierDef.tier}: ${tierDef.nombre} · ${formatInt(totalLv)} nv.`,
      PALETTE.shipAndDrone
    );
    setTextCached(this.upgradesSectionText, 'MEJORAS INFINITAS', PALETTE.textSecondary);

    for (const entry of this.amountBtns) {
      const selected = this.buyAmount === entry.amount;
      const text = entry.amount === 'max' ? 'MAX' : `×${entry.amount}`;
      drawBtn(
        entry.btn,
        text,
        selected ? 0x0b2533 : 0x070c16,
        selected ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
        selected ? PALETTE.shipAndDrone : PALETTE.textSecondary,
        true
      );
    }

    for (const card of this.upgradeCards) {
      this.renderUpgradeCard(card, s, innerW);
    }
  }

  private renderUpgradeCard(card: UpgradeCardRefs, s: UiSnapshot, innerW: number): void {
    const def = card.def;
    const level = getUpgradeLevel(s.mejoras, def.key);
    const odLevel = s.sobremarcha[def.key];

    const preview = getBulkUpgradePreview(
      def.key,
      level,
      odLevel,
      this.buyAmount,
      s.creditos
    );
    const affordable = !preview.isMaxed && s.creditos >= preview.totalCost;

    const cardBorder =
      odLevel > 0
        ? hexToInt(PALETTE.stellarCore)
        : affordable
          ? hexToInt(PALETTE.positive)
          : 0x162238;
    drawCardBox(card.bg, TAB_PAD_X, card.y, innerW, card.h, cardBorder);

    setTextCached(card.titleText, def.nombre, PALETTE.textPrimary);

    const lvText = odLevel > 0 ? `Nv.${level} · SM +${odLevel}` : `Nv.${level}`;
    setTextCached(
      card.levelText,
      lvText,
      odLevel > 0 ? PALETTE.stellarCore : PALETTE.shipAndDrone
    );

    setTextCached(
      card.effectText,
      getUpgradeEffectLabel(def.key, level, odLevel),
      PALETTE.textPrimary
    );

    const nextLabel = getNextUpgradeDeltaLabel(def.key, level, odLevel);
    setTextCached(card.nextText, `Sig.: ${nextLabel}`, PALETTE.positive);

    const nextBreakpoint = (Math.floor(level / 10) + 1) * 10;
    const decadeProgress = level % 10;
    const barRatio = decadeProgress / 10;

    if (def.key === 'reactorIman' && level < 5) {
      setTextCached(
        card.milestoneText,
        `Auto-Refinado nv.5 (${level}/5) · ×2,0 nv.10 (${decadeProgress}/10)`,
        PALETTE.warning
      );
    } else {
      const namedMilestone = def.hitos.find((h) => h.nivel === nextBreakpoint);
      const effectLabel = namedMilestone ? namedMilestone.titulo : '×2,0 potencia';
      setTextCached(
        card.milestoneText,
        `Hito ×2,0 nv.${nextBreakpoint} (${decadeProgress}/10) · ${effectLabel}`,
        PALETTE.mineralGold
      );
    }

    const barW = innerW - 20;
    drawPixelBar(card.bg, TAB_PAD_X + 10, card.barY, barW, 5, barRatio, hexToInt(PALETTE.mineralGold), {
      frameWidth: 1,
    });

    const prefix = preview.levels > 1 ? `+${preview.levels} · ` : '';
    drawBtn(
      card.buyBtn,
      `Mejorar ${prefix}(${formatCredits(preview.totalCost)})`,
      affordable ? 0x0c7a56 : PIXEL_PALETTE.disabledFill,
      affordable ? 0x34d399 : 0x1a2742,
      affordable ? '#F8FAFC' : PALETTE.textSecondary,
      affordable
    );
  }
}

export class TechTreeTab implements PanelTabView {
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly headerTitleText: Phaser.GameObjects.Text;
  private readonly coresBadgeText: Phaser.GameObjects.Text;
  private readonly linesGraphics: Phaser.GameObjects.Graphics;
  private readonly nodes: TechNodeRefs[] = [];

  private readonly inspectorBg: Phaser.GameObjects.Graphics;
  private readonly inspectorTitleText: Phaser.GameObjects.Text;
  private readonly inspectorBranchText: Phaser.GameObjects.Text;
  private readonly inspectorDescText: Phaser.GameObjects.Text;
  private readonly inspectorReqText: Phaser.GameObjects.Text;
  private readonly unlockBtn: InteractiveCardBtn;

  private selectedKey: TechNodeKey = 'imanCuantico';
  private width = 340;
  private contentHeight = 480;
  private visible = true;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    options: TabMountOptions
  ) {
    this.options = options;
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    const titlePx = (size: number, color: string = PALETTE.textPrimary) =>
      scene.add.text(0, 0, '', makePixelTextStyle(size, color));
    const mono = (size: number, color: string = PALETTE.textSecondary, bold = false) =>
      scene.add.text(0, 0, '', makePixelTextStyle(size, color, { bold }));

    this.headerTitleText = mono(10, PALETTE.textSecondary, true);
    this.coresBadgeText = mono(11, PALETTE.stellarCore, true).setOrigin(1, 0);
    this.linesGraphics = scene.add.graphics();
    this.container.add([this.headerTitleText, this.coresBadgeText, this.linesGraphics]);

    for (const def of TECH_TREE_NODES) {
      const bg = scene.add.graphics();
      const titleText = scene.add
        .text(0, 0, def.nombre, makePixelTextStyle(11, PALETTE.textPrimary, { align: 'center' }))
        .setOrigin(0.5, 0);
      const costText = mono(10, PALETTE.stellarCore, true).setOrigin(0.5, 1);
      const zone = scene.add.zone(0, 0, 80, 64).setOrigin(0).setInteractive({
        useHandCursor: true,
      });

      this.container.add([bg, zone, titleText, costText]);
      const nodeRef: TechNodeRefs = {
        def,
        bg,
        zone,
        titleText,
        costText,
        x: 0,
        y: 0,
        w: 80,
        h: 64,
        hovered: false,
      };

      zone.on('pointerover', () => {
        if (!isVis()) return;
        nodeRef.hovered = true;
        refresh();
      });
      zone.on('pointerout', () => {
        nodeRef.hovered = false;
        refresh();
      });
      zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (!isVis() || !options.canAcceptClick(pointer.x, pointer.y)) return;
        this.selectedKey = def.key;
        refresh();
      });

      this.nodes.push(nodeRef);
    }

    this.inspectorBg = scene.add.graphics();
    this.inspectorTitleText = titlePx(13, PALETTE.textPrimary);
    this.inspectorBranchText = mono(10, PALETTE.stellarCore, true).setOrigin(1, 0);
    this.inspectorDescText = scene.add.text(0, 0, '', makePixelTextStyle(11, PALETTE.textSecondary, { bold: false }));
    this.inspectorReqText = mono(10, PALETTE.textSecondary);
    this.container.add([
      this.inspectorBg,
      this.inspectorTitleText,
      this.inspectorBranchText,
      this.inspectorDescText,
      this.inspectorReqText,
    ]);

    this.unlockBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.buyTechNode(this.selectedKey);
        this.options.onEngineMutated?.();
      },
      '11px'
    );

    this.layoutAll();
  }

  setWidth(width: number): number {
    this.width = Math.max(260, width);
    this.layoutAll();
    if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    return this.contentHeight;
  }

  update(snapshot: UiSnapshot): number {
    if (this.destroyed) return this.contentHeight;
    this.lastSnapshot = snapshot;
    this.renderSnapshot(snapshot);
    return this.contentHeight;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.container.setVisible(visible);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy(true);
  }

  private layoutAll(): void {
    const innerW = this.width - TAB_PAD_X * 2;
    let y = 12;

    this.headerTitleText.setPosition(TAB_PAD_X, y);
    this.coresBadgeText.setPosition(TAB_PAD_X + innerW, y - 1);
    y += 22;

    const colGap = 8;
    const rowGap = 18;
    const cellW = Math.floor((innerW - colGap * 2) / 3);
    const cellH = 68;

    for (const node of this.nodes) {
      const nx = TAB_PAD_X + node.def.col * (cellW + colGap);
      const ny = y + node.def.row * (cellH + rowGap);
      node.x = nx;
      node.y = ny;
      node.w = cellW;
      node.h = cellH;
      node.zone.setPosition(nx, ny).setSize(cellW, cellH);
      node.titleText.setWordWrapWidth(cellW - 10);
      node.titleText.setPosition(nx + cellW / 2, ny + 8);
      node.costText.setPosition(nx + cellW / 2, ny + cellH - 8);
    }

    y += 3 * cellH + 2 * rowGap + 14;

    const inspectorH = 148;
    this.inspectorTitleText.setPosition(TAB_PAD_X + 12, y + 10);
    this.inspectorBranchText.setPosition(TAB_PAD_X + innerW - 12, y + 12);
    this.inspectorDescText.setWordWrapWidth(innerW - 24);
    this.inspectorDescText.setPosition(TAB_PAD_X + 12, y + 32);
    this.inspectorReqText.setPosition(TAB_PAD_X + 12, y + 76);
    placeBtn(
      this.unlockBtn,
      TAB_PAD_X + 12,
      y + inspectorH - MIN_TOUCH_TARGET_PX - 8,
      innerW - 24,
      MIN_TOUCH_TARGET_PX
    );

    this.contentHeight = y + inspectorH + 14;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - TAB_PAD_X * 2;
    setTextCached(this.headerTitleText, 'MATRIZ TECNOLÓGICA', PALETTE.textSecondary);
    setTextCached(this.coresBadgeText, `${formatInt(s.nucleos)} Núcleos`, PALETTE.stellarCore);

    const lg = this.linesGraphics;
    lg.clear();

    for (const node of this.nodes) {
      for (const reqKey of node.def.requisitos) {
        const parent = this.nodes.find((n) => n.def.key === reqKey);
        if (!parent) continue;
        const unlocked = s.tecnologia[reqKey];
        lg.lineStyle(
          2,
          unlocked ? hexToInt(PALETTE.stellarCore) : 0x1e2c48,
          unlocked ? 0.8 : 0.7
        );
        lg.beginPath();
        lg.moveTo(parent.x + parent.w / 2, parent.y + parent.h);
        lg.lineTo(node.x + node.w / 2, node.y);
        lg.strokePath();
      }
    }

    for (const node of this.nodes) {
      const unlocked = s.tecnologia[node.def.key];
      const reqsMet = node.def.requisitos.every((r) => s.tecnologia[r]);
      const canBuy = !unlocked && reqsMet && s.nucleos >= node.def.costeNucleos;
      const selected = this.selectedKey === node.def.key;

      const fill = unlocked
        ? 0x0a2620
        : canBuy
          ? 0x1d0c2d
          : reqsMet
            ? 0x080f1d
            : 0x05080f;
      const border = selected
        ? hexToInt(PALETTE.shipAndDrone)
        : unlocked
          ? hexToInt(PALETTE.positive)
          : canBuy
            ? hexToInt(PALETTE.stellarCore)
            : 0x1c2a45;

      drawPixelPanel(node.bg, node.x, node.y, node.w, node.h, {
        fill,
        bevelTop: node.hovered || selected ? hexToInt(PALETTE.shipAndDrone) : border,
        accentColor: selected ? hexToInt(PALETTE.shipAndDrone) : undefined,
        clear: true,
      });

      setTextCached(
        node.titleText,
        node.def.nombre,
        unlocked || reqsMet ? PALETTE.textPrimary : PALETTE.textSecondary
      );
      setTextCached(
        node.costText,
        unlocked ? '✓ ACTIVA' : `${node.def.costeNucleos} Núc.`,
        unlocked ? PALETTE.positive : canBuy ? PALETTE.stellarCore : PALETTE.textSecondary
      );
    }

    const sel = TECH_TREE_NODES.find((n) => n.key === this.selectedKey) ?? TECH_TREE_NODES[0];
    const unlocked = s.tecnologia[sel.key];
    const reqsMet = sel.requisitos.every((r) => s.tecnologia[r]);
    const canBuy = !unlocked && reqsMet && s.nucleos >= sel.costeNucleos;

    const inspectorY = this.contentHeight - 162;
    drawCardBox(
      this.inspectorBg,
      TAB_PAD_X,
      inspectorY,
      innerW,
      148,
      unlocked
        ? hexToInt(PALETTE.positive)
        : canBuy
          ? hexToInt(PALETTE.stellarCore)
          : hexToInt(PALETTE.shipAndDrone),
      0x060b16,
      0.96,
      0.75
    );

    setTextCached(this.inspectorTitleText, sel.nombre, PALETTE.textPrimary);
    setTextCached(this.inspectorBranchText, sel.rama.toUpperCase(), PALETTE.stellarCore);
    setTextCached(this.inspectorDescText, sel.descripcion, PALETTE.textSecondary);

    const reqNames = sel.requisitos.map((rk) => {
      const rn = TECH_TREE_NODES.find((n) => n.key === rk);
      return `${rn ? rn.nombre : rk} ${s.tecnologia[rk] ? '✓' : '✗'}`;
    });
    setTextCached(
      this.inspectorReqText,
      reqNames.length > 0 ? `Requisitos: ${reqNames.join(', ')}` : 'Requisitos: Nodo raíz',
      reqsMet ? PALETTE.positive : PALETTE.warning
    );

    if (unlocked) {
      drawBtn(
        this.unlockBtn,
        'Tecnología desbloqueada',
        0x06261a,
        hexToInt(PALETTE.positive),
        PALETTE.positive,
        false
      );
    } else if (!reqsMet) {
      drawBtn(
        this.unlockBtn,
        'Requiere tecnología previa',
        0x070b14,
        0x1a2742,
        PALETTE.textSecondary,
        false
      );
    } else {
      drawBtn(
        this.unlockBtn,
        `Desbloquear (${sel.costeNucleos} Núcleos)`,
        canBuy ? 0x1e0b30 : 0x070b14,
        canBuy ? hexToInt(PALETTE.stellarCore) : 0x1a2742,
        canBuy ? PALETTE.stellarCore : PALETTE.textSecondary,
        canBuy
      );
    }
  }
}
