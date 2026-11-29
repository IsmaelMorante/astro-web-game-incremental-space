import Phaser from 'phaser';

export const PIXEL_DISPLAY_FONT = '"Silkscreen", "JetBrains Mono", "Consolas", monospace';
export const PIXEL_FONT = '"JetBrains Mono", "Consolas", "Cascadia Mono", monospace';

export const PIXEL_PALETTE = {
  outerBorder: 0x050811,
  outerBorderHex: '#050811',
  panelBg: 0x0d1526,
  panelBgAlt: 0x131f36,
  panelBgDeep: 0x070c17,
  panelHeader: 0x09101f,
  bevelLight: 0x2c4268,
  bevelLightStrong: 0x334c75,
  bevelDark: 0x070c17,
  borderSlate: 0x1e2d4a,
  rivet: 0x334c75,
  cyan: 0x38bdf8,
  emerald: 0x10b981,
  amber: 0xf59e0b,
  crimson: 0xef4444,
  purple: 0xa855f7,
  gold: 0xfbbf24,
  disabledFill: 0x0d1526,
  disabledBevelTop: 0x1e2d4a,
  disabledBevelBottom: 0x060a14,
} as const;

export interface PixelTextStyleOptions {
  readonly variant?: 'display' | 'body';
  readonly bold?: boolean;
  readonly shadowOffset?: number;
  readonly align?: 'left' | 'center' | 'right';
}

export interface PixelPanelOptions {
  readonly fill?: number;
  readonly fillAlpha?: number;
  readonly outerBorder?: number;
  readonly bevelTop?: number;
  readonly bevelBottom?: number;
  readonly innerBorder?: number;
  readonly accentColor?: number;
  readonly accentSide?: 'left' | 'top';
  readonly steppedCorners?: boolean;
  readonly rivets?: boolean;
  readonly clear?: boolean;
}

export interface PixelButtonOptions {
  readonly fill?: number;
  readonly fillAlpha?: number;
  readonly outerBorder?: number;
  readonly bevelTop?: number;
  readonly bevelBottom?: number;
  readonly accentColor?: number;
  readonly accentBarColor?: number;
  readonly enabled?: boolean;
  readonly hovered?: boolean;
  readonly active?: boolean;
  readonly progressRatio?: number;
  readonly progressColor?: number;
  readonly dotColor?: number;
  readonly clear?: boolean;
}

export interface PixelBarOptions {
  readonly segments?: number;
  readonly segmentGap?: number;
  readonly trackColor?: number;
  readonly frameColor?: number;
  readonly highlightColor?: number;
  readonly frameWidth?: number;
}

export function makePixelTextStyle(
  fontSizePx: number,
  color = '#F8FAFC',
  opts: PixelTextStyleOptions = {}
): Phaser.Types.GameObjects.Text.TextStyle {
  const variant = opts.variant ?? 'body';
  const rounded = Math.round(fontSizePx);
  const size = variant === 'display' ? Math.max(11, rounded) : Math.max(11, rounded + 1);
  const shadowOffset = size <= 11 ? 0 : (opts.shadowOffset ?? 1);
  return {
    fontFamily: variant === 'display' ? PIXEL_DISPLAY_FONT : PIXEL_FONT,
    fontSize: `${size}px`,
    fontStyle: opts.bold === false ? 'normal' : 'bold',
    color,
    resolution: 2,
    ...(opts.align ? { align: opts.align } : {}),
    ...(shadowOffset > 0
      ? {
          shadow: {
            offsetX: shadowOffset,
            offsetY: shadowOffset,
            color: PIXEL_PALETTE.outerBorderHex,
            blur: 0,
            fill: true,
            stroke: false,
          },
        }
      : {}),
  };
}

export function parsePixelFontSize(size: number | string, fallback = 11): number {
  if (typeof size === 'number' && Number.isFinite(size)) {
    return Math.max(8, Math.round(size));
  }
  const parsed = Number.parseFloat(String(size));
  return Number.isFinite(parsed) ? Math.max(8, Math.round(parsed)) : fallback;
}

export function mixPixelColor(color: number, target: number, ratio: number): number {
  const t = Math.max(0, Math.min(1, ratio));
  const r1 = (color >> 16) & 0xff;
  const g1 = (color >> 8) & 0xff;
  const b1 = color & 0xff;
  const r2 = (target >> 16) & 0xff;
  const g2 = (target >> 8) & 0xff;
  const b2 = target & 0xff;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return (r << 16) | (g << 8) | b;
}

export function drawPixelPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: PixelPanelOptions = {}
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const pw = Math.max(6, Math.round(w));
  const ph = Math.max(6, Math.round(h));

  if (opts.clear) g.clear();

  const fill = opts.fill ?? PIXEL_PALETTE.panelBg;
  const fillAlpha = opts.fillAlpha ?? 0.98;
  const outer = opts.outerBorder ?? PIXEL_PALETTE.outerBorder;
  const bevelTop = opts.bevelTop ?? PIXEL_PALETTE.bevelLight;
  const bevelBottom = opts.bevelBottom ?? PIXEL_PALETTE.bevelDark;

  if (opts.steppedCorners && pw >= 12 && ph >= 12) {
    g.fillStyle(fill, fillAlpha);
    g.fillRect(px + 2, py + 2, pw - 4, ph - 4);
    drawSteppedOuterBorder(g, px, py, pw, ph, outer);
    drawInnerBevel(g, px + 2, py + 2, pw - 4, ph - 4, bevelTop, bevelBottom, 1, 2);
  } else {
    g.fillStyle(fill, fillAlpha);
    g.fillRect(px, py, pw, ph);
    drawRectFrame(g, px, py, pw, ph, 2, outer);
    drawInnerBevel(g, px + 2, py + 2, pw - 4, ph - 4, bevelTop, bevelBottom, 1, 0);
  }

  if (opts.innerBorder !== undefined && pw > 6 && ph > 6) {
    g.lineStyle(1, opts.innerBorder, 0.9);
    g.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
  }

  if (opts.accentColor !== undefined && pw > 8 && ph > 8) {
    g.fillStyle(opts.accentColor, 1);
    if (opts.accentSide === 'top') {
      g.fillRect(px + 2, py + 2, pw - 4, 2);
    } else {
      g.fillRect(px + 2, py + 2, 2, ph - 4);
    }
  }

  if (opts.rivets && pw >= 24 && ph >= 24) {
    drawPanelRivets(g, px, py, pw, ph);
  }
}

export function drawPixelButton(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: PixelButtonOptions = {}
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const bw = Math.max(8, Math.round(w));
  const bh = Math.max(8, Math.round(h));

  if (opts.clear) g.clear();

  const enabled = opts.enabled ?? true;
  const fill = opts.fill ?? (enabled ? PIXEL_PALETTE.panelBgAlt : PIXEL_PALETTE.disabledFill);
  const fillAlpha = opts.fillAlpha ?? (enabled ? 0.98 : 0.88);
  const outer = opts.outerBorder ?? PIXEL_PALETTE.outerBorder;

  const defaultTop = enabled
    ? opts.active || opts.hovered
      ? (opts.accentColor ?? PIXEL_PALETTE.cyan)
      : mixPixelColor(fill, 0xffffff, 0.24)
    : PIXEL_PALETTE.disabledBevelTop;
  const defaultBottom = enabled
    ? mixPixelColor(fill, PIXEL_PALETTE.outerBorder, 0.5)
    : PIXEL_PALETTE.disabledBevelBottom;

  const bevelTop = opts.bevelTop ?? defaultTop;
  const bevelBottom = opts.bevelBottom ?? defaultBottom;

  g.fillStyle(fill, fillAlpha);
  g.fillRect(bx, by, bw, bh);
  drawRectFrame(g, bx, by, bw, bh, 2, outer);

  const ix = bx + 2;
  const iy = by + 2;
  const iw = Math.max(2, bw - 4);
  const ih = Math.max(2, bh - 4);
  const relief = iw >= 8 && ih >= 8 ? 2 : 1;
  drawInnerBevel(g, ix, iy, iw, ih, bevelTop, bevelBottom, relief, 0);

  if (opts.hovered && enabled && iw > 4) {
    g.fillStyle(opts.accentColor ?? PIXEL_PALETTE.cyan, 0.9);
    g.fillRect(ix, iy, iw, 1);
  }

  if (opts.accentBarColor !== undefined && enabled && iw > 6 && ih > 6) {
    g.fillStyle(opts.accentBarColor, 1);
    g.fillRect(ix + 2, iy + ih - 3, Math.max(2, iw - 4), 2);
  }

  if (opts.progressRatio !== undefined && iw > 8 && ih > 8) {
    drawPixelBar(
      g,
      bx + 5,
      by + bh - 8,
      Math.max(6, bw - 10),
      4,
      opts.progressRatio,
      opts.progressColor ?? opts.accentColor ?? PIXEL_PALETTE.cyan,
      { frameWidth: 1 }
    );
  }

  if (opts.dotColor !== undefined) {
    const dx = bx + bw - 9;
    const dy = by + 5;
    g.fillStyle(outer, 1);
    g.fillRect(dx - 1, dy - 1, 5, 5);
    g.fillStyle(opts.dotColor, 1);
    g.fillRect(dx, dy, 3, 3);
  }
}

export function drawPixelBar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fillColor: number,
  opts: PixelBarOptions = {}
): void {
  const bx = Math.round(x);
  const by = Math.round(y);
  const bw = Math.max(4, Math.round(w));
  const bh = Math.max(3, Math.round(h));
  const clamped = Math.max(0, Math.min(1, ratio));

  const frameW = opts.frameWidth ?? (bh >= 8 ? 2 : 1);
  const frameColor = opts.frameColor ?? PIXEL_PALETTE.outerBorder;
  const trackColor = opts.trackColor ?? PIXEL_PALETTE.panelBgDeep;
  const highlight = opts.highlightColor ?? mixPixelColor(fillColor, 0xffffff, 0.34);

  g.fillStyle(frameColor, 1);
  g.fillRect(bx, by, bw, bh);

  const ix = bx + frameW;
  const iy = by + frameW;
  const iw = Math.max(1, bw - frameW * 2);
  const ih = Math.max(1, bh - frameW * 2);

  g.fillStyle(trackColor, 1);
  g.fillRect(ix, iy, iw, ih);

  const segments = opts.segments ?? 0;
  if (segments > 1) {
    const gap = opts.segmentGap ?? 2;
    const segW = Math.max(2, Math.floor((iw - gap * (segments - 1)) / segments));
    const filledFloat = clamped * segments;

    for (let i = 0; i < segments; i++) {
      const sx = Math.round(ix + i * (segW + gap));
      if (sx >= ix + iw) break;
      const sw = i === segments - 1 ? Math.max(1, ix + iw - sx) : Math.min(segW, ix + iw - sx);
      g.fillStyle(0x162238, 1);
      g.fillRect(sx, iy, sw, ih);

      if (filledFloat > i) {
        const frac = Math.min(1, filledFloat - i);
        const fw = Math.max(1, Math.round(sw * frac));
        g.fillStyle(fillColor, 1);
        g.fillRect(sx, iy, fw, ih);
        if (ih >= 2) {
          g.fillStyle(highlight, 1);
          g.fillRect(sx, iy, fw, 1);
        }
      }
    }
    return;
  }

  if (clamped > 0) {
    const fw = Math.max(1, Math.round(iw * clamped));
    g.fillStyle(fillColor, 1);
    g.fillRect(ix, iy, fw, ih);
    if (ih >= 2) {
      g.fillStyle(highlight, 1);
      g.fillRect(ix, iy, fw, 1);
    }
  }
}

export function drawPixelCornerBrackets(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  len = 8
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const pw = Math.round(w);
  const ph = Math.round(h);
  const l = Math.max(2, Math.round(len));

  g.lineStyle(2, color, 1);
  g.beginPath();
  g.moveTo(px, py + l);
  g.lineTo(px, py);
  g.lineTo(px + l, py);
  g.moveTo(px + pw - l, py);
  g.lineTo(px + pw, py);
  g.lineTo(px + pw, py + l);
  g.moveTo(px, py + ph - l);
  g.lineTo(px, py + ph);
  g.lineTo(px + l, py + ph);
  g.moveTo(px + pw - l, py + ph);
  g.lineTo(px + pw, py + ph);
  g.lineTo(px + pw, py + ph - l);
  g.strokePath();
}

function drawRectFrame(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number,
  color: number
): void {
  g.fillStyle(color, 1);
  g.fillRect(x, y, w, thickness);
  g.fillRect(x, y + h - thickness, w, thickness);
  g.fillRect(x, y, thickness, h);
  g.fillRect(x + w - thickness, y, thickness, h);
}

function drawSteppedOuterBorder(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number
): void {
  g.fillStyle(color, 1);
  g.fillRect(x + 2, y, w - 4, 2);
  g.fillRect(x + 2, y + h - 2, w - 4, 2);
  g.fillRect(x, y + 2, 2, h - 4);
  g.fillRect(x + w - 2, y + 2, 2, h - 4);
  g.fillRect(x + 2, y + 2, 2, 2);
  g.fillRect(x + w - 4, y + 2, 2, 2);
  g.fillRect(x + 2, y + h - 4, 2, 2);
  g.fillRect(x + w - 4, y + h - 4, 2, 2);
}

function drawInnerBevel(
  g: Phaser.GameObjects.Graphics,
  ix: number,
  iy: number,
  iw: number,
  ih: number,
  topColor: number,
  bottomColor: number,
  thickness: number,
  cornerTrim: number
): void {
  if (iw <= cornerTrim * 2 || ih <= cornerTrim * 2) return;
  g.fillStyle(topColor, 1);
  g.fillRect(ix + cornerTrim, iy, iw - cornerTrim * 2, thickness);
  g.fillRect(ix, iy + cornerTrim, thickness, ih - cornerTrim * 2);
  g.fillStyle(bottomColor, 1);
  g.fillRect(ix + cornerTrim, iy + ih - thickness, iw - cornerTrim * 2, thickness);
  g.fillRect(ix + iw - thickness, iy + cornerTrim, thickness, ih - cornerTrim * 2);
}

function drawPanelRivets(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  g.fillStyle(PIXEL_PALETTE.rivet, 1);
  g.fillRect(x + 5, y + 5, 2, 2);
  g.fillRect(x + w - 7, y + 5, 2, 2);
  g.fillRect(x + 5, y + h - 7, 2, 2);
  g.fillRect(x + w - 7, y + h - 7, 2, 2);
}
