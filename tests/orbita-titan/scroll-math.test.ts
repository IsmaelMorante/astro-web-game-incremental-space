import { describe, expect, it } from 'vitest';
import {
  type ViewportRect,
  applyWheelScroll,
  clampScrollOffset,
  computeScrollbarThumb,
  isPointInViewport,
} from '../../src/features/orbita-titan/phaser/scrollMath';

describe('Órbita Titán — scrollMath del panel scrollable (R7)', () => {
  it('R7: clampScrollOffset acota offsets negativos, excedidos, no finitos y contenido sin desbordar', () => {
    // contentHeight <= viewportHeight -> máximo 0
    expect(clampScrollOffset(50, 400, 400)).toBe(0);
    expect(clampScrollOffset(50, 250, 400)).toBe(0);
    expect(clampScrollOffset(-20, 250, 400)).toBe(0);

    // viewportHeight <= 0 o offset no finito -> 0
    expect(clampScrollOffset(50, 800, 0)).toBe(0);
    expect(clampScrollOffset(50, 800, -10)).toBe(0);
    expect(clampScrollOffset(Number.NaN, 800, 400)).toBe(0);
    expect(clampScrollOffset(Number.POSITIVE_INFINITY, 800, 400)).toBe(0);

    // contentHeight > viewportHeight -> [0, contentHeight - viewportHeight]
    expect(clampScrollOffset(-30, 900, 400)).toBe(0);
    expect(clampScrollOffset(0, 900, 400)).toBe(0);
    expect(clampScrollOffset(225, 900, 400)).toBe(225);
    expect(clampScrollOffset(500, 900, 400)).toBe(500);
    expect(clampScrollOffset(999, 900, 400)).toBe(500);
  });

  it('R7: applyWheelScroll desplaza según deltaY positivo/negativo/0 y acota en los límites', () => {
    const contentHeight = 1000;
    const viewportHeight = 400; // maxScroll = 600

    // deltaY positivo con speedFactor por defecto (0.7)
    expect(applyWheelScroll(100, 100, contentHeight, viewportHeight)).toBe(170);
    // deltaY negativo
    expect(applyWheelScroll(100, -50, contentHeight, viewportHeight)).toBe(65);
    // deltaY = 0 mantiene el offset (acotado si venía fuera de rango)
    expect(applyWheelScroll(120, 0, contentHeight, viewportHeight)).toBe(120);
    expect(applyWheelScroll(800, 0, contentHeight, viewportHeight)).toBe(600);

    // Acota al subir por encima de 0 y al bajar por debajo de maxScroll
    expect(applyWheelScroll(20, -200, contentHeight, viewportHeight)).toBe(0);
    expect(applyWheelScroll(580, 200, contentHeight, viewportHeight)).toBe(600);

    // speedFactor personalizado y deltaY no finito
    expect(applyWheelScroll(100, 80, contentHeight, viewportHeight, 0.5)).toBe(140);
    expect(applyWheelScroll(150, Number.NaN, contentHeight, viewportHeight)).toBe(150);

    // Sin overflow no desplaza
    expect(applyWheelScroll(0, 120, 350, 400)).toBe(0);
  });

  it('R7: computeScrollbarThumb devuelve null sin overflow o track inválido, respeta thumb mínimo y calcula 0..max', () => {
    // Casos sin barra
    expect(computeScrollbarThumb(0, 400, 400)).toBeNull();
    expect(computeScrollbarThumb(0, 300, 400)).toBeNull();
    expect(computeScrollbarThumb(0, 800, 0)).toBeNull();
    expect(computeScrollbarThumb(0, 800, 400, 0)).toBeNull();

    // Proporcional: 500 / 1000 -> 50 % del track de 500 = 250 px, maxScroll = 500
    const atStart = computeScrollbarThumb(0, 1000, 500);
    expect(atStart).toEqual({ y: 0, height: 250, maxScroll: 500, progress: 0 });

    const atMid = computeScrollbarThumb(250, 1000, 500);
    expect(atMid).toEqual({ y: 125, height: 250, maxScroll: 500, progress: 0.5 });

    const atEnd = computeScrollbarThumb(500, 1000, 500);
    expect(atEnd).toEqual({ y: 250, height: 250, maxScroll: 500, progress: 1 });

    // Offsets fuera de rango también se acotan entre 0 y max
    expect(computeScrollbarThumb(-100, 1000, 500)).toEqual(atStart);
    expect(computeScrollbarThumb(9999, 1000, 500)).toEqual(atEnd);

    // Thumb mínimo de 28 px cuando el contenido es muy largo
    const minThumb = computeScrollbarThumb(4900, 10000, 200, 200, 28);
    expect(minThumb).not.toBeNull();
    expect(minThumb?.height).toBe(28);
    expect(minThumb?.maxScroll).toBe(9800);
    expect(minThumb?.progress).toBeCloseTo(0.5, 6);
    expect(minThumb?.y).toBe(Math.round((200 - 28) * 0.5));

    // Nunca excede trackHeight aunque minThumbHeight sea mayor
    const tinyTrack = computeScrollbarThumb(100, 1000, 500, 20, 28);
    expect(tinyTrack).toEqual({ y: 0, height: 20, maxScroll: 500, progress: 0.2 });
  });

  it('R7: isPointInViewport detecta interior, bordes exactos, exterior y viewports degenerados', () => {
    const viewport: ViewportRect = { x: 870, y: 112, width: 410, height: 608 };

    // Interior
    expect(isPointInViewport(1000, 300, viewport)).toBe(true);

    // Bordes exactos (4 esquinas)
    expect(isPointInViewport(870, 112, viewport)).toBe(true);
    expect(isPointInViewport(1280, 112, viewport)).toBe(true);
    expect(isPointInViewport(870, 720, viewport)).toBe(true);
    expect(isPointInViewport(1280, 720, viewport)).toBe(true);

    // Fuera por 1 px en cada lado
    expect(isPointInViewport(869, 300, viewport)).toBe(false);
    expect(isPointInViewport(1281, 300, viewport)).toBe(false);
    expect(isPointInViewport(1000, 111, viewport)).toBe(false);
    expect(isPointInViewport(1000, 721, viewport)).toBe(false);

    // Viewport con ancho o alto <= 0
    expect(isPointInViewport(100, 100, { x: 100, y: 100, width: 0, height: 200 })).toBe(false);
    expect(isPointInViewport(100, 100, { x: 100, y: 100, width: 200, height: 0 })).toBe(false);
    expect(isPointInViewport(100, 100, { x: 100, y: 100, width: -10, height: 200 })).toBe(false);
  });
});
