import Phaser from 'phaser';
import {
  spaceAudio,
  type AudioChannel,
  type AudioMixSettings,
} from '../game/audio';
import { PALETTE } from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import { isScreenShakeEnabled, setScreenShakeEnabled } from './GameFeelController';
import { MIN_TOUCH_TARGET_PX, type LayoutRect } from './layout';
import {
  PIXEL_PALETTE,
  drawPixelBar,
  drawPixelButton,
  drawPixelCornerBrackets,
  drawPixelPanel,
  makePixelTextStyle,
} from './pixelUi';

export const AUDIO_VOLUME_STEP = 0.25;
export const AUDIO_POPOVER_MAX_WIDTH = 340;
export const AUDIO_POPOVER_MIN_WIDTH = 260;
export const AUDIO_POPOVER_HEIGHT = 326;

export const AUDIO_MIXER_CHANNEL_META: ReadonlyArray<{
  readonly key: AudioChannel;
  readonly label: string;
  readonly accent: string;
}> = [
  { key: 'ambient', label: 'Ambientación', accent: PALETTE.shield },
  { key: 'combat', label: 'Combate / SFX', accent: PALETTE.warning },
  { key: 'ui', label: 'Alertas / UI', accent: PALETTE.positive },
];

export function stepAudioVolume(current: number, deltaSteps: -1 | 1): number {
  const safe = Number.isFinite(current) ? current : 1;
  const snapped = Math.round(safe / AUDIO_VOLUME_STEP) * AUDIO_VOLUME_STEP;
  const next = snapped + deltaSteps * AUDIO_VOLUME_STEP;
  return Math.max(0, Math.min(1, Number(next.toFixed(2))));
}

export function computeAudioMixerPopoverRect(
  arenaRect: LayoutRect,
  anchorRightX: number,
  anchorTopY: number
): LayoutRect {
  const margin = 8;
  const maxW = Math.max(AUDIO_POPOVER_MIN_WIDTH, arenaRect.width - margin * 2);
  const width = Math.min(AUDIO_POPOVER_MAX_WIDTH, maxW);
  const height = Math.min(AUDIO_POPOVER_HEIGHT, Math.max(256, arenaRect.height - margin * 2));

  const minX = arenaRect.x + margin;
  const maxX = Math.max(minX, arenaRect.x + arenaRect.width - width - margin);
  const x = Math.round(Math.max(minX, Math.min(maxX, anchorRightX - width)));

  const minY = arenaRect.y + margin;
  const maxY = Math.max(minY, arenaRect.y + arenaRect.height - height - margin);
  const y = Math.round(Math.max(minY, Math.min(maxY, anchorTopY)));

  return { x, y, width, height };
}

export function drawTacticalCornerBrackets(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  len = 8
): void {
  drawPixelCornerBrackets(g, x, y, w, h, color, len);
}

interface PopoverButton {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  enabled: boolean;
}

interface MixerRowUi {
  readonly kind: 'master' | AudioChannel;
  readonly titleText: Phaser.GameObjects.Text;
  readonly pctText: Phaser.GameObjects.Text;
  readonly muteBtn: PopoverButton;
  readonly minusBtn: PopoverButton;
  readonly plusBtn: PopoverButton;
  readonly barZone: Phaser.GameObjects.Zone;
  barX: number;
  barW: number;
  readonly accentHex: string;
}

export interface AudioMixerPopoverCallbacks {
  readonly onToggleGlobalMute: () => void;
  readonly onChanged: () => void;
}

export class AudioMixerPopover {
  private readonly scene: Phaser.Scene;
  private readonly callbacks: AudioMixerPopoverCallbacks;
  private readonly container: Phaser.GameObjects.Container;
  private readonly backdropZone: Phaser.GameObjects.Zone;
  private readonly panelBlockerZone: Phaser.GameObjects.Zone;
  private readonly bg: Phaser.GameObjects.Graphics;
  private readonly titleText: Phaser.GameObjects.Text;
  private readonly closeBtn: PopoverButton;
  private readonly rows: MixerRowUi[] = [];
  private readonly shakeLabelText: Phaser.GameObjects.Text;
  private readonly shakeBtn: PopoverButton;

  private open = false;
  private destroyed = false;
  private lastArenaRect: LayoutRect | null = null;
  private lastAnchorRightX = 0;
  private lastAnchorTopY = 0;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    callbacks: AudioMixerPopoverCallbacks
  ) {
    this.scene = scene;
    this.callbacks = callbacks;

    this.container = scene.add.container(0, 0).setVisible(false);
    parentContainer.add(this.container);

    this.backdropZone = scene.add
      .zone(0, 0, 100, 100)
      .setOrigin(0)
      .setInteractive({ useHandCursor: false });
    this.panelBlockerZone = scene.add
      .zone(0, 0, 100, 100)
      .setOrigin(0)
      .setInteractive({ useHandCursor: false });
    this.bg = scene.add.graphics();

    this.titleText = scene.add
      .text(
        0,
        0,
        'MEZCLADOR DE AUDIO',
        makePixelTextStyle(12, PALETTE.shipAndDrone, { variant: 'display', shadowOffset: 2 })
      )
      .setOrigin(0, 0.5);

    this.container.add([this.backdropZone, this.bg, this.panelBlockerZone, this.titleText]);

    this.backdropZone.on('pointerup', () => {
      if (!this.open || this.destroyed) return;
      this.close();
      spaceAudio.playUiClick();
      this.callbacks.onChanged();
    });

    this.closeBtn = this.createButton('✕', () => {
      this.close();
      spaceAudio.playUiClick();
      this.callbacks.onChanged();
    });

    this.rows.push(this.createRow('master', 'MAESTRO', PALETTE.shipAndDrone));
    for (const meta of AUDIO_MIXER_CHANNEL_META) {
      this.rows.push(this.createRow(meta.key, meta.label, meta.accent));
    }

    this.shakeLabelText = scene.add
      .text(0, 0, 'TEMBLOR PANTALLA', makePixelTextStyle(11, PALETTE.textPrimary))
      .setOrigin(0, 0.5);
    this.container.add(this.shakeLabelText);

    this.shakeBtn = this.createButton('ON', () => {
      spaceAudio.unlockFromUserGesture();
      setScreenShakeEnabled(!isScreenShakeEnabled());
      spaceAudio.playUiClick();
      this.rerenderIfPossible();
      this.callbacks.onChanged();
    });

    this.syncInteractiveEnabled();
  }

  isOpen(): boolean {
    return this.open;
  }

  toggle(): boolean {
    if (this.open) {
      this.close();
    } else {
      this.openPopover();
    }
    return this.open;
  }

  openPopover(): void {
    if (this.destroyed || this.open) return;
    this.open = true;
    this.container.setVisible(true);
    this.syncInteractiveEnabled();
    this.rerenderIfPossible();
  }

  close(): void {
    if (this.destroyed || !this.open) return;
    this.open = false;
    this.container.setVisible(false);
    this.syncInteractiveEnabled();
  }

  layoutAndRender(arenaRect: LayoutRect, anchorRightX: number, anchorTopY: number): void {
    if (this.destroyed) return;
    this.lastArenaRect = arenaRect;
    this.lastAnchorRightX = anchorRightX;
    this.lastAnchorTopY = anchorTopY;

    if (!this.open) {
      this.container.setVisible(false);
      this.syncInteractiveEnabled();
      return;
    }

    this.container.setVisible(true);
    this.syncInteractiveEnabled();

    const rect = computeAudioMixerPopoverRect(arenaRect, anchorRightX, anchorTopY);
    this.backdropZone.setPosition(arenaRect.x, arenaRect.y).setSize(arenaRect.width, arenaRect.height);
    this.panelBlockerZone.setPosition(rect.x, rect.y).setSize(rect.width, rect.height);

    const mix = spaceAudio.getMixSettings();
    this.drawPanelChrome(arenaRect, rect, mix);
    this.layoutAndDrawHeader(rect);
    this.layoutAndDrawRows(rect, mix);
    this.layoutAndDrawShakeRow(rect);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.open = false;
    this.container.destroy(true);
  }

  private rerenderIfPossible(): void {
    if (!this.lastArenaRect) return;
    this.layoutAndRender(this.lastArenaRect, this.lastAnchorRightX, this.lastAnchorTopY);
  }

  private syncInteractiveEnabled(): void {
    const active = this.open && !this.destroyed;
    this.setZoneEnabled(this.backdropZone, active);
    this.setZoneEnabled(this.panelBlockerZone, active);
    this.setZoneEnabled(this.closeBtn.zone, active);
    this.setZoneEnabled(this.shakeBtn.zone, active);
    for (const row of this.rows) {
      this.setZoneEnabled(row.muteBtn.zone, active);
      this.setZoneEnabled(row.minusBtn.zone, active);
      this.setZoneEnabled(row.plusBtn.zone, active);
      this.setZoneEnabled(row.barZone, active);
    }
  }

  private setZoneEnabled(zone: Phaser.GameObjects.Zone, enabled: boolean): void {
    if (zone.input) {
      zone.input.enabled = enabled;
    }
  }

  private createButton(initialLabel: string, onClick: () => void): PopoverButton {
    const bg = this.scene.add.graphics();
    const label = this.scene.add
      .text(0, 0, initialLabel, makePixelTextStyle(12, PALETTE.textPrimary))
      .setOrigin(0.5);

    const zone = this.scene.add
      .zone(0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });

    this.container.add([bg, zone, label]);

    const btn: PopoverButton = {
      bg,
      zone,
      label,
      x: 0,
      y: 0,
      w: MIN_TOUCH_TARGET_PX,
      h: MIN_TOUCH_TARGET_PX,
      hovered: false,
      enabled: true,
    };

    zone.on('pointerover', () => {
      if (!this.open || this.destroyed) return;
      btn.hovered = true;
      this.rerenderIfPossible();
    });
    zone.on('pointerout', () => {
      if (!btn.hovered) return;
      btn.hovered = false;
      this.rerenderIfPossible();
    });
    zone.on('pointerup', () => {
      if (!this.open || !btn.enabled || this.destroyed) return;
      onClick();
    });

    return btn;
  }

  private createRow(kind: 'master' | AudioChannel, label: string, accentHex: string): MixerRowUi {
    const titleText = this.scene.add
      .text(
        0,
        0,
        label,
        makePixelTextStyle(11, PALETTE.textPrimary, {
          variant: kind === 'master' ? 'display' : 'body',
        })
      )
      .setOrigin(0, 0.5);

    const pctText = this.scene.add
      .text(0, 0, '100%', makePixelTextStyle(10, accentHex))
      .setOrigin(1, 0.5);

    const muteBtn = this.createButton('ON', () => {
      spaceAudio.unlockFromUserGesture();
      if (kind === 'master') {
        this.callbacks.onToggleGlobalMute();
      } else {
        spaceAudio.toggleChannelMuted(kind);
      }
      spaceAudio.playUiClick();
      this.rerenderIfPossible();
      this.callbacks.onChanged();
    });

    const minusBtn = this.createButton('−', () => {
      this.adjustRowVolume(kind, -1);
    });

    const plusBtn = this.createButton('+', () => {
      this.adjustRowVolume(kind, 1);
    });

    const barZone = this.scene.add
      .zone(0, 0, 120, MIN_TOUCH_TARGET_PX)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });

    this.container.add([barZone, titleText, pctText]);

    const row: MixerRowUi = {
      kind,
      titleText,
      pctText,
      muteBtn,
      minusBtn,
      plusBtn,
      barZone,
      barX: 0,
      barW: 120,
      accentHex,
    };

    barZone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!this.open || this.destroyed) return;
      const ratio = Math.max(0, Math.min(1, (pointer.x - row.barX) / Math.max(1, row.barW)));
      const segIndex = Math.min(3, Math.floor(ratio * 4));
      this.setRowVolume(kind, (segIndex + 1) * AUDIO_VOLUME_STEP);
    });

    return row;
  }

  private adjustRowVolume(kind: 'master' | AudioChannel, delta: -1 | 1): void {
    const mix = spaceAudio.getMixSettings();
    const current = kind === 'master' ? mix.masterVolume : mix.channels[kind].volume;
    this.setRowVolume(kind, stepAudioVolume(current, delta));
  }

  private setRowVolume(kind: 'master' | AudioChannel, volume: number): void {
    spaceAudio.unlockFromUserGesture();
    if (kind === 'master') {
      spaceAudio.setMasterVolume(volume);
    } else {
      spaceAudio.setChannelVolume(kind, volume);
    }
    spaceAudio.playUiClick();
    this.rerenderIfPossible();
    this.callbacks.onChanged();
  }

  private drawPanelChrome(
    arenaRect: LayoutRect,
    rect: LayoutRect,
    mix: AudioMixSettings
  ): void {
    const g = this.bg;
    g.clear();

    g.fillStyle(0x02040a, 0.35);
    g.fillRect(
      Math.round(arenaRect.x),
      Math.round(arenaRect.y),
      Math.round(arenaRect.width),
      Math.round(arenaRect.height)
    );

    drawPixelPanel(g, rect.x, rect.y, rect.width, rect.height, {
      fill: PIXEL_PALETTE.panelBg,
      fillAlpha: 0.98,
      bevelTop: PIXEL_PALETTE.bevelLightStrong,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      steppedCorners: true,
      rivets: true,
    });

    drawTacticalCornerBrackets(
      g,
      rect.x + 2,
      rect.y + 2,
      rect.width - 4,
      rect.height - 4,
      hexToInt(PALETTE.shipAndDrone),
      8
    );

    const headerBottomY = Math.round(rect.y + 52);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(Math.round(rect.x + 8), headerBottomY, Math.round(rect.width - 16), 2);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 1);
    g.fillRect(Math.round(rect.x + 8), headerBottomY + 2, Math.round(rect.width - 16), 1);

    const masterStripY = headerBottomY + 5;
    drawPixelPanel(g, rect.x + 8, masterStripY, rect.width - 16, 48, {
      fill: mix.muted ? 0x200e16 : PIXEL_PALETTE.panelBgAlt,
      bevelTop: mix.muted ? hexToInt(PALETTE.enemy) : PIXEL_PALETTE.bevelLight,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      accentColor: mix.muted ? hexToInt(PALETTE.enemy) : hexToInt(PALETTE.shipAndDrone),
    });

    const shakeDividerY = Math.round(rect.y + rect.height - 14 - MIN_TOUCH_TARGET_PX);
    g.fillStyle(PIXEL_PALETTE.outerBorder, 1);
    g.fillRect(Math.round(rect.x + 10), shakeDividerY, Math.round(rect.width - 20), 2);
    g.fillStyle(PIXEL_PALETTE.bevelLight, 0.85);
    g.fillRect(Math.round(rect.x + 10), shakeDividerY + 2, Math.round(rect.width - 20), 1);
  }

  private layoutAndDrawHeader(rect: LayoutRect): void {
    const padX = 12;
    const btnSize = MIN_TOUCH_TARGET_PX;
    this.titleText.setPosition(rect.x + padX, rect.y + 26);
    this.placeButton(
      this.closeBtn,
      rect.x + rect.width - padX - btnSize + 4,
      rect.y + 4,
      btnSize,
      btnSize
    );
    this.drawButton(this.closeBtn, '✕', 0x09101f, 0x223456, PALETTE.textPrimary, true);
  }

  private layoutAndDrawRows(rect: LayoutRect, mix: AudioMixSettings): void {
    const padX = 12;
    const innerW = rect.width - padX * 2;
    const muteW = 50;
    const stepW = MIN_TOUCH_TARGET_PX;
    const gap = 6;
    const barW = Math.max(64, innerW - muteW - stepW * 2 - gap * 3);

    const masterStartY = rect.y + 58;
    const channelStartY = masterStartY + 54;
    const shakeDividerY = Math.round(rect.y + rect.height - 14 - MIN_TOUCH_TARGET_PX);
    const availableChannelH = Math.max(138, shakeDividerY - 4 - channelStartY);
    const channelStepY = Math.floor(availableChannelH / 3);

    this.rows.forEach((row, index) => {
      const rowY = index === 0 ? masterStartY : channelStartY + (index - 1) * channelStepY;
      this.layoutAndDrawSingleRow(row, rect.x + padX, rowY, muteW, barW, stepW, gap, mix);
    });
  }

  private layoutAndDrawShakeRow(rect: LayoutRect): void {
    const padX = 12;
    const btnW = 58;
    const rowY = Math.round(rect.y + rect.height - 8 - MIN_TOUCH_TARGET_PX);
    const enabled = isScreenShakeEnabled();

    this.shakeLabelText.setPosition(
      Math.round(rect.x + padX),
      Math.round(rowY + MIN_TOUCH_TARGET_PX / 2)
    );
    this.shakeLabelText.setColor(enabled ? PALETTE.textPrimary : PALETTE.textSecondary);

    this.placeButton(
      this.shakeBtn,
      rect.x + rect.width - padX - btnW,
      rowY,
      btnW,
      MIN_TOUCH_TARGET_PX
    );
    this.drawButton(
      this.shakeBtn,
      enabled ? 'ON' : 'OFF',
      enabled ? 0x07232c : 0x2a1218,
      hexToInt(enabled ? PALETTE.positive : PALETTE.enemy),
      enabled ? PALETTE.positive : PALETTE.enemy,
      true
    );
  }

  private layoutAndDrawSingleRow(
    row: MixerRowUi,
    startX: number,
    rowY: number,
    muteW: number,
    barW: number,
    stepW: number,
    gap: number,
    mix: AudioMixSettings
  ): void {
    const rowH = MIN_TOUCH_TARGET_PX;
    const state =
      row.kind === 'master'
        ? { volume: mix.masterVolume, muted: mix.muted }
        : mix.channels[row.kind];
    const effectiveActive = row.kind === 'master' ? !mix.muted : !mix.muted && !state.muted;

    this.placeButton(row.muteBtn, startX, rowY, muteW, rowH);
    this.drawButton(
      row.muteBtn,
      state.muted ? 'OFF' : 'ON',
      state.muted ? 0x2a1218 : 0x07232c,
      hexToInt(state.muted ? PALETTE.enemy : PALETTE.positive),
      state.muted ? PALETTE.enemy : PALETTE.positive,
      true
    );

    const barX = startX + muteW + gap;
    row.barX = barX;
    row.barW = barW;
    row.barZone.setPosition(barX, rowY).setSize(barW, rowH);

    row.titleText.setPosition(barX, rowY + 12);
    row.titleText.setColor(effectiveActive ? PALETTE.textPrimary : PALETTE.textSecondary);

    const pctLabel = `${Math.round(state.volume * 100)}%`;
    const pctColor = state.muted
      ? PALETTE.enemy
      : effectiveActive
        ? row.accentHex
        : PALETTE.textSecondary;
    setTextCached(row.pctText, pctLabel, pctColor);
    row.pctText.setPosition(barX + barW, rowY + 12);

    this.drawVolumeSegments(
      barX,
      rowY + 25,
      barW,
      10,
      state.volume,
      effectiveActive ? hexToInt(row.accentHex) : 0x475569
    );

    const minusX = barX + barW + gap;
    const plusX = minusX + stepW + gap;
    const canDecrease = state.volume > 0;
    const canIncrease = state.volume < 1;

    this.placeButton(row.minusBtn, minusX, rowY, stepW, rowH);
    this.drawButton(
      row.minusBtn,
      '−',
      0x09101f,
      canDecrease ? 0x223456 : 0x141d30,
      canDecrease ? PALETTE.textPrimary : PALETTE.textSecondary,
      canDecrease
    );

    this.placeButton(row.plusBtn, plusX, rowY, stepW, rowH);
    this.drawButton(
      row.plusBtn,
      '+',
      0x09101f,
      canIncrease ? 0x223456 : 0x141d30,
      canIncrease ? PALETTE.textPrimary : PALETTE.textSecondary,
      canIncrease
    );
  }

  private drawVolumeSegments(
    x: number,
    y: number,
    w: number,
    h: number,
    volume: number,
    activeColor: number
  ): void {
    const segments = 4;
    const activeCount = Math.round(Math.max(0, Math.min(1, volume)) * segments);
    drawPixelBar(this.bg, x, y, w, h, activeCount / segments, activeColor, {
      segments,
      segmentGap: 3,
      frameWidth: 1,
    });
  }

  private placeButton(btn: PopoverButton, x: number, y: number, w: number, h: number): void {
    btn.x = Math.round(x);
    btn.y = Math.round(y);
    btn.w = Math.max(MIN_TOUCH_TARGET_PX, Math.round(w));
    btn.h = Math.max(MIN_TOUCH_TARGET_PX, Math.round(h));
    btn.zone.setPosition(btn.x, btn.y).setSize(btn.w, btn.h);
    btn.label.setPosition(Math.round(btn.x + btn.w / 2), Math.round(btn.y + btn.h / 2));
  }

  private drawButton(
    btn: PopoverButton,
    label: string,
    fillColor: number,
    borderColor: number,
    textColor: string,
    enabled: boolean
  ): void {
    btn.enabled = enabled;
    if (btn.zone.input) {
      btn.zone.input.cursor = enabled ? 'pointer' : 'not-allowed';
    }

    drawPixelButton(btn.bg, btn.x, btn.y, btn.w, btn.h, {
      fill: fillColor,
      bevelTop: btn.hovered && enabled ? hexToInt(PALETTE.shipAndDrone) : borderColor,
      accentColor: borderColor,
      enabled,
      hovered: btn.hovered,
      clear: true,
    });

    setTextCached(btn.label, label, textColor);
  }
}
