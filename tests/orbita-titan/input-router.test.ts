import { describe, expect, it } from 'vitest';
import {
  type InputContext,
  routeKeyInput,
} from '../../src/features/orbita-titan/phaser/InputRouter';

const ALL_SHORTCUT_CODES = [
  'Escape',
  'Enter',
  'Space',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'KeyQ',
  'KeyW',
  'KeyE',
  'Tab',
  'KeyM',
] as const;

describe('Órbita Titán — InputRouter y precedencia de atajos (R3, R9)', () => {
  it('R9: ignora eventos repetidos o con modificadores Ctrl/Meta', () => {
    const playingCtx: InputContext = { screen: 'PLAYING', activeModal: null };

    expect(routeKeyInput({ code: 'Space', repeat: true }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Escape', ctrlKey: true }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyM', metaKey: true }, playingCtx)).toBeNull();
  });

  it('R9: RESET_CONFIRM y PRESTIGE_CONFIRM bloquean todas las teclas salvo Escape', () => {
    const modalContexts: readonly InputContext[] = [
      { screen: 'PLAYING', activeModal: 'RESET_CONFIRM', talentDraftOpen: true },
      { screen: 'PAUSED', activeModal: 'PRESTIGE_CONFIRM' },
      { screen: 'TITLE', activeModal: 'RESET_CONFIRM' },
    ];

    for (const ctx of modalContexts) {
      expect(routeKeyInput({ code: 'Escape' }, ctx)).toEqual({ type: 'CANCEL_MODAL' });

      for (const code of ALL_SHORTCUT_CODES) {
        if (code === 'Escape') continue;
        expect(routeKeyInput({ code }, ctx)).toBeNull();
        expect(routeKeyInput({ code, altKey: true }, ctx)).toBeNull();
      }
    }
  });

  it('R3, R9: TITLE solo acepta Enter y Space para iniciar o continuar', () => {
    const titleCtx: InputContext = { screen: 'TITLE', activeModal: null };

    expect(routeKeyInput({ code: 'Enter' }, titleCtx)).toEqual({ type: 'START_OR_CONTINUE' });
    expect(routeKeyInput({ code: 'Space' }, titleCtx)).toEqual({ type: 'START_OR_CONTINUE' });

    for (const code of ALL_SHORTCUT_CODES) {
      if (code === 'Enter' || code === 'Space') continue;
      expect(routeKeyInput({ code }, titleCtx)).toBeNull();
      expect(routeKeyInput({ code, altKey: true }, titleCtx)).toBeNull();
    }
  });

  it('R9: TALENT_DRAFT captura 1/2/3 y bloquea Escape, pestañas y resto de atajos', () => {
    const draftContexts: readonly InputContext[] = [
      { screen: 'TALENT_DRAFT', activeModal: null },
      { screen: 'PLAYING', activeModal: null, talentDraftOpen: true },
      { screen: 'PLAYING', activeModal: 'TALENT_DRAFT' },
    ];

    for (const ctx of draftContexts) {
      expect(routeKeyInput({ code: 'Digit1' }, ctx)).toEqual({ type: 'SELECT_TALENT', index: 0 });
      expect(routeKeyInput({ code: 'Digit2' }, ctx)).toEqual({ type: 'SELECT_TALENT', index: 1 });
      expect(routeKeyInput({ code: 'Digit3' }, ctx)).toEqual({ type: 'SELECT_TALENT', index: 2 });

      expect(routeKeyInput({ code: 'Digit1', altKey: true }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'Digit2', altKey: true }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'Escape' }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'Space' }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'KeyQ' }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'Tab' }, ctx)).toBeNull();
      expect(routeKeyInput({ code: 'KeyM' }, ctx)).toBeNull();
    }
  });

  it('R9: VICTORY acepta Escape para reanudar y bloquea el resto', () => {
    const victoryContexts: readonly InputContext[] = [
      { screen: 'VICTORY', activeModal: null },
      { screen: 'PLAYING', activeModal: 'VICTORY' },
    ];

    for (const ctx of victoryContexts) {
      expect(routeKeyInput({ code: 'Escape' }, ctx)).toEqual({ type: 'RESUME_FROM_VICTORY' });

      for (const code of ALL_SHORTCUT_CODES) {
        if (code === 'Escape') continue;
        expect(routeKeyInput({ code }, ctx)).toBeNull();
        expect(routeKeyInput({ code, altKey: true }, ctx)).toBeNull();
      }
    }
  });

  it('R9: PAUSED acepta Escape para reanudar y KeyM para silenciar', () => {
    const pausedContexts: readonly InputContext[] = [
      { screen: 'PAUSED', activeModal: null },
      { screen: 'PLAYING', activeModal: 'PAUSE' },
    ];

    for (const ctx of pausedContexts) {
      expect(routeKeyInput({ code: 'Escape' }, ctx)).toEqual({ type: 'RESUME_FROM_PAUSE' });
      expect(routeKeyInput({ code: 'KeyM' }, ctx)).toEqual({ type: 'TOGGLE_MUTE' });

      for (const code of ALL_SHORTCUT_CODES) {
        if (code === 'Escape' || code === 'KeyM') continue;
        expect(routeKeyInput({ code }, ctx)).toBeNull();
        expect(routeKeyInput({ code, altKey: true }, ctx)).toBeNull();
      }
    }
  });

  it('R9: PLAYING enruta Escape, Alt+1..6, Space, Q/W/E, Tab y M', () => {
    const playingCtx: InputContext = { screen: 'PLAYING', activeModal: null };

    expect(routeKeyInput({ code: 'Escape' }, playingCtx)).toEqual({ type: 'OPEN_PAUSE' });

    expect(routeKeyInput({ code: 'Digit1', altKey: true }, playingCtx)).toEqual({
      type: 'SWITCH_TAB',
      tab: 'upgrades',
    });
    expect(routeKeyInput({ code: 'Digit2', altKey: true }, playingCtx)).toEqual({
      type: 'SWITCH_TAB',
      tab: 'skills',
    });
    expect(routeKeyInput({ code: 'Digit3', altKey: true }, playingCtx)).toEqual({
      type: 'SWITCH_TAB',
      tab: 'cargo',
    });
    expect(routeKeyInput({ code: 'Digit4', altKey: true }, playingCtx)).toEqual({
      type: 'SWITCH_TAB',
      tab: 'sectors',
    });
    expect(routeKeyInput({ code: 'Digit5', altKey: true }, playingCtx)).toEqual({
      type: 'SWITCH_TAB',
      tab: 'fleet',
    });
    expect(routeKeyInput({ code: 'Digit6', altKey: true }, playingCtx)).toEqual({
      type: 'SWITCH_TAB',
      tab: 'stats',
    });
    expect(routeKeyInput({ code: 'Digit7', altKey: true }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Space', altKey: true }, playingCtx)).toBeNull();

    expect(routeKeyInput({ code: 'Digit1' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit2' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit3' }, playingCtx)).toBeNull();

    expect(routeKeyInput({ code: 'Space' }, playingCtx)).toEqual({ type: 'TRIGGER_DEFLECTOR' });
    expect(routeKeyInput({ code: 'KeyQ' }, playingCtx)).toEqual({
      type: 'USE_CONSUMABLE',
      index: 0,
    });
    expect(routeKeyInput({ code: 'KeyW' }, playingCtx)).toEqual({
      type: 'USE_CONSUMABLE',
      index: 1,
    });
    expect(routeKeyInput({ code: 'KeyE' }, playingCtx)).toEqual({
      type: 'USE_CONSUMABLE',
      index: 2,
    });
    expect(routeKeyInput({ code: 'Tab' }, playingCtx)).toEqual({ type: 'CYCLE_TARGET' });
    expect(routeKeyInput({ code: 'KeyM' }, playingCtx)).toEqual({ type: 'TOGGLE_MUTE' });

    expect(routeKeyInput({ code: 'Digit4' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit5' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Digit6' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'Enter' }, playingCtx)).toBeNull();
    expect(routeKeyInput({ code: 'KeyA' }, playingCtx)).toBeNull();
  });
});
