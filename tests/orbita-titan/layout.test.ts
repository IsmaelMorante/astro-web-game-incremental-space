import { describe, expect, it } from 'vitest';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../src/features/orbita-titan/game/types';
import {
  LANDSCAPE_DRAWER_RATIO,
  LAYOUT_BREAKPOINT_PX,
  MIN_TOUCH_TARGET_PX,
  PORTRAIT_DECK_EXPANDED_RATIO,
  PORTRAIT_DECK_RATIO,
  PORTRAIT_THUMB_DECK_HEIGHT_PX,
  PRIMARY_ACTION_BUTTON_PX,
  computeGameLayout,
  screenToArena,
} from '../../src/features/orbita-titan/phaser/layout';

interface NodeFsLike {
  readFileSync(path: URL, encoding: 'utf8'): string;
}

function isNodeFsLike(value: unknown): value is NodeFsLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    'readFileSync' in value &&
    typeof value.readFileSync === 'function'
  );
}

async function readIndexHtml(): Promise<string> {
  const fsSpecifier = 'node:fs';
  const loaded: unknown = await import(/* @vite-ignore */ fsSpecifier);
  if (!isNodeFsLike(loaded)) {
    throw new Error('node:fs runtime module does not expose readFileSync');
  }
  return loaded.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
}

describe('Órbita Titán — Layout responsivo Opción A (H5.1 / R1, R3, R7)', () => {
  it('H5.1: define breakpoint en 768 px y objetivo táctil mínimo >= 44 px', () => {
    expect(LAYOUT_BREAKPOINT_PX).toBe(768);
    expect(MIN_TOUCH_TARGET_PX).toBeGreaterThanOrEqual(44);
    expect(PRIMARY_ACTION_BUTTON_PX).toBe(56);
    expect(PRIMARY_ACTION_BUTTON_PX).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
  });

  it('H5.1 / R7: en modo apaisado (>= 768 px) aplica split 66 %-34 % y Combat Capsule dentro de la arena', () => {
    const layout = computeGameLayout(1280, 720, false);

    expect(layout.mode).toBe('landscape');
    expect(layout.isTitle).toBe(false);
    expect(layout.drawerOpen).toBe(true);
    expect(layout.portraitDrawerExpanded).toBe(false);
    expect(layout.thumbDeckRect).toBeNull();

    expect(layout.arenaRect).toEqual({ x: 0, y: 0, width: 845, height: 720 });
    expect(layout.panelRect).toEqual({ x: 845, y: 0, width: 435, height: 720 });
    expect(layout.arenaRect.width + (layout.panelRect?.width ?? 0)).toBe(1280);
    expect((layout.panelRect?.width ?? 0) / layout.width).toBeCloseTo(LANDSCAPE_DRAWER_RATIO, 2);
    expect(layout.arenaRect.width / layout.width).toBeCloseTo(1 - LANDSCAPE_DRAWER_RATIO, 2);

    const capsule = layout.combatCapsuleRect;
    expect(capsule).not.toBeNull();
    expect(capsule?.width).toBe(324);
    expect(capsule?.height).toBe(60);
    expect(capsule?.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    if (capsule) {
      expect(capsule.x).toBeGreaterThanOrEqual(layout.arenaRect.x);
      expect(capsule.y).toBeGreaterThanOrEqual(layout.arenaRect.y);
      expect(capsule.x + capsule.width).toBeLessThanOrEqual(
        layout.arenaRect.x + layout.arenaRect.width
      );
      expect(capsule.y + capsule.height).toBeLessThanOrEqual(
        layout.arenaRect.y + layout.arenaRect.height
      );
      const capsuleCenter = capsule.x + capsule.width / 2;
      const arenaCenter = layout.arenaRect.x + layout.arenaRect.width / 2;
      expect(Math.abs(capsuleCenter - arenaCenter)).toBeLessThanOrEqual(1);
    }
  });

  it('H5.1 / R7: en modo apaisado con drawer cerrado la arena es full-bleed y mantiene Combat Capsule centrada', () => {
    const fullBleed = computeGameLayout(1280, 720, false, { drawerOpen: false });

    expect(fullBleed.mode).toBe('landscape');
    expect(fullBleed.drawerOpen).toBe(false);
    expect(fullBleed.panelRect).toBeNull();
    expect(fullBleed.thumbDeckRect).toBeNull();
    expect(fullBleed.arenaRect).toEqual({ x: 0, y: 0, width: 1280, height: 720 });

    expect(fullBleed.combatCapsuleRect).toEqual({
      x: 478,
      y: 650,
      width: 324,
      height: 60,
    });
  });

  it('H5.1 / R7: en modo vertical (< 768 px) aplica 60 % arena / 40 % Thumb-Zone Split Deck con botones 56x56 px', () => {
    const layout = computeGameLayout(390, 844, false);

    expect(layout.mode).toBe('portrait');
    expect(layout.isTitle).toBe(false);
    expect(layout.drawerOpen).toBe(true);
    expect(layout.portraitDrawerExpanded).toBe(false);
    expect(layout.combatCapsuleRect).toBeNull();

    expect(layout.arenaRect).toEqual({ x: 0, y: 0, width: 390, height: 506 });
    expect(layout.panelRect).toEqual({ x: 0, y: 506, width: 390, height: 338 });
    expect(layout.arenaRect.height + (layout.panelRect?.height ?? 0)).toBe(844);
    expect((layout.panelRect?.height ?? 0) / layout.height).toBeCloseTo(PORTRAIT_DECK_RATIO, 2);
    expect(layout.arenaRect.height / layout.height).toBeCloseTo(1 - PORTRAIT_DECK_RATIO, 2);

    expect(layout.thumbDeckRect).toEqual({
      x: 0,
      y: 506,
      width: 390,
      height: PORTRAIT_THUMB_DECK_HEIGHT_PX,
    });
    expect(PRIMARY_ACTION_BUTTON_PX).toBe(56);
    expect(layout.thumbDeckRect?.height).toBeGreaterThanOrEqual(PRIMARY_ACTION_BUTTON_PX);
  });

  it('H5.1 / R7: en modo vertical la expansión del drawer pasa del 40 % al 65 %', () => {
    const collapsed = computeGameLayout(390, 844, false, { portraitDrawerExpanded: false });
    const expanded = computeGameLayout(390, 844, false, { portraitDrawerExpanded: true });

    expect(collapsed.portraitDrawerExpanded).toBe(false);
    expect((collapsed.panelRect?.height ?? 0) / collapsed.height).toBeCloseTo(
      PORTRAIT_DECK_RATIO,
      2
    );

    expect(expanded.portraitDrawerExpanded).toBe(true);
    expect(expanded.arenaRect).toEqual({ x: 0, y: 0, width: 390, height: 295 });
    expect(expanded.panelRect).toEqual({ x: 0, y: 295, width: 390, height: 549 });
    expect(expanded.arenaRect.height + (expanded.panelRect?.height ?? 0)).toBe(844);
    expect((expanded.panelRect?.height ?? 0) / expanded.height).toBeCloseTo(
      PORTRAIT_DECK_EXPANDED_RATIO,
      2
    );
    expect(expanded.thumbDeckRect).toEqual({
      x: 0,
      y: 295,
      width: 390,
      height: PORTRAIT_THUMB_DECK_HEIGHT_PX,
    });
  });

  it('H5.1 / R7: aplica exactamente la frontera del breakpoint en 767 px vs 768 px', () => {
    const at767 = computeGameLayout(767, 800, false);
    expect(at767.mode).toBe('portrait');
    expect(at767.panelRect).not.toBeNull();
    expect(at767.panelRect?.x).toBe(0);
    expect(at767.panelRect?.y).toBe(at767.arenaRect.height);
    expect(at767.thumbDeckRect).not.toBeNull();
    expect(at767.combatCapsuleRect).toBeNull();

    const at768 = computeGameLayout(768, 800, false);
    expect(at768.mode).toBe('landscape');
    expect(at768.panelRect).not.toBeNull();
    expect(at768.panelRect?.x).toBe(at768.arenaRect.width);
    expect(at768.panelRect?.y).toBe(0);
    expect(at768.combatCapsuleRect).not.toBeNull();
    expect(at768.thumbDeckRect).toBeNull();
  });

  it('R3, R7: con isTitle = true oculta el panel (panelRect === null) y la arena ocupa el 100 %', () => {
    const desktopTitle = computeGameLayout(1280, 720, true);
    expect(desktopTitle.isTitle).toBe(true);
    expect(desktopTitle.mode).toBe('landscape');
    expect(desktopTitle.drawerOpen).toBe(false);
    expect(desktopTitle.panelRect).toBeNull();
    expect(desktopTitle.combatCapsuleRect).toBeNull();
    expect(desktopTitle.thumbDeckRect).toBeNull();
    expect(desktopTitle.arenaRect).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
    expect(desktopTitle.arenaViewport.scale).toBeCloseTo(1.2, 6);
    expect(desktopTitle.arenaViewport.offsetX).toBeCloseTo(100, 6);
    expect(desktopTitle.arenaViewport.offsetY).toBe(0);

    const mobileTitle = computeGameLayout(390, 844, true);
    expect(mobileTitle.isTitle).toBe(true);
    expect(mobileTitle.mode).toBe('portrait');
    expect(mobileTitle.panelRect).toBeNull();
    expect(mobileTitle.combatCapsuleRect).toBeNull();
    expect(mobileTitle.thumbDeckRect).toBeNull();
    expect(mobileTitle.arenaRect).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  });

  it('R1, R7: arenaViewport mantiene relación 3:2 (900x600) centrada dentro de arenaRect', () => {
    const cases: ReadonlyArray<readonly [number, number, boolean]> = [
      [1280, 720, false],
      [1280, 720, true],
      [768, 800, false],
      [390, 844, false],
      [390, 844, true],
    ];

    for (const [width, height, isTitle] of cases) {
      const layout = computeGameLayout(width, height, isTitle);
      const { arenaRect, arenaViewport } = layout;

      expect(arenaViewport.width / arenaViewport.height).toBeCloseTo(
        LOGICAL_WIDTH / LOGICAL_HEIGHT,
        6
      );
      expect(arenaViewport.width).toBeCloseTo(LOGICAL_WIDTH * arenaViewport.scale, 6);
      expect(arenaViewport.height).toBeCloseTo(LOGICAL_HEIGHT * arenaViewport.scale, 6);
      expect(arenaViewport.offsetX).toBeCloseTo(
        arenaRect.x + (arenaRect.width - arenaViewport.width) / 2,
        6
      );
      expect(arenaViewport.offsetY).toBeCloseTo(
        arenaRect.y + (arenaRect.height - arenaViewport.height) / 2,
        6
      );
    }
  });

  it('R7: screenToArena convierte puntos dentro de la arena y devuelve null fuera de ella', () => {
    const landscape = computeGameLayout(1280, 720, false);
    const { arenaViewport } = landscape;

    const centerX = arenaViewport.offsetX + arenaViewport.width / 2;
    const centerY = arenaViewport.offsetY + arenaViewport.height / 2;
    const centerPoint = screenToArena(centerX, centerY, landscape);
    expect(centerPoint).not.toBeNull();
    expect(centerPoint?.x).toBeCloseTo(LOGICAL_WIDTH / 2, 6);
    expect(centerPoint?.y).toBeCloseTo(LOGICAL_HEIGHT / 2, 6);

    const originPoint = screenToArena(arenaViewport.offsetX, arenaViewport.offsetY, landscape);
    expect(originPoint).not.toBeNull();
    expect(originPoint?.x).toBeCloseTo(0, 6);
    expect(originPoint?.y).toBeCloseTo(0, 6);

    expect(screenToArena(landscape.arenaRect.width + 1, 100, landscape)).toBeNull();
    expect(screenToArena(-1, 100, landscape)).toBeNull();
    expect(screenToArena(100, -1, landscape)).toBeNull();
    expect(screenToArena(100, landscape.arenaRect.height + 1, landscape)).toBeNull();

    const portrait = computeGameLayout(390, 844, false);
    expect(screenToArena(195, portrait.arenaRect.height + 10, portrait)).toBeNull();
    expect(screenToArena(195, portrait.arenaRect.height / 2, portrait)).not.toBeNull();

    const zeroScaleLayout = {
      ...landscape,
      arenaViewport: { ...landscape.arenaViewport, scale: 0 },
    };
    expect(screenToArena(100, 100, zeroScaleLayout)).toBeNull();
  });

  it('H5.1: index.html declara viewport-fit=cover en la etiqueta meta viewport', async () => {
    const html = await readIndexHtml();
    const viewportMatch = html.match(/<meta\s+name=["']viewport["']\s+content=["']([^"']+)["']/i);

    expect(viewportMatch).not.toBeNull();
    expect(viewportMatch?.[1]).toContain('viewport-fit=cover');
  });
});
