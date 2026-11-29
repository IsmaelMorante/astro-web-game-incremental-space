import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../game/types';

export const LAYOUT_BREAKPOINT_PX = 768;
export const MIN_TOUCH_TARGET_PX = 44;
export const PRIMARY_ACTION_BUTTON_PX = 56;
export const LANDSCAPE_DRAWER_RATIO = 0.34;
export const PORTRAIT_DECK_RATIO = 0.4;
export const PORTRAIT_DECK_EXPANDED_RATIO = 0.65;
export const PORTRAIT_THUMB_DECK_HEIGHT_PX = 72;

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

export interface LayoutOptions {
  readonly drawerOpen?: boolean;
  readonly portraitDrawerExpanded?: boolean;
}

export interface GameLayout {
  readonly width: number;
  readonly height: number;
  readonly mode: LayoutMode;
  readonly isTitle: boolean;
  readonly drawerOpen: boolean;
  readonly portraitDrawerExpanded: boolean;
  readonly arenaRect: LayoutRect;
  readonly panelRect: LayoutRect | null;
  readonly combatCapsuleRect: LayoutRect | null;
  readonly thumbDeckRect: LayoutRect | null;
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

function computeCombatCapsuleRect(arenaRect: LayoutRect): LayoutRect {
  const maxAvailableW = Math.max(160, arenaRect.width - 20);
  const width = Math.min(324, maxAvailableW);
  const height = 60;
  const x = Math.round(arenaRect.x + (arenaRect.width - width) / 2);
  const y = Math.max(arenaRect.y + 8, arenaRect.y + arenaRect.height - height - 10);

  return { x, y, width, height };
}

export function computeGameLayout(
  width: number,
  height: number,
  isTitle = false,
  options: LayoutOptions = {}
): GameLayout {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const mode: LayoutMode = safeWidth >= LAYOUT_BREAKPOINT_PX ? 'landscape' : 'portrait';
  const drawerOpen = options.drawerOpen ?? true;
  const portraitDrawerExpanded = options.portraitDrawerExpanded ?? false;

  if (isTitle) {
    const arenaRect: LayoutRect = { x: 0, y: 0, width: safeWidth, height: safeHeight };
    return {
      width: safeWidth,
      height: safeHeight,
      mode,
      isTitle: true,
      drawerOpen: false,
      portraitDrawerExpanded: false,
      arenaRect,
      panelRect: null,
      combatCapsuleRect: null,
      thumbDeckRect: null,
      arenaViewport: computeArenaViewport(arenaRect),
    };
  }

  if (mode === 'landscape') {
    const desiredPanelWidth = clamp(260, Math.round(safeWidth * LANDSCAPE_DRAWER_RATIO), safeWidth - 280);
    const panelWidth = drawerOpen ? desiredPanelWidth : 0;
    const arenaWidth = safeWidth - panelWidth;
    const arenaRect: LayoutRect = { x: 0, y: 0, width: arenaWidth, height: safeHeight };
    const panelRect: LayoutRect | null =
      drawerOpen && panelWidth > 0
        ? { x: arenaWidth, y: 0, width: panelWidth, height: safeHeight }
        : null;

    return {
      width: safeWidth,
      height: safeHeight,
      mode,
      isTitle: false,
      drawerOpen: panelRect !== null,
      portraitDrawerExpanded: false,
      arenaRect,
      panelRect,
      combatCapsuleRect: computeCombatCapsuleRect(arenaRect),
      thumbDeckRect: null,
      arenaViewport: computeArenaViewport(arenaRect),
    };
  }

  const deckRatio = portraitDrawerExpanded ? PORTRAIT_DECK_EXPANDED_RATIO : PORTRAIT_DECK_RATIO;
  const maxPanelHeight = safeHeight >= 300 ? safeHeight - 120 : safeHeight;
  const panelHeight = clamp(0, Math.round(safeHeight * deckRatio), maxPanelHeight);
  const arenaHeight = Math.max(0, safeHeight - panelHeight);
  const arenaRect: LayoutRect = { x: 0, y: 0, width: safeWidth, height: arenaHeight };
  const panelRect: LayoutRect = { x: 0, y: arenaHeight, width: safeWidth, height: panelHeight };
  const thumbDeckRect: LayoutRect = {
    x: 0,
    y: arenaHeight,
    width: safeWidth,
    height: Math.min(panelHeight, PORTRAIT_THUMB_DECK_HEIGHT_PX),
  };

  return {
    width: safeWidth,
    height: safeHeight,
    mode,
    isTitle: false,
    drawerOpen: true,
    portraitDrawerExpanded,
    arenaRect,
    panelRect,
    combatCapsuleRect: null,
    thumbDeckRect,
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
