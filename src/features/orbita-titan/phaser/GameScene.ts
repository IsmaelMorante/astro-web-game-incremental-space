import Phaser from 'phaser';
import { spaceAudio } from '../game/audio';
import type { SpaceGameEngine } from '../game/engine';
import { loadSaveData, persistSaveData } from '../game/storage';
import { CONSUMABLE_DEFINITIONS, STANCE_DEFINITIONS } from '../game/types';
import { ArenaHud } from './ArenaHud';
import { ArenaRenderer } from './ArenaRenderer';
import { routeKeyInput, type InputAction } from './InputRouter';
import { screenToArena, type GameLayout } from './layout';
import { sceneBridge } from './sceneBridge';

const SNAPSHOT_INTERVAL_SEC = 0.1;

export class GameScene extends Phaser.Scene {
  private arenaRenderer: ArenaRenderer | null = null;
  private arenaHud: ArenaHud | null = null;
  private unsubLayout: (() => void) | null = null;
  private unsubScreen: (() => void) | null = null;
  private snapshotTimer = 0;

  constructor() {
    super('game');
  }

  create(): void {
    const engine = this.ensureEngine();
    if (sceneBridge.getScreen() === 'TITLE') {
      sceneBridge.setScreen('PLAYING');
    }

    this.arenaRenderer = new ArenaRenderer(this, true);
    this.arenaHud = new ArenaHud(this);
    this.applyLayout(sceneBridge.getLayout());
    this.snapshotTimer = 0;
    this.emitSnapshot(engine);

    this.unsubLayout = sceneBridge.on('layout:changed', ({ layout }) => {
      this.applyLayout(layout);
    });
    this.unsubScreen = sceneBridge.on('screen:changed', ({ screen }) => {
      this.arenaRenderer?.setShowHudOverlay(screen !== 'TITLE');
      if (screen === 'TITLE') {
        this.scene.start('title');
      }
    });

    this.input.on('pointermove', this.handlePointerMove);
    this.input.on('pointerdown', this.handlePointerDown);
    this.input.on('gameout', this.handlePointerLeave);
    this.input.keyboard?.on('keydown', this.handleKeyDown);
    window.addEventListener('beforeunload', this.handleBeforeUnload);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup);

    this.launchCompanionScene('control-panel');
    this.launchCompanionScene('modal');
  }

  update(_time: number, delta: number): void {
    const engine = sceneBridge.getEngine();
    if (!engine || !this.arenaRenderer || !this.arenaHud) return;

    const dt = Math.min(Math.max(delta / 1000, 0), 0.1);
    const active =
      sceneBridge.getScreen() === 'PLAYING' &&
      sceneBridge.getActiveModal() === null &&
      sceneBridge.getTalentDraft() === null;

    if (active) {
      engine.step(dt);
      this.snapshotTimer += dt;
      if (this.snapshotTimer >= SNAPSHOT_INTERVAL_SEC) {
        this.snapshotTimer = 0;
        this.emitSnapshot(engine);
      }
    }

    const frameState = engine.getRenderFrameState();
    this.arenaRenderer.render(frameState, dt);
    this.arenaHud.render(frameState);
  }

  private ensureEngine(): SpaceGameEngine {
    const existing = sceneBridge.getEngine();
    if (existing) return existing;
    return sceneBridge.initEngine(loadSaveData().data);
  }

  private launchCompanionScene(key: string): void {
    if (!this.scene.manager.getScene(key)) return;
    if (!this.scene.isActive(key)) {
      this.scene.launch(key);
    }
  }

  private applyLayout(layout: GameLayout): void {
    this.arenaRenderer?.setLayout(layout);
    this.arenaHud?.setLayout(layout);
  }

  private emitSnapshot(engine: SpaceGameEngine): void {
    sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
  }

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    const engine = sceneBridge.getEngine();
    if (!engine) return;

    const pt = screenToArena(pointer.x, pointer.y, sceneBridge.getLayout());
    if (pt) {
      engine.setPointerPosition(pt.x, pt.y);
    } else {
      engine.setPointerPosition(null, null);
    }
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    spaceAudio.unlockFromUserGesture();
    const engine = sceneBridge.getEngine();
    if (!engine) return;

    const pt = screenToArena(pointer.x, pointer.y, sceneBridge.getLayout());
    if (!pt) return;

    if (
      sceneBridge.getScreen() !== 'PLAYING' ||
      sceneBridge.getActiveModal() !== null ||
      sceneBridge.getTalentDraft() !== null
    ) {
      return;
    }

    engine.setPointerPosition(pt.x, pt.y);
    engine.handlePointerDown(pt.x, pt.y);
    this.emitSnapshot(engine);
  };

  private readonly handlePointerLeave = (): void => {
    sceneBridge.getEngine()?.setPointerPosition(null, null);
  };

  private readonly handleBeforeUnload = (): void => {
    const engine = sceneBridge.getEngine();
    if (engine) {
      persistSaveData(engine.exportSave());
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    spaceAudio.unlockFromUserGesture();
    const ctx = sceneBridge.getInputContext();
    let action = routeKeyInput(
      {
        code: event.code,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        repeat: event.repeat,
      },
      ctx
    );

    if (!action) {
      action = this.resolveExtraAlias(event, ctx);
    }
    if (!action) return;

    if (event.code === 'Tab' || event.code === 'Space') {
      event.preventDefault();
    }
    this.dispatchAction(action);
  };

  private resolveExtraAlias(
    event: KeyboardEvent,
    ctx: ReturnType<typeof sceneBridge.getInputContext>
  ): InputAction | null {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return null;
    if (ctx.activeModal === 'RESET_CONFIRM' || ctx.activeModal === 'PRESTIGE_CONFIRM') return null;
    if (ctx.screen === 'PAUSED' && event.code === 'KeyP') {
      return { type: 'RESUME_FROM_PAUSE' };
    }
    if (ctx.screen !== 'PLAYING' || ctx.talentDraftOpen) return null;

    if (event.code === 'KeyD') return { type: 'TRIGGER_DEFLECTOR' };
    if (event.code === 'KeyT') return { type: 'CYCLE_TARGET' };
    if (event.code === 'KeyP') return { type: 'OPEN_PAUSE' };
    return null;
  }

  private dispatchAction(action: InputAction): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;

    switch (action.type) {
      case 'OPEN_PAUSE':
        sceneBridge.setActiveModal('PAUSE');
        sceneBridge.setScreen('PAUSED');
        return;
      case 'RESUME_FROM_PAUSE':
      case 'RESUME_FROM_VICTORY':
        sceneBridge.setActiveModal(null);
        sceneBridge.setScreen('PLAYING');
        return;
      case 'CANCEL_MODAL':
        sceneBridge.setActiveModal(null);
        return;
      case 'SELECT_TALENT': {
        const key = sceneBridge.getTalentDraft()?.choices[action.index];
        if (!key) return;
        sceneBridge.clearTalentDraft();
        engine.chooseTalent(key);
        this.emitSnapshot(engine);
        return;
      }
      case 'SWITCH_TAB':
        sceneBridge.setActiveTab(action.tab);
        return;
      case 'SET_STANCE':
        engine.setStance(STANCE_DEFINITIONS[action.index].key);
        this.emitSnapshot(engine);
        return;
      case 'TRIGGER_DEFLECTOR':
        engine.triggerDeflectorPulse();
        this.emitSnapshot(engine);
        return;
      case 'USE_CONSUMABLE':
        engine.useConsumable(CONSUMABLE_DEFINITIONS[action.index].key);
        this.emitSnapshot(engine);
        return;
      case 'CYCLE_TARGET':
        engine.cycleTarget();
        this.emitSnapshot(engine);
        return;
      case 'TOGGLE_MUTE':
        engine.toggleMute();
        this.emitSnapshot(engine);
        return;
      case 'START_OR_CONTINUE':
        return;
    }
  }

  private readonly cleanup = (): void => {
    const engine = sceneBridge.getEngine();
    if (engine) {
      persistSaveData(engine.exportSave());
    }

    this.unsubLayout?.();
    this.unsubLayout = null;
    this.unsubScreen?.();
    this.unsubScreen = null;

    this.input.off('pointermove', this.handlePointerMove);
    this.input.off('pointerdown', this.handlePointerDown);
    this.input.off('gameout', this.handlePointerLeave);
    this.input.keyboard?.off('keydown', this.handleKeyDown);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);

    this.arenaRenderer?.destroy();
    this.arenaRenderer = null;
    this.arenaHud?.destroy();
    this.arenaHud = null;
  };
}
