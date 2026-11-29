import Phaser from 'phaser';
import { spaceAudio } from '../game/audio';
import {
  formatCredits,
  formatInt,
  formatTimeMMSS,
  getPrestigeCoreReward,
  getPrestigeDamageMultiplier,
  getPrestigeLootMultiplier,
} from '../game/formulas';
import { exportSaveJson, parseAndValidateSaveJson } from '../game/storage';
import { PALETTE, TALENT_DEFINITIONS, type TalentKey } from '../game/types';
import { hexToInt, setTextCached } from './ArenaRenderer';
import type { ModalKind } from './InputRouter';
import {
  PIXEL_PALETTE,
  drawPixelButton,
  drawPixelCornerBrackets,
  drawPixelPanel,
  makePixelTextStyle,
} from './pixelUi';
import { sceneBridge } from './sceneBridge';

interface ModalButtonRefs {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  fill: number;
  border: number;
  textColor: string;
  onClick: (() => void) | null;
}

interface TalentCardRefs {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly badgeText: Phaser.GameObjects.Text;
  readonly titleText: Phaser.GameObjects.Text;
  readonly effectText: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  accentHex: string;
  talentKey: TalentKey | null;
}

const MAX_MODAL_BUTTONS = 5;

export class ModalScene extends Phaser.Scene {
  private backdropGraphics: Phaser.GameObjects.Graphics | null = null;
  private backdropBlocker: Phaser.GameObjects.Zone | null = null;
  private dialogContainer: Phaser.GameObjects.Container | null = null;
  private dialogBg: Phaser.GameObjects.Graphics | null = null;

  private eyebrowText!: Phaser.GameObjects.Text;
  private titleText!: Phaser.GameObjects.Text;
  private bodyText!: Phaser.GameObjects.Text;
  private sectionLabelText!: Phaser.GameObjects.Text;
  private statusText!: Phaser.GameObjects.Text;

  private buttons: ModalButtonRefs[] = [];
  private talentCards: TalentCardRefs[] = [];

  private currentModal: ModalKind | null = null;
  private backupStatus: { text: string; color: string } | null = null;
  private unsubModal: (() => void) | null = null;
  private unsubDraft: (() => void) | null = null;
  private unsubVictory: (() => void) | null = null;
  private unsubLayout: (() => void) | null = null;
  private unsubScreen: (() => void) | null = null;

  constructor() {
    super('modal');
  }

  create(): void {
    this.backdropGraphics = this.add.graphics();
    this.backdropBlocker = this.add.zone(0, 0, 800, 600).setOrigin(0).setInteractive();

    this.dialogContainer = this.add.container(0, 0);
    this.dialogBg = this.add.graphics();
    this.dialogContainer.add(this.dialogBg);

    this.eyebrowText = this.add
      .text(0, 0, '', makePixelTextStyle(10, PALETTE.shipAndDrone))
      .setOrigin(0.5, 0);

    this.titleText = this.add
      .text(
        0,
        0,
        '',
        makePixelTextStyle(18, PALETTE.textPrimary, {
          variant: 'display',
          align: 'center',
          shadowOffset: 2,
        })
      )
      .setOrigin(0.5, 0);

    this.bodyText = this.add
      .text(0, 0, '', {
        ...makePixelTextStyle(12, PALETTE.textSecondary, { bold: false, align: 'center' }),
        lineSpacing: 4,
      })
      .setOrigin(0.5, 0);

    this.sectionLabelText = this.add
      .text(0, 0, '', makePixelTextStyle(10, PALETTE.textSecondary))
      .setOrigin(0.5, 0);

    this.statusText = this.add
      .text(0, 0, '', makePixelTextStyle(10, PALETTE.positive, { align: 'center' }))
      .setOrigin(0.5, 0);

    this.dialogContainer.add([
      this.eyebrowText,
      this.titleText,
      this.bodyText,
      this.sectionLabelText,
      this.statusText,
    ]);

    this.createButtonPool();
    this.createTalentCardPool();

    this.unsubModal = sceneBridge.on('modal:changed', ({ modal }) => {
      if (modal !== 'PAUSE') this.backupStatus = null;
      this.syncModal();
    });
    this.unsubDraft = sceneBridge.on('talent:draft', () => this.syncModal());
    this.unsubVictory = sceneBridge.on('game:victory', () => this.syncModal());
    this.unsubLayout = sceneBridge.on('layout:changed', () => this.layoutAndRender());
    this.unsubScreen = sceneBridge.on('screen:changed', ({ screen }) => {
      if (screen === 'TITLE') {
        this.hideAll();
        this.scene.stop();
        return;
      }
      this.syncModal();
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup);
    this.syncModal();
  }

  private createButtonPool(): void {
    if (!this.dialogContainer) return;
    for (let i = 0; i < MAX_MODAL_BUTTONS; i++) {
      const bg = this.add.graphics();
      const label = this.add
        .text(0, 0, '', makePixelTextStyle(11, PALETTE.textPrimary, { variant: 'display' }))
        .setOrigin(0.5);
      const zone = this.add.zone(0, 0, 120, 36).setOrigin(0).setInteractive({
        useHandCursor: true,
      });

      this.dialogContainer.add([bg, zone, label]);
      const btn: ModalButtonRefs = {
        bg,
        zone,
        label,
        x: 0,
        y: 0,
        w: 120,
        h: 36,
        hovered: false,
        fill: PIXEL_PALETTE.panelBgAlt,
        border: PIXEL_PALETTE.cyan,
        textColor: PALETTE.textPrimary,
        onClick: null,
      };

      zone.on('pointerover', () => {
        btn.hovered = true;
        this.redrawButton(btn);
      });
      zone.on('pointerout', () => {
        btn.hovered = false;
        this.redrawButton(btn);
      });
      zone.on('pointerup', () => {
        spaceAudio.unlockFromUserGesture();
        btn.onClick?.();
      });

      this.buttons.push(btn);
    }
  }

  private createTalentCardPool(): void {
    if (!this.dialogContainer) return;
    for (let i = 0; i < 3; i++) {
      const bg = this.add.graphics();
      const badgeText = this.add
        .text(0, 0, '', makePixelTextStyle(10, PALETTE.shipAndDrone))
        .setOrigin(0, 0);
      const titleText = this.add
        .text(0, 0, '', makePixelTextStyle(13, PALETTE.textPrimary, { variant: 'display' }))
        .setOrigin(0, 0);
      const effectText = this.add
        .text(0, 0, '', makePixelTextStyle(11, PALETTE.textSecondary, { bold: false }))
        .setOrigin(0, 0);
      const zone = this.add.zone(0, 0, 200, 66).setOrigin(0).setInteractive({
        useHandCursor: true,
      });

      this.dialogContainer.add([bg, zone, badgeText, titleText, effectText]);
      const card: TalentCardRefs = {
        bg,
        zone,
        badgeText,
        titleText,
        effectText,
        x: 0,
        y: 0,
        w: 200,
        h: 66,
        hovered: false,
        accentHex: PALETTE.shipAndDrone,
        talentKey: null,
      };

      zone.on('pointerover', () => {
        card.hovered = true;
        this.redrawTalentCard(card);
      });
      zone.on('pointerout', () => {
        card.hovered = false;
        this.redrawTalentCard(card);
      });
      zone.on('pointerup', () => {
        if (!card.talentKey) return;
        this.selectTalent(card.talentKey);
      });

      this.talentCards.push(card);
    }
  }

  private resolveActiveModal(): ModalKind | null {
    if (sceneBridge.getScreen() === 'TITLE') return null;
    const explicit = sceneBridge.getActiveModal();
    if (explicit) return explicit;
    if (sceneBridge.getTalentDraft()) return 'TALENT_DRAFT';
    if (sceneBridge.getScreen() === 'VICTORY') return 'VICTORY';
    if (sceneBridge.getScreen() === 'PAUSED') return 'PAUSE';
    return null;
  }

  private syncModal(): void {
    this.currentModal = this.resolveActiveModal();
    if (!this.currentModal) {
      this.hideAll();
      return;
    }
    this.layoutAndRender();
  }

  private hideAll(): void {
    this.backdropGraphics?.setVisible(false);
    this.backdropBlocker?.setVisible(false);
    this.dialogContainer?.setVisible(false);
  }

  private resetDynamicElements(): void {
    this.sectionLabelText.setVisible(false);
    this.statusText.setVisible(false);
    for (const btn of this.buttons) {
      btn.bg.setVisible(false);
      btn.zone.setVisible(false);
      btn.label.setVisible(false);
      btn.hovered = false;
      btn.onClick = null;
    }
    for (const card of this.talentCards) {
      card.bg.setVisible(false);
      card.zone.setVisible(false);
      card.badgeText.setVisible(false);
      card.titleText.setVisible(false);
      card.effectText.setVisible(false);
      card.hovered = false;
      card.talentKey = null;
    }
  }

  private layoutAndRender(): void {
    if (!this.currentModal || !this.backdropGraphics || !this.backdropBlocker || !this.dialogContainer) {
      return;
    }

    const layout = sceneBridge.getLayout();
    const viewW = layout.width;
    const viewH = layout.height;

    this.backdropGraphics.setVisible(true).clear();
    this.backdropGraphics.fillStyle(0x030508, 0.78);
    this.backdropGraphics.fillRect(0, 0, viewW, viewH);
    this.backdropBlocker.setVisible(true).setPosition(0, 0).setSize(viewW, viewH);

    this.dialogContainer.setVisible(true);
    this.resetDynamicElements();

    const modalW = Math.min(470, Math.max(280, viewW - 28));
    const innerW = modalW - 40;
    const cx = Math.round(modalW / 2);
    const compact = viewH < 600;

    this.titleText.setWordWrapWidth(innerW);
    this.bodyText.setWordWrapWidth(innerW);
    this.statusText.setWordWrapWidth(innerW);

    let totalH = 0;
    let borderColor = hexToInt(PALETTE.shipAndDrone);

    switch (this.currentModal) {
      case 'PAUSE':
        totalH = this.buildPauseModal(innerW, cx, compact);
        borderColor = hexToInt(PALETTE.shipAndDrone);
        break;
      case 'RESET_CONFIRM':
        totalH = this.buildResetModal(innerW, cx);
        borderColor = hexToInt(PALETTE.boss);
        break;
      case 'PRESTIGE_CONFIRM':
        totalH = this.buildPrestigeModal(innerW, cx);
        borderColor = hexToInt(PALETTE.stellarCore);
        break;
      case 'TALENT_DRAFT':
        totalH = this.buildTalentDraftModal(innerW, cx);
        borderColor = hexToInt(PALETTE.stellarCore);
        break;
      case 'VICTORY':
        totalH = this.buildVictoryModal(innerW, cx);
        borderColor = hexToInt(PALETTE.mineralGold);
        break;
    }

    const dx = Math.round((viewW - modalW) / 2);
    const dy = Math.max(12, Math.round((viewH - totalH) / 2));
    this.dialogContainer.setPosition(dx, dy);

    if (this.dialogBg) {
      drawPixelPanel(this.dialogBg, 0, 0, modalW, totalH, {
        fill: PIXEL_PALETTE.panelBg,
        fillAlpha: 0.98,
        bevelTop: borderColor,
        bevelBottom: PIXEL_PALETTE.bevelDark,
        accentColor: borderColor,
        accentSide: 'top',
        steppedCorners: true,
        rivets: true,
        clear: true,
      });
      drawPixelCornerBrackets(this.dialogBg, 2, 2, modalW - 4, totalH - 4, borderColor, 8);
    }
  }

  private buildPauseModal(innerW: number, cx: number, compact: boolean): number {
    let y = compact ? 16 : 22;
    setTextCached(this.eyebrowText, 'SISTEMA EN ESPERA', PALETTE.shipAndDrone);
    this.eyebrowText.setPosition(cx, y);
    y += 18;

    setTextCached(this.titleText, 'MISIÓN EN PAUSA', PALETTE.textPrimary);
    this.titleText.setPosition(cx, y);
    y += this.titleText.height + 8;

    setTextCached(
      this.bodyText,
      'La simulación táctica está detenida. Puedes reanudar o gestionar una copia de seguridad JSON.',
      PALETTE.textSecondary
    );
    this.bodyText.setPosition(cx, y);
    y += this.bodyText.height + 16;

    const gap = 8;
    const halfW = Math.floor((innerW - gap) / 2);
    this.configureButton(0, 20, y, halfW, 38, 'Reanudar [Esc]', PIXEL_PALETTE.cyan, 0xe0f2fe, PIXEL_PALETTE.outerBorderHex, () => {
      sceneBridge.setActiveModal(null);
      sceneBridge.setScreen('PLAYING');
    });
    this.configureButton(
      1,
      20 + halfW + gap,
      y,
      innerW - halfW - gap,
      38,
      'Volver al título',
      0x0b1220,
      0x263a61,
      PALETTE.textPrimary,
      () => {
        sceneBridge.setActiveModal(null);
        sceneBridge.setScreen('TITLE');
      }
    );
    y += 52;

    setTextCached(this.sectionLabelText, 'RESPALDO JSON DE PARTIDA', PALETTE.textSecondary);
    this.sectionLabelText.setPosition(cx, y);
    y += 18;

    const thirdW = Math.floor((innerW - gap * 2) / 3);
    this.configureButton(2, 20, y, thirdW, 34, 'Copiar', 0x091628, 0x1e355c, PALETTE.shipAndDrone, () => {
      void this.copySaveToClipboard();
    });
    this.configureButton(
      3,
      20 + thirdW + gap,
      y,
      thirdW,
      34,
      'Descargar',
      0x091628,
      0x1e355c,
      PALETTE.positive,
      () => this.downloadSaveFile()
    );
    this.configureButton(
      4,
      20 + (thirdW + gap) * 2,
      y,
      innerW - (thirdW + gap) * 2,
      34,
      'Importar',
      0x091628,
      0x1e355c,
      PALETTE.warning,
      () => this.promptImportSaveFile()
    );
    y += 42;

    if (this.backupStatus) {
      setTextCached(this.statusText, this.backupStatus.text, this.backupStatus.color);
      this.statusText.setPosition(cx, y);
      y += this.statusText.height + 12;
    }

    return y + 12;
  }

  private buildResetModal(innerW: number, cx: number): number {
    let y = 22;
    setTextCached(this.eyebrowText, 'CONFIRMACIÓN CRÍTICA', PALETTE.boss);
    this.eyebrowText.setPosition(cx, y);
    y += 18;

    setTextCached(this.titleText, 'REINICIAR PARTIDA', PALETTE.textPrimary);
    this.titleText.setPosition(cx, y);
    y += this.titleText.height + 10;

    setTextCached(
      this.bodyText,
      'Se borrarán permanentemente créditos, núcleos, mejoras, tecnologías, flota y sectores desbloqueados. Esta acción no se puede deshacer.',
      PALETTE.textSecondary
    );
    this.bodyText.setPosition(cx, y);
    y += this.bodyText.height + 20;

    const gap = 8;
    const halfW = Math.floor((innerW - gap) / 2);
    this.configureButton(0, 20, y, halfW, 38, 'Confirmar reinicio', 0x3b0a18, hexToInt(PALETTE.boss), '#FFE4E6', () => {
      const engine = sceneBridge.getEngine();
      if (engine) {
        engine.resetRun();
        sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
      }
      sceneBridge.setActiveModal(null);
      sceneBridge.setScreen('PLAYING');
    });
    this.configureButton(
      1,
      20 + halfW + gap,
      y,
      innerW - halfW - gap,
      38,
      'Cancelar [Esc]',
      0x0b1220,
      0x263a61,
      PALETTE.textPrimary,
      () => sceneBridge.setActiveModal(null)
    );
    return y + 58;
  }

  private buildPrestigeModal(innerW: number, cx: number): number {
    const snap = sceneBridge.getEngine()?.getSnapshot();
    const curLevel = snap?.prestigioNivel ?? 0;
    const maxWave = snap?.maxOleadaAnomalia ?? 0;
    const reward = getPrestigeCoreReward(curLevel, maxWave);
    const nextLevel = curLevel + 1;
    const dmgPct = Math.round((getPrestigeDamageMultiplier(nextLevel) - 1) * 100);
    const lootPct = Math.round((getPrestigeLootMultiplier(nextLevel) - 1) * 100);

    let y = 22;
    setTextCached(this.eyebrowText, 'PRESTIGIO HIPERESPACIAL', PALETTE.stellarCore);
    this.eyebrowText.setPosition(cx, y);
    y += 18;

    setTextCached(this.titleText, `SALTO HIPERESPACIAL · NV. ${nextLevel}`, PALETTE.textPrimary);
    this.titleText.setPosition(cx, y);
    y += this.titleText.height + 10;

    setTextCached(
      this.bodyText,
      `Obtendrás +${reward} Núcleos Estelares y bonificación permanente de +${dmgPct} % daño y +${lootPct} % botín.\nConservarás tus núcleos, tecnologías y acceso a la Anomalía Infinita; se reiniciarán créditos, mejoras, flota y sectores.`,
      PALETTE.textSecondary
    );
    this.bodyText.setPosition(cx, y);
    y += this.bodyText.height + 20;

    const gap = 8;
    const halfW = Math.floor((innerW - gap) / 2);
    this.configureButton(
      0,
      20,
      y,
      halfW,
      38,
      `Confirmar (+${reward} Núc.)`,
      0x250b3b,
      hexToInt(PALETTE.stellarCore),
      PALETTE.stellarCore,
      () => {
        const engine = sceneBridge.getEngine();
        if (engine) {
          engine.performPrestige();
          sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
        }
        sceneBridge.setActiveModal(null);
      }
    );
    this.configureButton(
      1,
      20 + halfW + gap,
      y,
      innerW - halfW - gap,
      38,
      'Cancelar [Esc]',
      0x0b1220,
      0x263a61,
      PALETTE.textPrimary,
      () => sceneBridge.setActiveModal(null)
    );
    return y + 58;
  }

  private buildTalentDraftModal(innerW: number, cx: number): number {
    const draft = sceneBridge.getTalentDraft();
    const snap = sceneBridge.getEngine()?.getSnapshot();
    const rank = draft?.newRank ?? snap?.rango ?? 2;
    const choices = draft?.choices ?? [];

    let y = 20;
    setTextCached(this.eyebrowText, `ASCENSO DE RANGO · NIVEL ${rank}`, PALETTE.stellarCore);
    this.eyebrowText.setPosition(cx, y);
    y += 18;

    setTextCached(this.titleText, 'ELIGE UN TALENTO DE COMBATE', PALETTE.textPrimary);
    this.titleText.setPosition(cx, y);
    y += this.titleText.height + 6;

    setTextCached(
      this.bodyText,
      'Haz clic en una tarjeta o pulsa 1, 2 o 3 para aplicar la mejora y reanudar.',
      PALETTE.textSecondary
    );
    this.bodyText.setPosition(cx, y);
    y += this.bodyText.height + 14;

    choices.slice(0, 3).forEach((key, idx) => {
      const def = TALENT_DEFINITIONS.find((t) => t.key === key);
      const card = this.talentCards[idx];
      if (!def || !card) return;

      const owned = snap?.talentos[key] ?? 0;
      const cardH = 72;
      card.x = 20;
      card.y = y;
      card.w = innerW;
      card.h = cardH;
      card.accentHex = def.color;
      card.talentKey = key;

      card.zone.setVisible(true).setPosition(20, y).setSize(innerW, cardH);
      card.bg.setVisible(true);
      setTextCached(
        card.badgeText,
        owned > 0 ? `[${idx + 1}] TALENTO · ACTUAL ×${owned}` : `[${idx + 1}] TALENTO`,
        def.color
      );
      card.badgeText.setPosition(32, y + 8);

      setTextCached(card.titleText, def.nombre, PALETTE.textPrimary);
      card.titleText.setPosition(32, y + 23);

      card.effectText.setWordWrapWidth(innerW - 24);
      setTextCached(card.effectText, def.efecto, PALETTE.textSecondary);
      card.effectText.setPosition(32, y + 43);

      this.redrawTalentCard(card);
      y += cardH + 10;
    });

    return y + 10;
  }

  private buildVictoryModal(innerW: number, cx: number): number {
    const snap = sceneBridge.getEngine()?.getSnapshot();
    let y = 22;
    setTextCached(this.eyebrowText, 'SECTOR 4 COMPLETADO', PALETTE.mineralGold);
    this.eyebrowText.setPosition(cx, y);
    y += 18;

    setTextCached(this.titleText, '¡NÚCLEO ESTELAR CONQUISTADO!', PALETTE.textPrimary);
    this.titleText.setPosition(cx, y);
    y += this.titleText.height + 10;

    const summary = snap
      ? `Has derrotado al Guardián Solar. La Anomalía Infinita y el Salto Hiperespacial ya están desbloqueados.\n\nTiempo: ${formatTimeMMSS(snap.tiempoJugadoSegundos)}  ·  Bajas: ${formatInt(snap.estadisticas.objetivosDestruidos)}\nDPS máx.: ${formatInt(snap.estadisticas.mejorDps)}/s  ·  Créditos: ${formatCredits(snap.estadisticas.creditosTotalesGanados)}`
      : 'Has derrotado al Guardián Solar. La Anomalía Infinita y el Salto Hiperespacial ya están desbloqueados.';

    setTextCached(this.bodyText, summary, PALETTE.textSecondary);
    this.bodyText.setPosition(cx, y);
    y += this.bodyText.height + 20;

    this.configureButton(
      0,
      20,
      y,
      innerW,
      40,
      'Continuar en modo infinito [Esc]',
      PIXEL_PALETTE.cyan,
      0xe0f2fe,
      PIXEL_PALETTE.outerBorderHex,
      () => {
        sceneBridge.setActiveModal(null);
        sceneBridge.setScreen('PLAYING');
      }
    );
    return y + 60;
  }

  private configureButton(
    index: number,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fill: number,
    border: number,
    textColor: string,
    onClick: () => void
  ): void {
    const btn = this.buttons[index];
    if (!btn) return;

    btn.x = Math.round(x);
    btn.y = Math.round(y);
    btn.w = Math.round(w);
    btn.h = Math.round(h);
    btn.fill = fill;
    btn.border = border;
    btn.textColor = textColor;
    btn.onClick = onClick;

    btn.bg.setVisible(true);
    btn.zone.setVisible(true).setPosition(btn.x, btn.y).setSize(btn.w, btn.h);
    setTextCached(btn.label, label, textColor);
    btn.label.setPosition(Math.round(btn.x + btn.w / 2), Math.round(btn.y + btn.h / 2));
    this.redrawButton(btn);
  }

  private redrawButton(btn: ModalButtonRefs): void {
    if (!btn.bg.visible) return;
    const isBrightFill = btn.fill === PIXEL_PALETTE.cyan || btn.fill === PIXEL_PALETTE.amber;
    drawPixelButton(btn.bg, btn.x, btn.y, btn.w, btn.h, {
      fill: btn.fill,
      bevelTop: isBrightFill ? 0xe0f2fe : btn.hovered ? PIXEL_PALETTE.cyan : btn.border,
      bevelBottom: isBrightFill ? 0x0369a1 : PIXEL_PALETTE.bevelDark,
      accentColor: btn.border,
      enabled: true,
      hovered: btn.hovered,
      active: isBrightFill,
      clear: true,
    });
  }

  private redrawTalentCard(card: TalentCardRefs): void {
    if (!card.bg.visible) return;
    const accentInt = hexToInt(card.accentHex);
    drawPixelPanel(card.bg, card.x, card.y, card.w, card.h, {
      fill: card.hovered ? PIXEL_PALETTE.panelBgAlt : PIXEL_PALETTE.panelBgDeep,
      fillAlpha: 0.98,
      bevelTop: card.hovered ? accentInt : PIXEL_PALETTE.bevelLightStrong,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      accentColor: accentInt,
      rivets: true,
      clear: true,
    });
  }

  private selectTalent(key: TalentKey): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
    sceneBridge.clearTalentDraft();
    engine.chooseTalent(key);
    sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
  }

  private async copySaveToClipboard(): Promise<void> {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
    const json = exportSaveJson(engine.exportSave());
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(json);
      this.setBackupStatus('JSON copiado al portapapeles.', PALETTE.positive);
    } catch {
      this.setBackupStatus('Portapapeles no disponible en este navegador.', PALETTE.warning);
    }
  }

  private downloadSaveFile(): void {
    const engine = sceneBridge.getEngine();
    if (!engine) return;
    const json = exportSaveJson(engine.exportSave());
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'orbita-titan-save.json';
    link.click();
    URL.revokeObjectURL(url);
    this.setBackupStatus('Archivo orbita-titan-save.json descargado.', PALETTE.positive);
  }

  private promptImportSaveFile(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const rawText = await file.text();
        const validated = parseAndValidateSaveJson(rawText);
        const engine = sceneBridge.getEngine();
        if (!validated || !engine) {
          this.setBackupStatus('Archivo JSON inválido o corrupto.', PALETTE.boss);
          return;
        }
        engine.importSave(validated);
        sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
        this.setBackupStatus('Partida importada correctamente.', PALETTE.positive);
      } catch {
        this.setBackupStatus('No se pudo leer el archivo seleccionado.', PALETTE.boss);
      }
    };
    input.click();
  }

  private setBackupStatus(text: string, color: string): void {
    this.backupStatus = { text, color };
    if (this.currentModal === 'PAUSE') {
      this.layoutAndRender();
    }
  }

  private readonly cleanup = (): void => {
    this.unsubModal?.();
    this.unsubModal = null;
    this.unsubDraft?.();
    this.unsubDraft = null;
    this.unsubVictory?.();
    this.unsubVictory = null;
    this.unsubLayout?.();
    this.unsubLayout = null;
    this.unsubScreen?.();
    this.unsubScreen = null;

    this.dialogContainer?.destroy(true);
    this.dialogContainer = null;
    this.dialogBg = null;
    this.buttons = [];
    this.talentCards = [];

    this.backdropGraphics?.destroy();
    this.backdropGraphics = null;
    this.backdropBlocker?.destroy();
    this.backdropBlocker = null;
  };
}
