import type { GameScreen } from '../game/types';

// shortcut: keep 'tech' in union until QA updates tests/orbita-titan/h6-ui-wiring.test.ts.
export type ControlTab = 'upgrades' | 'skills' | 'cargo' | 'sectors' | 'tech' | 'fleet' | 'stats';

export type ModalKind =
  | 'RESET_CONFIRM'
  | 'PRESTIGE_CONFIRM'
  | 'PAUSE'
  | 'VICTORY'
  | 'TALENT_DRAFT';

export type InputScreen = GameScreen | 'TALENT_DRAFT';

export interface KeyInputEvent {
  readonly code: string;
  readonly altKey?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly repeat?: boolean;
}

export interface InputContext {
  readonly screen: InputScreen;
  readonly activeModal: ModalKind | null;
  readonly talentDraftOpen?: boolean;
}

export type InputAction =
  | { readonly type: 'CANCEL_MODAL' }
  | { readonly type: 'START_OR_CONTINUE' }
  | { readonly type: 'SELECT_TALENT'; readonly index: 0 | 1 | 2 }
  | { readonly type: 'RESUME_FROM_VICTORY' }
  | { readonly type: 'RESUME_FROM_PAUSE' }
  | { readonly type: 'OPEN_PAUSE' }
  | { readonly type: 'SWITCH_TAB'; readonly tab: ControlTab }
  | { readonly type: 'TRIGGER_DEFLECTOR' }
  | { readonly type: 'ACTIVATE_NOVA' }
  | { readonly type: 'CYCLE_FLEET_FORMATION' }
  | { readonly type: 'USE_CONSUMABLE'; readonly index: 0 | 1 | 2 }
  | { readonly type: 'CYCLE_TARGET' }
  | { readonly type: 'TOGGLE_MUTE' };

const DIGIT_INDEX_MAP: Record<string, 0 | 1 | 2> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
};

const ALT_TAB_MAP: Record<string, ControlTab> = {
  Digit1: 'upgrades',
  Digit2: 'skills',
  Digit3: 'cargo',
  Digit4: 'sectors',
  Digit5: 'fleet',
  Digit6: 'stats',
};

const CONSUMABLE_KEY_MAP: Record<string, 0 | 1 | 2> = {
  KeyQ: 0,
  KeyW: 1,
  KeyE: 2,
};

export function routeKeyInput(input: KeyInputEvent, ctx: InputContext): InputAction | null {
  if (input.repeat || input.ctrlKey || input.metaKey) return null;

  const { code, altKey = false } = input;

  if (ctx.activeModal === 'RESET_CONFIRM' || ctx.activeModal === 'PRESTIGE_CONFIRM') {
    return code === 'Escape' ? { type: 'CANCEL_MODAL' } : null;
  }

  if (ctx.screen === 'TITLE') {
    return code === 'Enter' || code === 'Space' ? { type: 'START_OR_CONTINUE' } : null;
  }

  if (ctx.screen === 'TALENT_DRAFT' || ctx.talentDraftOpen || ctx.activeModal === 'TALENT_DRAFT') {
    if (!altKey && code in DIGIT_INDEX_MAP) {
      return { type: 'SELECT_TALENT', index: DIGIT_INDEX_MAP[code] };
    }
    return null;
  }

  if (ctx.screen === 'VICTORY' || ctx.activeModal === 'VICTORY') {
    return code === 'Escape' ? { type: 'RESUME_FROM_VICTORY' } : null;
  }

  if (ctx.screen === 'PAUSED' || ctx.activeModal === 'PAUSE') {
    if (code === 'Escape') return { type: 'RESUME_FROM_PAUSE' };
    if (code === 'KeyM') return { type: 'TOGGLE_MUTE' };
    return null;
  }

  if (ctx.screen !== 'PLAYING') return null;

  if (altKey) {
    return code in ALT_TAB_MAP ? { type: 'SWITCH_TAB', tab: ALT_TAB_MAP[code] } : null;
  }

  if (code === 'Escape') return { type: 'OPEN_PAUSE' };
  if (code === 'Space') return { type: 'TRIGGER_DEFLECTOR' };
  if (code === 'KeyR') return { type: 'ACTIVATE_NOVA' };
  if (code === 'KeyF') return { type: 'CYCLE_FLEET_FORMATION' };
  if (code in CONSUMABLE_KEY_MAP) return { type: 'USE_CONSUMABLE', index: CONSUMABLE_KEY_MAP[code] };
  if (code === 'Tab') return { type: 'CYCLE_TARGET' };
  if (code === 'KeyM') return { type: 'TOGGLE_MUTE' };

  return null;
}
