import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../game/types';

export const LAYOUT_BREAKPOINT_PX = 640;

export type LayoutMode = 'landscape' | 'portrait';

export interface LayoutRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ArenaViewport {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
}

export interface GameLayout {
  readonly width: number;
  readonly height: number;
  readonly mode: LayoutMode;
  readonly isTitle: boolean;
  readonly arenaRect: LayoutRect;
  readonly panelRect: LayoutRect | null;
  readonly arenaViewport: ArenaViewport;
}

function clamp(min: number, value: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computeArenaViewport(arenaRect: LayoutRect): ArenaViewport {
  const scale = Math.min(arenaRect.width / LOGICAL_WIDTH, arenaRect.height / LOGICAL_HEIGHT);
  const vpWidth = LOGICAL_WIDTH * scale;
  const vpHeight = LOGICAL_HEIGHT * scale;

  return {
    scale,
    offsetX: arenaRect.x + (arenaRect.width - vpWidth) / 2,
    offsetY: arenaRect.y + (arenaRect.height - vpHeight) / 2,
    width: vpWidth,
    height: vpHeight,
  };
}

export function computeGameLayout(width: number, height: number, isTitle = false): GameLayout {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const mode: LayoutMode = safeWidth >= LAYOUT_BREAKPOINT_PX ? 'landscape' : 'portrait';

  if (isTitle) {
    const arenaRect: LayoutRect = { x: 0, y: 0, width: safeWidth, height: safeHeight };
    return {
      width: safeWidth,
      height: safeHeight,
      mode,
      isTitle: true,
      arenaRect,
      panelRect: null,
      arenaViewport: computeArenaViewport(arenaRect),
    };
  }

  if (mode === 'landscape') {
    const desiredPanelWidth = clamp(300, Math.round(safeWidth * 0.34), 410);
    const panelWidth = Math.min(desiredPanelWidth, Math.max(0, safeWidth - 280));
    const arenaWidth = safeWidth - panelWidth;
    const arenaRect: LayoutRect = { x: 0, y: 0, width: arenaWidth, height: safeHeight };
    const panelRect: LayoutRect = { x: arenaWidth, y: 0, width: panelWidth, height: safeHeight };

    return {
      width: safeWidth,
      height: safeHeight,
      mode,
      isTitle: false,
      arenaRect,
      panelRect,
      arenaViewport: computeArenaViewport(arenaRect),
    };
  }

  const desiredArenaHeight = clamp(240, Math.round(safeHeight * 0.44), 420);
  const arenaHeight = Math.min(desiredArenaHeight, Math.max(0, safeHeight - 200));
  const panelHeight = Math.max(0, safeHeight - arenaHeight);
  const arenaRect: LayoutRect = { x: 0, y: 0, width: safeWidth, height: arenaHeight };
  const panelRect: LayoutRect = { x: 0, y: arenaHeight, width: safeWidth, height: panelHeight };

  return {
    width: safeWidth,
    height: safeHeight,
    mode,
    isTitle: false,
    arenaRect,
    panelRect,
    arenaViewport: computeArenaViewport(arenaRect),
  };
}

export function screenToArena(
  x: number,
  y: number,
  layout: GameLayout
): { x: number; y: number } | null {
  const { arenaRect, arenaViewport } = layout;
  if (arenaViewport.scale <= 0) return null;

  const insideArena =
    x >= arenaRect.x &&
    x <= arenaRect.x + arenaRect.width &&
    y >= arenaRect.y &&
    y <= arenaRect.y + arenaRect.height;

  if (!insideArena) return null;

  return {
    x: (x - arenaViewport.offsetX) / arenaViewport.scale,
    y: (y - arenaViewport.offsetY) / arenaViewport.scale,
  };
}
