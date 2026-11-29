import { SpaceGameEngine } from '../game/engine';
import type { GameScreen, HudSnapshot, SaveDataV2, TalentKey } from '../game/types';
import type { ControlTab, InputContext, ModalKind } from './InputRouter';
import { computeGameLayout, type GameLayout } from './layout';

export interface TalentDraftState {
  readonly choices: readonly TalentKey[];
  readonly newRank: number;
}

export interface SceneBridgeEvents {
  'screen:changed': { readonly screen: GameScreen; readonly previous: GameScreen };
  'tab:changed': { readonly tab: ControlTab };
  'modal:changed': { readonly modal: ModalKind | null };
  'layout:changed': { readonly layout: GameLayout };
  'snapshot:updated': { readonly snapshot: HudSnapshot };
  'talent:draft': TalentDraftState;
  'game:victory': { readonly snapshot: HudSnapshot };
  'save:changed': { readonly timestamp: number };
}

type EventKey = keyof SceneBridgeEvents;
type EventHandler<K extends EventKey> = (payload: SceneBridgeEvents[K]) => void;

export class SceneBridge {
  private engine: SpaceGameEngine | null = null;
  private screen: GameScreen = 'TITLE';
  private activeTab: ControlTab = 'upgrades';
  private activeModal: ModalKind | null = null;
  private talentDraft: TalentDraftState | null = null;
  private layout: GameLayout = computeGameLayout(1280, 720, true);
  private listeners = new Map<EventKey, Set<EventHandler<EventKey>>>();

  on<K extends EventKey>(event: K, handler: EventHandler<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const typedHandler = handler as EventHandler<EventKey>;
    set.add(typedHandler);
    return () => this.off(event, handler);
  }

  off<K extends EventKey>(event: K, handler: EventHandler<K>): void {
    this.listeners.get(event)?.delete(handler as EventHandler<EventKey>);
  }

  emit<K extends EventKey>(event: K, payload: SceneBridgeEvents[K]): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;
    for (const handler of [...handlers]) {
      handler(payload);
    }
  }

  initEngine(initialSave: SaveDataV2): SpaceGameEngine {
    this.talentDraft = null;
    this.engine = new SpaceGameEngine(initialSave, {
      onVictory: (snapshot) => {
        this.setActiveModal('VICTORY');
        this.setScreen('VICTORY');
        this.emit('game:victory', { snapshot });
      },
      onImmediateSave: () => {
        this.emit('save:changed', { timestamp: Date.now() });
      },
      onRankUp: (choices, newRank) => {
        this.talentDraft = { choices, newRank };
        this.setActiveModal('TALENT_DRAFT');
        this.emit('talent:draft', this.talentDraft);
      },
    });
    this.emit('snapshot:updated', { snapshot: this.engine.getSnapshot() });
    return this.engine;
  }

  getEngine(): SpaceGameEngine | null {
    return this.engine;
  }

  getScreen(): GameScreen {
    return this.screen;
  }

  setScreen(nextScreen: GameScreen): void {
    if (this.screen === nextScreen) return;
    const previous = this.screen;
    this.screen = nextScreen;

    const wasTitle = previous === 'TITLE';
    const isTitle = nextScreen === 'TITLE';
    if (wasTitle !== isTitle) {
      this.updateLayout(this.layout.width, this.layout.height);
    }

    this.emit('screen:changed', { screen: nextScreen, previous });
  }

  getActiveTab(): ControlTab {
    return this.activeTab;
  }

  setActiveTab(tab: ControlTab): void {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.emit('tab:changed', { tab });
  }

  getActiveModal(): ModalKind | null {
    return this.activeModal;
  }

  setActiveModal(modal: ModalKind | null): void {
    if (this.activeModal === modal) return;
    this.activeModal = modal;
    this.emit('modal:changed', { modal });
  }

  getTalentDraft(): TalentDraftState | null {
    return this.talentDraft;
  }

  clearTalentDraft(): void {
    this.talentDraft = null;
    if (this.activeModal === 'TALENT_DRAFT') {
      this.setActiveModal(null);
    }
  }

  getLayout(): GameLayout {
    return this.layout;
  }

  updateLayout(width: number, height: number): GameLayout {
    const next = computeGameLayout(width, height, this.screen === 'TITLE');
    const prev = this.layout;
    const unchanged =
      prev.width === next.width &&
      prev.height === next.height &&
      prev.isTitle === next.isTitle &&
      prev.mode === next.mode;

    this.layout = next;
    if (!unchanged) {
      this.emit('layout:changed', { layout: next });
    }
    return next;
  }

  getInputContext(): InputContext {
    return {
      screen: this.talentDraft ? 'TALENT_DRAFT' : this.screen,
      activeModal: this.activeModal,
      talentDraftOpen: this.talentDraft !== null,
    };
  }
}

export const sceneBridge = new SceneBridge();
