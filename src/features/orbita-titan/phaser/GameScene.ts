import Phaser from 'phaser';
import { spaceAudio } from '../game/audio';
import type { SpaceGameEngine } from '../game/engine';
import { loadSaveData, persistSaveData } from '../game/storage';
import { CONSUMABLE_DEFINITIONS, type RenderFrameState } from '../game/types';
import { ArenaHud } from './ArenaHud';
import { ArenaRenderer } from './ArenaRenderer';
import { HUD_TICK_INTERVAL_SEC, hudEvents } from './hudEvents';
import { routeKeyInput, type InputAction } from './InputRouter';
import { screenToArena, type GameLayout } from './layout';
import { sceneBridge } from './sceneBridge';

export class GameScene extends Phaser.Scene {
  private arenaRenderer: ArenaRenderer | null = null;
  private arenaHud: ArenaHud | null = null;
  private currentLayout: GameLayout = hudEvents.computeEffectiveLayout(sceneBridge.getLayout());
  private unsubLayout: (() => void) | null = null;
  private unsubDrawer: (() => void) | null = null;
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

    hudEvents.reset();
    hudEvents.attachMirrorEmitter(this.events);

    this.arenaRenderer = new ArenaRenderer(this, true);
    this.arenaHud = new ArenaHud(this);
    this.applyLayout(sceneBridge.getLayout());
    this.snapshotTimer = 0;
    this.flushHudAndSnapshot(engine);

    this.unsubLayout = sceneBridge.on('layout:changed', ({ layout }) => {
      this.applyLayout(layout);
    });
    this.unsubDrawer = hudEvents.on('drawer:changed', () => {
      this.applyLayout(sceneBridge.getLayout());
    });
    this.unsubScreen = sceneBridge.on('screen:changed', ({ screen }) => {
      this.arenaRenderer?.setShowHudOverlay(screen !== 'TITLE');
      if (screen === 'TITLE') {
        this.scene.start('title');
        return;
      }
      const currentEngine = sceneBridge.getEngine();
      if (currentEngine) {
        hudEvents.emitImmediate(currentEngine);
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
    if (!engine || !this.arenaRenderer) return;

    const dt = Math.min(Math.max(delta / 1000, 0), 0.1);
    const active =
      sceneBridge.getScreen() === 'PLAYING' &&
      sceneBridge.getActiveModal() === null &&
      sceneBridge.getTalentDraft() === null;

    const preState = engine.getRenderFrameState();
    const feelPaused = this.arenaRenderer.isHitStopped() && preState.hitstopTimer <= 0;

    if (active && !feelPaused) {
      engine.step(dt);
      hudEvents.stepAndEmit(engine, dt);
      this.snapshotTimer += dt;
      if (this.snapshotTimer >= HUD_TICK_INTERVAL_SEC) {
        this.snapshotTimer = 0;
        this.emitSnapshot(engine);
      }
    }

    const frameState = engine.getRenderFrameState();
    this.syncAudioDucking(frameState);
    this.arenaRenderer.render(frameState, dt);
  }

  private syncAudioDucking(state: RenderFrameState): void {
    spaceAudio.setDuckingState('nova', state.novaActiveRemaining > 0);
    const boss = state.targets.find((t) => t.kind === 'jefe');
    const isBossSweepTelegraph = (boss?.bossSweepTelegraphRemaining ?? 0) > 0;
    const isBossBanner =
      state.alertaTexto !== null &&
      (state.alertaTexto.includes('JEFE') ||
        state.alertaTexto.includes('Fase 2') ||
        state.alertaTexto.includes('Rayo de barrido') ||
        state.alertaTexto.includes('escoltas'));
    spaceAudio.setDuckingState('bossAlert', isBossSweepTelegraph || isBossBanner);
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

  private applyLayout(baseLayout: GameLayout): void {
    this.currentLayout = hudEvents.computeEffectiveLayout(baseLayout);
    this.arenaRenderer?.setLayout(this.currentLayout);
    this.arenaHud?.setLayout(this.currentLayout);
  }

  private emitSnapshot(engine: SpaceGameEngine): void {
    sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
  }

  private flushHudAndSnapshot(engine: SpaceGameEngine): void {
    hudEvents.emitImmediate(engine);
    this.emitSnapshot(engine);
  }

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    const engine = sceneBridge.getEngine();
    if (!engine) return;

    const pt = screenToArena(pointer.x, pointer.y, this.currentLayout);
    if (pt) {
      engine.setPointerPosition(pt.x, pt.y);
    } else {
      engine.setPointerPosition(null, null);
    }
  };

  private readonly handlePointerDown = (
    pointer: Phaser.Input.Pointer,
    currentlyOver: Phaser.GameObjects.GameObject[] = []
  ): void => {
    spaceAudio.unlockFromUserGesture();
    if (currentlyOver.length > 0) return;

    const engine = sceneBridge.getEngine();
    if (!engine) return;

    const pt = screenToArena(pointer.x, pointer.y, this.currentLayout);
    if (!pt) return;

    if (
      sceneBridge.getScreen() !== 'PLAYING' ||
      sceneBridge.getActiveModal() !== null ||
      sceneBridge.getTalentDraft() !== null
    ) {
      return;
    }

    if (this.currentLayout.mode === 'portrait' && this.currentLayout.portraitDrawerExpanded) {
      hudEvents.setPortraitDrawerExpanded(false);
      return;
    }

    engine.setPointerPosition(pt.x, pt.y);
    engine.handlePointerDown(pt.x, pt.y);
    this.flushHudAndSnapshot(engine);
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
        hudEvents.emitImmediate(engine);
        return;
      case 'RESUME_FROM_PAUSE':
      case 'RESUME_FROM_VICTORY':
        sceneBridge.setActiveModal(null);
        sceneBridge.setScreen('PLAYING');
        hudEvents.emitImmediate(engine);
        return;
      case 'CANCEL_MODAL':
        sceneBridge.setActiveModal(null);
        return;
      case 'SELECT_TALENT': {
        const key = sceneBridge.getTalentDraft()?.choices[action.index];
        if (!key) return;
        sceneBridge.clearTalentDraft();
        engine.chooseTalent(key);
        this.flushHudAndSnapshot(engine);
        return;
      }
      case 'SWITCH_TAB':
        sceneBridge.setActiveTab(action.tab);
        return;
      case 'TRIGGER_DEFLECTOR':
        engine.triggerDeflectorPulse();
        this.flushHudAndSnapshot(engine);
        return;
      case 'ACTIVATE_NOVA':
        engine.activarNovaOrbital();
        this.flushHudAndSnapshot(engine);
        return;
      case 'CYCLE_FLEET_FORMATION':
        engine.ciclarFormacionFlota();
        this.flushHudAndSnapshot(engine);
        return;
      case 'USE_CONSUMABLE':
        engine.useConsumable(CONSUMABLE_DEFINITIONS[action.index].key);
        this.flushHudAndSnapshot(engine);
        return;
      case 'CYCLE_TARGET':
        engine.cycleTarget();
        this.flushHudAndSnapshot(engine);
        return;
      case 'TOGGLE_MUTE':
        engine.toggleMute();
        this.flushHudAndSnapshot(engine);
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
    this.unsubDrawer?.();
    this.unsubDrawer = null;
    this.unsubScreen?.();
    this.unsubScreen = null;

    this.input.off('pointermove', this.handlePointerMove);
    this.input.off('pointerdown', this.handlePointerDown);
    this.input.off('gameout', this.handlePointerLeave);
    this.input.keyboard?.off('keydown', this.handleKeyDown);
    window.removeEventListener('beforeunload', this.handleBeforeUnload);

    hudEvents.attachMirrorEmitter(null);
    hudEvents.reset();

    spaceAudio.setDuckingState('nova', false);
    spaceAudio.setDuckingState('bossAlert', false);

    this.arenaRenderer?.destroy();
    this.arenaRenderer = null;
    this.arenaHud?.destroy();
    this.arenaHud = null;
  };
}
