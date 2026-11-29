import { describe, expect, it } from 'vitest';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../../src/features/orbita-titan/game/types';
import {
  LAYOUT_BREAKPOINT_PX,
  computeGameLayout,
  screenToArena,
} from '../../src/features/orbita-titan/phaser/layout';

describe('Órbita Titán — Layout responsivo (R1, R3, R7)', () => {
  it('R7: en modo apaisado (width >= 640) sitúa la arena a la izquierda y el panel a la derecha', () => {
    const layout = computeGameLayout(1280, 720, false);

    expect(layout.mode).toBe('landscape');
    expect(layout.isTitle).toBe(false);
    expect(layout.panelRect).not.toBeNull();
    expect(layout.arenaRect).toEqual({ x: 0, y: 0, width: 870, height: 720 });
    expect(layout.panelRect).toEqual({ x: 870, y: 0, width: 410, height: 720 });
    expect(layout.arenaRect.width + (layout.panelRect?.width ?? 0)).toBe(1280);
  });

  it('R7: en modo vertical (width < 640) sitúa la arena arriba y el panel abajo', () => {
    const layout = computeGameLayout(390, 844, false);

    expect(layout.mode).toBe('portrait');
    expect(layout.isTitle).toBe(false);
    expect(layout.panelRect).not.toBeNull();
    expect(layout.arenaRect).toEqual({ x: 0, y: 0, width: 390, height: 371 });
    expect(layout.panelRect).toEqual({ x: 0, y: 371, width: 390, height: 473 });
    expect(layout.arenaRect.height + (layout.panelRect?.height ?? 0)).toBe(844);
  });

  it('R7: aplica exactamente la frontera del breakpoint en 639px vs 640px', () => {
    expect(LAYOUT_BREAKPOINT_PX).toBe(640);

    const at639 = computeGameLayout(639, 800, false);
    expect(at639.mode).toBe('portrait');
    expect(at639.panelRect).not.toBeNull();
    expect(at639.panelRect?.x).toBe(0);
    expect(at639.panelRect?.y).toBe(at639.arenaRect.height);

    const at640 = computeGameLayout(640, 800, false);
    expect(at640.mode).toBe('landscape');
    expect(at640.panelRect).not.toBeNull();
    expect(at640.panelRect?.x).toBe(at640.arenaRect.width);
    expect(at640.panelRect?.y).toBe(0);
  });

  it('R3, R7: con isTitle = true oculta el panel (panelRect === null) y la arena ocupa el 100 %', () => {
    const desktopTitle = computeGameLayout(1280, 720, true);
    expect(desktopTitle.isTitle).toBe(true);
    expect(desktopTitle.mode).toBe('landscape');
    expect(desktopTitle.panelRect).toBeNull();
    expect(desktopTitle.arenaRect).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
    expect(desktopTitle.arenaViewport.scale).toBeCloseTo(1.2, 6);
    expect(desktopTitle.arenaViewport.offsetX).toBeCloseTo(100, 6);
    expect(desktopTitle.arenaViewport.offsetY).toBe(0);

    const mobileTitle = computeGameLayout(390, 844, true);
    expect(mobileTitle.isTitle).toBe(true);
    expect(mobileTitle.mode).toBe('portrait');
    expect(mobileTitle.panelRect).toBeNull();
    expect(mobileTitle.arenaRect).toEqual({ x: 0, y: 0, width: 390, height: 844 });
  });

  it('R1, R7: arenaViewport mantiene relación 3:2 (900x600) centrada dentro de arenaRect', () => {
    const cases: ReadonlyArray<readonly [number, number, boolean]> = [
      [1280, 720, false],
      [1280, 720, true],
      [640, 800, false],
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

    // Dentro del panel derecho -> fuera de la arena
    expect(screenToArena(landscape.arenaRect.width + 1, 100, landscape)).toBeNull();
    // Coordenadas negativas o fuera del borde inferior
    expect(screenToArena(-1, 100, landscape)).toBeNull();
    expect(screenToArena(100, -1, landscape)).toBeNull();
    expect(screenToArena(100, landscape.arenaRect.height + 1, landscape)).toBeNull();

    // En modo vertical, puntos en el panel inferior devuelven null
    const portrait = computeGameLayout(390, 844, false);
    expect(screenToArena(195, portrait.arenaRect.height + 10, portrait)).toBeNull();
    expect(screenToArena(195, portrait.arenaRect.height / 2, portrait)).not.toBeNull();

    // Escala nula o no positiva devuelve null
    const zeroScaleLayout = {
      ...landscape,
      arenaViewport: { ...landscape.arenaViewport, scale: 0 },
    };
    expect(screenToArena(100, 100, zeroScaleLayout)).toBeNull();
  });
});
