export interface ViewportRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ScrollbarThumb {
  readonly y: number;
  readonly height: number;
  readonly maxScroll: number;
  readonly progress: number;
}

export function clampScrollOffset(
  offset: number,
  contentHeight: number,
  viewportHeight: number
): number {
  if (!Number.isFinite(offset) || viewportHeight <= 0) return 0;
  const maxScroll = Math.max(0, contentHeight - viewportHeight);
  return Math.max(0, Math.min(maxScroll, offset));
}

export function applyWheelScroll(
  currentOffset: number,
  deltaY: number,
  contentHeight: number,
  viewportHeight: number,
  speedFactor = 0.7
): number {
  if (!Number.isFinite(deltaY)) {
    return clampScrollOffset(currentOffset, contentHeight, viewportHeight);
  }
  return clampScrollOffset(currentOffset + deltaY * speedFactor, contentHeight, viewportHeight);
}

export function computeScrollbarThumb(
  offset: number,
  contentHeight: number,
  viewportHeight: number,
  trackHeight = viewportHeight,
  minThumbHeight = 28
): ScrollbarThumb | null {
  if (viewportHeight <= 0 || trackHeight <= 0 || contentHeight <= viewportHeight) {
    return null;
  }

  const maxScroll = contentHeight - viewportHeight;
  const clampedOffset = clampScrollOffset(offset, contentHeight, viewportHeight);
  const ratio = viewportHeight / contentHeight;
  const height = Math.min(trackHeight, Math.max(minThumbHeight, Math.round(trackHeight * ratio)));
  const maxTrackTravel = Math.max(0, trackHeight - height);
  const progress = maxScroll > 0 ? clampedOffset / maxScroll : 0;
  const y = Math.round(maxTrackTravel * progress);

  return { y, height, maxScroll, progress };
}

export function isPointInViewport(x: number, y: number, viewport: ViewportRect): boolean {
  if (viewport.width <= 0 || viewport.height <= 0) return false;
  return (
    x >= viewport.x &&
    x <= viewport.x + viewport.width &&
    y >= viewport.y &&
    y <= viewport.y + viewport.height
  );
}
