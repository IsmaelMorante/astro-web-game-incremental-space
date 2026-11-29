import Phaser from 'phaser';
import {
  formatCredits,
  formatInt,
  getMineralSellValue,
  isAutoRefinadoUnlocked,
} from '../../game/formulas';
import {
  MINERAL_LIST,
  PALETTE,
  type MineralDefinition,
  type MineralRarity,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import { mineralTextureKey } from '../assetKeys';
import { MIN_TOUCH_TARGET_PX } from '../layout';
import { makePixelTextStyle } from '../pixelUi';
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

interface MineralRowRefs {
  readonly def: MineralDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly icon: Phaser.GameObjects.Image | null;
  readonly nameText: Phaser.GameObjects.Text;
  readonly metaText: Phaser.GameObjects.Text;
  readonly countText: Phaser.GameObjects.Text;
  readonly lockBtn: InteractiveCardBtn;
  readonly lockIcon: Phaser.GameObjects.Image | null;
  readonly sellBtn: InteractiveCardBtn;
  y: number;
  h: number;
}

const RARITY_GROUPS: ReadonlyArray<{ rarity: MineralRarity; title: string }> = [
  { rarity: 'common', title: 'MINERALES COMUNES (4)' },
  { rarity: 'rare', title: 'MINERALES RAROS DE SECTOR (6)' },
  { rarity: 'epic', title: 'MINERALES ÉPICOS DE SECTOR (6)' },
];

export class CargoTab implements PanelTabView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly summaryBg: Phaser.GameObjects.Graphics;
  private readonly summaryTitleText: Phaser.GameObjects.Text;
  private readonly autoRefBadgeText: Phaser.GameObjects.Text;
  private readonly summarySubText: Phaser.GameObjects.Text;
  private readonly sellAllBtn: InteractiveCardBtn;

  private readonly groupHeaders: Array<{
    rarity: MineralRarity;
    title: string;
    label: Phaser.GameObjects.Text;
  }> = [];
  private readonly rows: MineralRowRefs[] = [];

  private width = 340;
  private contentHeight = 900;
  private visible = false;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    options: TabMountOptions
  ) {
    this.scene = scene;
    this.options = options;
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    this.summaryBg = scene.add.graphics();
    this.summaryTitleText = scene.add.text(
      0,
      0,
      'BODEGA DE MINERALES (16)',
      makePixelTextStyle(10, PALETTE.textSecondary)
    );
    this.autoRefBadgeText = scene.add.text(0, 0, '', makePixelTextStyle(11, PALETTE.warning));
    this.summarySubText = scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(11, PALETTE.textSecondary, { bold: false })
    );
    this.container.add([
      this.summaryBg,
      this.summaryTitleText,
      this.autoRefBadgeText,
      this.summarySubText,
    ]);

    this.sellAllBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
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
        this.options.onEngineMutated?.();
      },
      '10.5px'
    );

    for (const group of RARITY_GROUPS) {
      const label = scene.add.text(0, 0, group.title, makePixelTextStyle(10, PALETTE.shipAndDrone));
      this.container.add(label);
      this.groupHeaders.push({ rarity: group.rarity, title: group.title, label });

      const items = MINERAL_LIST.filter((m) => m.rarity === group.rarity);
      for (const def of items) {
        this.rows.push(this.createMineralRow(scene, def, isVis, refresh));
      }
    }

    this.layoutAll();
  }

  private createMineralRow(
    scene: Phaser.Scene,
    def: MineralDefinition,
    isVis: () => boolean,
    refresh: () => void
  ): MineralRowRefs {
    const bg = scene.add.graphics();
    this.container.add(bg);

    const texKey = mineralTextureKey(def.id);
    const icon = scene.textures.exists(texKey)
      ? scene.add.image(0, 0, texKey).setDisplaySize(22, 22)
      : null;
    if (icon) this.container.add(icon);

    const nameText = scene.add.text(0, 0, def.nombre, makePixelTextStyle(12, def.color));
    const metaText = scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(10, PALETTE.textSecondary, { bold: false })
    );
    const countText = scene.add.text(0, 0, '', makePixelTextStyle(11, PALETTE.textPrimary));
    this.container.add([nameText, metaText, countText]);

    const lockBtn = createCardButton(
      scene,
      this.container,
      this.options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.toggleMineralProtection(def.id);
        this.options.onEngineMutated?.();
      },
      '11px'
    );

    const hasLockIcons =
      scene.textures.exists('icon-lock') && scene.textures.exists('icon-unlock');
    const lockIcon = hasLockIcons
      ? scene.add.image(0, 0, 'icon-lock').setDisplaySize(16, 16)
      : null;
    if (lockIcon) this.container.add(lockIcon);

    const sellBtn = createCardButton(
      scene,
      this.container,
      this.options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.venderMineral(def.id);
        this.options.onEngineMutated?.();
      },
      '10px'
    );

    return {
      def,
      bg,
      icon,
      nameText,
      metaText,
      countText,
      lockBtn,
      lockIcon,
      sellBtn,
      y: 0,
      h: 62,
    };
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

    this.summaryTitleText.setPosition(TAB_PAD_X + 10, y + 8);
    this.autoRefBadgeText.setPosition(TAB_PAD_X + 10, y + 24);
    this.summarySubText.setWordWrapWidth(innerW - 20);
    this.summarySubText.setPosition(TAB_PAD_X + 10, y + 40);
    const summaryH = 112;
    placeBtn(
      this.sellAllBtn,
      TAB_PAD_X + 10,
      y + summaryH - MIN_TOUCH_TARGET_PX - 8,
      innerW - 20,
      MIN_TOUCH_TARGET_PX
    );
    y += summaryH + TAB_GAP + 4;

    const lockW = 46;
    const sellW = innerW < 310 ? 58 : 68;
    const btnGap = 4;

    for (const header of this.groupHeaders) {
      header.label.setPosition(TAB_PAD_X, y);
      y += 16;

      const groupRows = this.rows.filter((r) => r.def.rarity === header.rarity);
      for (const row of groupRows) {
        const rowH = 62;
        row.y = y;
        row.h = rowH;

        const textLeft = TAB_PAD_X + (row.icon ? 36 : 10);
        if (row.icon) {
          row.icon.setPosition(TAB_PAD_X + 20, y + rowH / 2);
        }
        row.nameText.setPosition(textLeft, y + 7);
        row.metaText.setPosition(textLeft, y + 24);
        row.countText.setPosition(textLeft, y + 39);

        const sellX = TAB_PAD_X + innerW - 8 - sellW;
        const lockX = sellX - btnGap - lockW;
        const btnY = y + Math.floor((rowH - MIN_TOUCH_TARGET_PX) / 2);
        placeBtn(row.lockBtn, lockX, btnY, lockW, MIN_TOUCH_TARGET_PX);
        row.lockIcon?.setPosition(lockX + lockW / 2, btnY + MIN_TOUCH_TARGET_PX / 2);
        placeBtn(row.sellBtn, sellX, btnY, sellW, MIN_TOUCH_TARGET_PX);

        y += rowH + 6;
      }

      y += 4;
    }

    this.contentHeight = y + 6;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - TAB_PAD_X * 2;
    const reactorLv = s.mejoras.reactorIman;
    const autoUnlocked = isAutoRefinadoUnlocked(reactorLv);

    let totalStored = 0;
    let sellableCredits = 0;
    for (const def of MINERAL_LIST) {
      const count = s.minerales[def.id] || 0;
      totalStored += count;
      if (!s.proteccionMinerales[def.id] && count > 0) {
        sellableCredits += count * getMineralSellValue(def.id, reactorLv, false);
      }
    }

    drawCardBox(
      this.summaryBg,
      TAB_PAD_X,
      10,
      innerW,
      112,
      autoUnlocked ? hexToInt(PALETTE.positive) : hexToInt(PALETTE.warning)
    );
    setTextCached(
      this.autoRefBadgeText,
      autoUnlocked
        ? 'AUTO-REFINADO ACTIVO (+15 % al recoger libres)'
        : `AUTO-REFINADO BLOQUEADO (Reactor Imán ${reactorLv}/5)`,
      autoUnlocked ? PALETTE.positive : PALETTE.warning
    );
    setTextCached(
      this.summarySubText,
      `Almacenados: ${formatInt(totalStored)} · Raros y épicos protegidos por defecto.`,
      PALETTE.textSecondary
    );

    const canSellAll = sellableCredits > 0;
    drawBtn(
      this.sellAllBtn,
      canSellAll
        ? `Refinar libres (+${formatCredits(sellableCredits)})`
        : 'Sin minerales libres para refinar',
      canSellAll ? 0x06261a : 0x070b14,
      canSellAll ? hexToInt(PALETTE.positive) : 0x1a2742,
      canSellAll ? PALETTE.positive : PALETTE.textSecondary,
      canSellAll
    );

    for (const row of this.rows) {
      const count = s.minerales[row.def.id] || 0;
      const isProtected = Boolean(s.proteccionMinerales[row.def.id]);
      const unitValue = getMineralSellValue(row.def.id, reactorLv, false);
      const totalValue = count * unitValue;
      const rarityLabel =
        row.def.rarity === 'common'
          ? 'Común'
          : row.def.rarity === 'rare'
            ? `Raro · S${row.def.sectorId ?? 1}`
            : `Épico · S${row.def.sectorId ?? 1}`;

      drawCardBox(
        row.bg,
        TAB_PAD_X,
        row.y,
        innerW,
        row.h,
        isProtected ? hexToInt(row.def.color) : 0x1a2942,
        0x060b16,
        0.96,
        isProtected ? 0.68 : 0.9
      );

      setTextCached(row.nameText, row.def.nombre, row.def.color);
      setTextCached(row.metaText, `${rarityLabel} · ${formatCredits(unitValue)}/u`, PALETTE.textSecondary);
      setTextCached(
        row.countText,
        `Stock: ×${formatInt(count)}`,
        count > 0 ? PALETTE.textPrimary : PALETTE.textSecondary
      );

      const lockIconKey = isProtected ? 'icon-lock' : 'icon-unlock';
      const canShowLockIcon = row.lockIcon !== null && this.scene.textures.exists(lockIconKey);
      if (canShowLockIcon && row.lockIcon) {
        if (row.lockIcon.texture.key !== lockIconKey) {
          row.lockIcon.setTexture(lockIconKey);
        }
        row.lockIcon.setVisible(true);
      } else {
        row.lockIcon?.setVisible(false);
      }

      drawBtn(
        row.lockBtn,
        canShowLockIcon ? '' : isProtected ? '🔒' : '🔓',
        isProtected ? 0x1d1706 : 0x081322,
        isProtected ? hexToInt(PALETTE.mineralGold) : 0x223456,
        isProtected ? PALETTE.mineralGold : PALETTE.textSecondary,
        true
      );

      const canSell = count > 0;
      drawBtn(
        row.sellBtn,
        canSell ? `+${formatInt(totalValue)}` : '0 cr',
        canSell ? 0x062419 : 0x070b14,
        canSell ? hexToInt(PALETTE.positive) : 0x1a2742,
        canSell ? PALETTE.positive : PALETTE.textSecondary,
        canSell
      );
    }
  }
}
