import Phaser from 'phaser';
import { PALETTE, type HudSnapshot } from '../../game/types';
import { setTextCached } from '../ArenaRenderer';
import { MIN_TOUCH_TARGET_PX } from '../layout';
import {
  PIXEL_PALETTE,
  drawPixelButton,
  drawPixelPanel,
  makePixelTextStyle,
  parsePixelFontSize,
} from '../pixelUi';

export type UiSnapshot = HudSnapshot;

export interface PanelTabView {
  setWidth(width: number): number;
  update(snapshot: HudSnapshot): number;
  setVisible(visible: boolean): void;
  destroy(): void;
}

export interface TabMountOptions {
  readonly canAcceptClick: (x: number, y: number) => boolean;
  readonly onEngineMutated?: () => void;
  readonly onContentHeightChanged?: (height: number) => void;
}

export interface InteractiveCardBtn {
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

export const TAB_PAD_X = 12;
export const TAB_GAP = 8;

export function createCardButton(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  canAccept: (x: number, y: number) => boolean,
  isVisible: () => boolean,
  onRefresh: () => void,
  onClick: () => void,
  fontSize: number | string = '10px'
): InteractiveCardBtn {
  const bg = scene.add.graphics();
  const label = scene.add
    .text(0, 0, '', makePixelTextStyle(parsePixelFontSize(fontSize, 10), PALETTE.textPrimary))
    .setOrigin(0.5);
  const zone = scene.add
    .zone(0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX)
    .setOrigin(0)
    .setInteractive({
      useHandCursor: true,
    });

  parent.add([bg, zone, label]);

  const btn: InteractiveCardBtn = {
    bg,
    zone,
    label,
    x: 0,
    y: 0,
    w: MIN_TOUCH_TARGET_PX,
    h: MIN_TOUCH_TARGET_PX,
    hovered: false,
    enabled: true,
    onClick,
  };

  zone.on('pointerover', () => {
    if (!isVisible()) return;
    btn.hovered = true;
    onRefresh();
  });
  zone.on('pointerout', () => {
    btn.hovered = false;
    onRefresh();
  });
  zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
    if (!isVisible() || !btn.enabled || !canAccept(pointer.x, pointer.y)) return;
    btn.onClick();
  });

  return btn;
}

export function placeBtn(
  btn: InteractiveCardBtn,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  btn.x = Math.round(x);
  btn.y = Math.round(y);
  btn.w = Math.max(1, Math.round(w));
  btn.h = Math.max(1, Math.round(h));
  btn.zone.setPosition(btn.x, btn.y).setSize(btn.w, btn.h);
  btn.label.setPosition(Math.round(btn.x + btn.w / 2), Math.round(btn.y + btn.h / 2));
}

const NEUTRAL_BORDERS = new Set([0x131c30, 0x141d30, 0x162035, 0x162238, 0x1a2742, 0x1a2942, 0x223456]);

export function drawBtn(
  btn: InteractiveCardBtn,
  text: string,
  fill: number,
  border: number,
  textColor: string,
  enabled: boolean
): void {
  btn.enabled = enabled;
  if (btn.zone.input) {
    btn.zone.input.cursor = enabled ? 'pointer' : 'not-allowed';
  }
  const hasAccentBorder = !NEUTRAL_BORDERS.has(border);
  drawPixelButton(btn.bg, btn.x, btn.y, btn.w, btn.h, {
    fill: enabled ? fill : PIXEL_PALETTE.disabledFill,
    bevelTop: enabled
      ? hasAccentBorder
        ? border
        : PIXEL_PALETTE.bevelLightStrong
      : PIXEL_PALETTE.disabledBevelTop,
    accentColor: border,
    enabled,
    hovered: btn.hovered,
    active: enabled && hasAccentBorder,
    clear: true,
  });
  setTextCached(btn.label, text, textColor);
}

export function setBtnVisible(btn: InteractiveCardBtn, visible: boolean): void {
  btn.bg.setVisible(visible);
  btn.zone.setVisible(visible);
  btn.label.setVisible(visible);
  if (btn.zone.input) {
    btn.zone.input.enabled = visible;
  }
}

export function drawCardBox(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  borderColor: number,
  fillColor = 0x0d1526,
  fillAlpha = 0.98,
  _borderAlpha = 0.9
): void {
  const isNeutral = NEUTRAL_BORDERS.has(borderColor);
  const resolvedFill = fillColor === 0x060b16 ? PIXEL_PALETTE.panelBg : fillColor;
  drawPixelPanel(g, x, y, w, h, {
    fill: resolvedFill,
    fillAlpha,
    bevelTop: isNeutral ? PIXEL_PALETTE.bevelLight : borderColor,
    bevelBottom: PIXEL_PALETTE.bevelDark,
    accentColor: isNeutral ? undefined : borderColor,
    rivets: true,
    clear: true,
  });
}
