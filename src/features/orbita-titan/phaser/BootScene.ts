import Phaser from 'phaser';
import { sceneBridge } from './sceneBridge';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  private readonly handleResize = (gameSize: Phaser.Structs.Size): void => {
    sceneBridge.updateLayout(gameSize.width, gameSize.height);
  };

  create(): void {
    sceneBridge.updateLayout(this.scale.width, this.scale.height);
    this.scale.off('resize', this.handleResize);
    this.scale.on('resize', this.handleResize);
    this.game.events.once(Phaser.Core.Events.DESTROY, () => {
      this.scale.off('resize', this.handleResize);
    });
    this.scene.start('title');
  }
}
