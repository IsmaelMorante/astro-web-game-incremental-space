import Phaser from 'phaser';
import {
  applyWheelScroll,
  clampScrollOffset,
  computeScrollbarThumb,
  isPointInViewport,
  type ViewportRect,
} from './scrollMath';

const DRAG_THRESHOLD_PX = 6;

export class ScrollContainer {
  private readonly scene: Phaser.Scene;
  private readonly rootContainer: Phaser.GameObjects.Container;
  private readonly contentContainer: Phaser.GameObjects.Container;
  private readonly scrollbarGraphics: Phaser.GameObjects.Graphics;
  private readonly maskGraphics: Phaser.GameObjects.Graphics;
  private readonly geometryMask: Phaser.Display.Masks.GeometryMask;

  private viewport: ViewportRect;
  private contentHeight = 0;
  private scrollOffset = 0;
  private visible = true;
  private destroyed = false;

  private dragPointerId: number | null = null;
  private dragStartY = 0;
  private dragStartScroll = 0;
  private dragging = false;

  constructor(
    scene: Phaser.Scene,
    viewport: ViewportRect = { x: 0, y: 0, width: 320, height: 400 }
  ) {
    this.scene = scene;
    this.viewport = { ...viewport };

    this.rootContainer = scene.add.container(viewport.x, viewport.y);
    this.contentContainer = scene.add.container(0, 0);
    this.scrollbarGraphics = scene.add.graphics();
    this.rootContainer.add([this.contentContainer, this.scrollbarGraphics]);

    this.maskGraphics = scene.make.graphics(undefined, false);
    this.geometryMask = this.maskGraphics.createGeometryMask();
    this.contentContainer.setMask(this.geometryMask);

    scene.input.on('wheel', this.handleWheel);
    scene.input.on('pointerdown', this.handlePointerDown);
    scene.input.on('pointermove', this.handlePointerMove);
    scene.input.on('pointerup', this.handlePointerUp);
    scene.input.on('pointerupoutside', this.handlePointerUp);

    this.applyGeometry();
  }

  getContentContainer(): Phaser.GameObjects.Container {
    return this.contentContainer;
  }

  getRootContainer(): Phaser.GameObjects.Container {
    return this.rootContainer;
  }

  getScrollOffset(): number {
    return this.scrollOffset;
  }

  getViewport(): ViewportRect {
    return this.viewport;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.rootContainer.setVisible(visible);
    if (!visible) {
      this.dragPointerId = null;
      this.dragging = false;
    }
  }

  setViewport(rect: ViewportRect): void {
    if (this.destroyed) return;
    this.viewport = { ...rect };
    this.scrollOffset = clampScrollOffset(this.scrollOffset, this.contentHeight, rect.height);
    this.applyGeometry();
  }

  setContentHeight(height: number): void {
    if (this.destroyed) return;
    this.contentHeight = Math.max(0, height);
    this.scrollOffset = clampScrollOffset(this.scrollOffset, this.contentHeight, this.viewport.height);
    this.applyGeometry();
  }

  scrollTo(y: number): void {
    if (this.destroyed) return;
    this.scrollOffset = clampScrollOffset(y, this.contentHeight, this.viewport.height);
    this.applyGeometry();
  }

  isPointInside(x: number, y: number): boolean {
    return this.visible && isPointInViewport(x, y, this.viewport);
  }

  canAcceptClick(x: number, y: number): boolean {
    return this.isPointInside(x, y) && !this.dragging;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.scene.input.off('wheel', this.handleWheel);
    this.scene.input.off('pointerdown', this.handlePointerDown);
    this.scene.input.off('pointermove', this.handlePointerMove);
    this.scene.input.off('pointerup', this.handlePointerUp);
    this.scene.input.off('pointerupoutside', this.handlePointerUp);

    this.contentContainer.clearMask(false);
    this.geometryMask.destroy();
    this.maskGraphics.destroy();
    this.rootContainer.destroy(true);
  }

  private applyGeometry(): void {
    const { x, y, width, height } = this.viewport;
    this.rootContainer.setPosition(x, y);
    this.contentContainer.setPosition(0, -this.scrollOffset);

    this.maskGraphics.clear();
    if (width > 0 && height > 0) {
      this.maskGraphics.fillStyle(0xffffff, 1);
      this.maskGraphics.fillRect(x, y, width, height);
    }

    this.redrawScrollbar();
  }

  private redrawScrollbar(): void {
    const g = this.scrollbarGraphics;
    g.clear();

    const thumb = computeScrollbarThumb(
      this.scrollOffset,
      this.contentHeight,
      this.viewport.height,
      Math.max(0, this.viewport.height - 8),
      26
    );
    if (!thumb || this.viewport.width < 20) return;

    const trackX = this.viewport.width - 7;
    g.fillStyle(0x0b1220, 0.7);
    g.fillRoundedRect(trackX, 4, 4, Math.max(0, this.viewport.height - 8), 2);
    g.fillStyle(0x00f0ff, this.dragging ? 0.85 : 0.45);
    g.fillRoundedRect(trackX, 4 + thumb.y, 4, thumb.height, 2);
  }

  private readonly handleWheel = (
    pointer: Phaser.Input.Pointer,
    _currentlyOver: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number
  ): void => {
    if (this.destroyed || !this.visible) return;
    if (!isPointInViewport(pointer.x, pointer.y, this.viewport)) return;

    const next = applyWheelScroll(
      this.scrollOffset,
      deltaY,
      this.contentHeight,
      this.viewport.height
    );
    if (next !== this.scrollOffset) {
      this.scrollOffset = next;
      this.applyGeometry();
    }
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.destroyed || !this.visible) return;
    if (this.contentHeight <= this.viewport.height) return;
    if (!isPointInViewport(pointer.x, pointer.y, this.viewport)) return;

    this.dragPointerId = pointer.id;
    this.dragStartY = pointer.y;
    this.dragStartScroll = this.scrollOffset;
    this.dragging = false;
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (this.destroyed || !this.visible) return;
    if (!pointer.isDown || this.dragPointerId !== pointer.id) return;

    const dy = pointer.y - this.dragStartY;
    if (!this.dragging && Math.abs(dy) > DRAG_THRESHOLD_PX) {
      this.dragging = true;
    }
    if (this.dragging) {
      this.scrollTo(this.dragStartScroll - dy);
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (this.dragPointerId !== pointer.id) return;
    this.dragPointerId = null;
    if (this.dragging) {
      this.scene.time.delayedCall(0, () => {
        this.dragging = false;
        if (!this.destroyed) this.redrawScrollbar();
      });
    }
  };
}
