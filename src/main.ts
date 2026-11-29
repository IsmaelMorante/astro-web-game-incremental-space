import Phaser from 'phaser';
import { BootScene } from './features/orbita-titan/phaser/BootScene';
import { ControlPanelScene } from './features/orbita-titan/phaser/ControlPanelScene';
import { GameScene } from './features/orbita-titan/phaser/GameScene';
import { ModalScene } from './features/orbita-titan/phaser/ModalScene';
import { TitleScene } from './features/orbita-titan/phaser/TitleScene';
import { sceneBridge } from './features/orbita-titan/phaser/sceneBridge';

async function waitForFontsReady(): Promise<void> {
  if (!document.fonts?.ready) return;
  await Promise.race([
    document.fonts.ready.catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
  ]);
}

async function boot(): Promise<void> {
  await waitForFontsReady();

  sceneBridge.updateLayout(window.innerWidth, window.innerHeight);

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'app',
    backgroundColor: '#030508',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: window.innerWidth,
      height: window.innerHeight,
    },
    scene: [BootScene, TitleScene, GameScene, ControlPanelScene, ModalScene],
  };

  const game = new Phaser.Game(config);
  Object.assign(window, { game });
}

void boot();
