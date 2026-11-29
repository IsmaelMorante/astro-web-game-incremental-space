import Phaser from 'phaser';
import {
  DROP_IMAGE_ASSETS,
  ENTITY_IMAGE_ASSETS,
  FLEET_IMAGE_ASSETS,
  MINERAL_IMAGE_ASSETS,
  SECTOR_BACKGROUND_SPECS,
  UI_ICON_SPECS,
  VFX_ATLAS_SPECS,
} from './assetKeys';
import { sceneBridge } from './sceneBridge';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  private readonly handleResize = (gameSize: Phaser.Structs.Size): void => {
    sceneBridge.updateLayout(gameSize.width, gameSize.height);
  };

  preload(): void {
    for (const asset of MINERAL_IMAGE_ASSETS) {
      this.load.image(asset.key, asset.path);
    }

    for (const asset of ENTITY_IMAGE_ASSETS) {
      this.load.image(asset.key, asset.path);
    }

    for (const asset of DROP_IMAGE_ASSETS) {
      this.load.image(asset.key, asset.path);
    }

    for (const asset of FLEET_IMAGE_ASSETS) {
      this.load.image(asset.key, asset.path);
    }

    for (const asset of SECTOR_BACKGROUND_SPECS) {
      this.load.image(asset.key, asset.path);
    }

    for (const asset of UI_ICON_SPECS) {
      this.load.image(asset.key, asset.path);
    }

    for (const vfx of VFX_ATLAS_SPECS) {
      this.load.atlas(vfx.key, vfx.pngPath, vfx.jsonPath);
    }
  }

  create(): void {
    this.enforceNearestFilters();
    this.registerVfxAnimations();

    sceneBridge.updateLayout(this.scale.width, this.scale.height);
    this.scale.off('resize', this.handleResize);
    this.scale.on('resize', this.handleResize);
    this.game.events.once(Phaser.Core.Events.DESTROY, () => {
      this.scale.off('resize', this.handleResize);
    });
    this.scene.start('title');
  }

  private enforceNearestFilters(): void {
    const keys = [
      ...MINERAL_IMAGE_ASSETS.map((asset) => asset.key),
      ...ENTITY_IMAGE_ASSETS.map((asset) => asset.key),
      ...DROP_IMAGE_ASSETS.map((asset) => asset.key),
      ...FLEET_IMAGE_ASSETS.map((asset) => asset.key),
      ...SECTOR_BACKGROUND_SPECS.map((asset) => asset.key),
      ...UI_ICON_SPECS.map((asset) => asset.key),
      ...VFX_ATLAS_SPECS.map((vfx) => vfx.key),
    ];

    for (const key of keys) {
      if (!this.textures.exists(key)) continue;
      this.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  private registerVfxAnimations(): void {
    for (const vfx of VFX_ATLAS_SPECS) {
      if (this.anims.exists(vfx.key)) continue;
      if (!this.textures.exists(vfx.key)) continue;

      const frames = this.anims.generateFrameNames(vfx.key, {
        prefix: `${vfx.key} `,
        start: 0,
        end: vfx.frameCount - 1,
      });
      if (frames.length === 0) continue;

      this.anims.create({
        key: vfx.key,
        frames,
        frameRate: vfx.frameRate,
        repeat: vfx.repeat,
      });
    }
  }
}
