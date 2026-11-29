import Phaser from 'phaser';
import {
  formatCredits,
  formatInt,
  getBulkUpgradePreview,
  getNextUpgradeDeltaLabel,
  getPrestigeCoreReward,
  getUpgradeCost,
  getUpgradeEffectLabel,
  getUpgradeLevel,
  isOverdriveSupported,
} from '../../game/formulas';
import {
  PALETTE,
  PLANETS,
  PLANET_LIST,
  TECH_TREE_NODES,
  UPGRADE_DEFINITIONS,
  type PlanetId,
  type TechNodeDefinition,
  type TechNodeKey,
  type UpgradeBuyAmount,
  type UpgradeDefinition,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import type { UiSnapshot } from '../PanelHeader';
import { sceneBridge } from '../sceneBridge';

export interface TabMountOptions {
  readonly canAcceptClick: (x: number, y: number) => boolean;
  readonly onEngineMutated?: () => void;
}

interface InteractiveCardBtn {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
  enabled: boolean;
  onClick: () => void;
}

interface UpgradeCardRefs {
  readonly def: UpgradeDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly titleText: Phaser.GameObjects.Text;
  readonly levelText: Phaser.GameObjects.Text;
  readonly effectText: Phaser.GameObjects.Text;
  readonly nextText: Phaser.GameObjects.Text;
  readonly milestoneText: Phaser.GameObjects.Text;
  readonly buyBtn: InteractiveCardBtn;
  y: number;
  h: number;
}

interface TechNodeRefs {
  readonly def: TechNodeDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly titleText: Phaser.GameObjects.Text;
  readonly costText: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
}

const PAD_X = 12;
const GAP = 8;

function createCardButton(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  canAccept: (x: number, y: number) => boolean,
  isVisible: () => boolean,
  onRefresh: () => void,
  onClick: () => void,
  fontSize = '10.5px'
): InteractiveCardBtn {
  const bg = scene.add.graphics();
  const label = scene.add
    .text(0, 0, '', {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize,
      fontStyle: 'bold',
      color: PALETTE.textPrimary,
    })
    .setOrigin(0.5);
  const zone = scene.add.zone(0, 0, 40, 26).setOrigin(0).setInteractive({
    useHandCursor: true,
  });

  parent.add([bg, zone, label]);

  const btn: InteractiveCardBtn = {
    bg,
    zone,
    label,
    x: 0,
    y: 0,
    w: 40,
    h: 26,
    hovered: false,
    enabled: true,
    onClick,
  };

  zone.on('pointerover', () => {
    if (!isVisible()) return;
    btn.hovered = true;
    onRefresh();
  });
  zone.on('pointerout', () => {
    btn.hovered = false;
    onRefresh();
  });
  zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
    if (!isVisible() || !btn.enabled || !canAccept(pointer.x, pointer.y)) return;
    btn.onClick();
  });

  return btn;
}

function placeBtn(btn: InteractiveCardBtn, x: number, y: number, w: number, h: number): void {
  btn.x = x;
  btn.y = y;
  btn.w = w;
  btn.h = h;
  btn.zone.setPosition(x, y).setSize(w, h);
  btn.label.setPosition(x + w / 2, y + h / 2);
}

function drawBtn(
  btn: InteractiveCardBtn,
  text: string,
  fill: number,
  border: number,
  textColor: string,
  enabled: boolean
): void {
  btn.enabled = enabled;
  if (btn.zone.input) {
    btn.zone.input.cursor = enabled ? 'pointer' : 'not-allowed';
  }
  btn.bg.clear();
  btn.bg.fillStyle(fill, enabled ? 0.96 : 0.65);
  btn.bg.fillRoundedRect(btn.x, btn.y, btn.w, btn.h, 4);
  btn.bg.lineStyle(1.2, border, enabled && btn.hovered ? 1 : 0.8);
  btn.bg.strokeRoundedRect(btn.x, btn.y, btn.w, btn.h, 4);
  setTextCached(btn.label, text, textColor);
}

function setBtnVisible(btn: InteractiveCardBtn, visible: boolean): void {
  btn.bg.setVisible(visible);
  btn.zone.setVisible(visible);
  btn.label.setVisible(visible);
}

export class UpgradesTab {
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly contractBg: Phaser.GameObjects.Graphics;
  private readonly contractHeaderText: Phaser.GameObjects.Text;
  private readonly contractRewardText: Phaser.GameObjects.Text;
  private readonly contractTitleText: Phaser.GameObjects.Text;
  private readonly contractProgressText: Phaser.GameObjects.Text;

  private readonly sectorSectionText: Phaser.GameObjects.Text;
  private readonly sectorBtns: InteractiveCardBtn[] = [];
  private readonly sectorStatusText: Phaser.GameObjects.Text;
  private readonly bossBtn: InteractiveCardBtn;
  private readonly anomalyBtn: InteractiveCardBtn;
  private readonly prestigeBtn: InteractiveCardBtn;

  private readonly upgradesSectionText: Phaser.GameObjects.Text;
  private readonly amountBtns: { amount: UpgradeBuyAmount; btn: InteractiveCardBtn }[] = [];
  private readonly upgradeCards: UpgradeCardRefs[] = [];

  private width = 340;
  private contentHeight = 600;
  private visible = true;
  private buyAmount: UpgradeBuyAmount = 1;
  private lastSnapshot: UiSnapshot | null = null;
  private lastLayoutSignature = '';
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    options: TabMountOptions
  ) {
    this.options = options;
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    const ox = (size: string, color: string = PALETTE.textPrimary) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: size,
        fontStyle: 'bold',
        color,
      });
    const mono = (size: string, color: string = PALETTE.textSecondary, bold = false) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: size,
        fontStyle: bold ? 'bold' : 'normal',
        color,
      });

    this.contractBg = scene.add.graphics();
    this.contractHeaderText = mono('9.5px', PALETTE.shipAndDrone, true);
    this.contractRewardText = mono('10px', PALETTE.positive, true).setOrigin(1, 0);
    this.contractTitleText = ox('12px', PALETTE.textPrimary);
    this.contractProgressText = mono('10px', PALETTE.textSecondary, true).setOrigin(1, 0);
    this.container.add([
      this.contractBg,
      this.contractHeaderText,
      this.contractRewardText,
      this.contractTitleText,
      this.contractProgressText,
    ]);

    this.sectorSectionText = mono('10px', PALETTE.textSecondary, true);
    this.sectorStatusText = mono('10px', PALETTE.textSecondary);
    this.container.add([this.sectorSectionText, this.sectorStatusText]);

    for (const planet of PLANET_LIST) {
      const pid: PlanetId = planet.id;
      this.sectorBtns.push(
        createCardButton(
          scene,
          this.container,
          options.canAcceptClick,
          isVis,
          refresh,
          () => {
            const engine = sceneBridge.getEngine();
            if (!engine) return;
            engine.selectPlanet(pid);
            this.options.onEngineMutated?.();
          },
          '10.5px'
        )
      );
    }

    this.bossBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.challengeBoss();
        this.options.onEngineMutated?.();
      },
      '11px'
    );

    this.anomalyBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.toggleAnomaly();
        this.options.onEngineMutated?.();
      },
      '10.5px'
    );

    this.prestigeBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        sceneBridge.setActiveModal('PRESTIGE_CONFIRM');
      },
      '10.5px'
    );

    this.upgradesSectionText = mono('10px', PALETTE.textSecondary, true);
    this.container.add(this.upgradesSectionText);

    const amounts: UpgradeBuyAmount[] = [1, 5, 'max'];
    for (const amt of amounts) {
      const btn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          this.buyAmount = amt;
          refresh();
        },
        '10px'
      );
      this.amountBtns.push({ amount: amt, btn });
    }

    for (const def of UPGRADE_DEFINITIONS) {
      const bg = scene.add.graphics();
      const titleText = ox('12.5px', PALETTE.textPrimary);
      const levelText = mono('10px', PALETTE.shipAndDrone, true).setOrigin(1, 0);
      const effectText = mono('10.5px', PALETTE.textPrimary);
      const nextText = mono('10px', PALETTE.positive);
      const milestoneText = mono('9.5px', PALETTE.textSecondary);
      this.container.add([bg, titleText, levelText, effectText, nextText, milestoneText]);

      const buyBtn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          engine.buyUpgrade(def.key, this.buyAmount);
          this.options.onEngineMutated?.();
        },
        '10.5px'
      );

      this.upgradeCards.push({
        def,
        bg,
        titleText,
        levelText,
        effectText,
        nextText,
        milestoneText,
        buyBtn,
        y: 0,
        h: 92,
      });
    }

    this.layoutAll(null);
  }

  setWidth(width: number): number {
    this.width = Math.max(260, width);
    this.layoutAll(this.lastSnapshot);
    if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    return this.contentHeight;
  }

  update(snapshot: UiSnapshot): number {
    if (this.destroyed) return this.contentHeight;
    this.lastSnapshot = snapshot;
    const sig = this.computeLayoutSignature(snapshot);
    if (sig !== this.lastLayoutSignature) {
      this.layoutAll(snapshot);
    }
    this.renderSnapshot(snapshot);
    return this.contentHeight;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.container.setVisible(visible);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy(true);
  }

  private computeLayoutSignature(s: UiSnapshot): string {
    const planet = PLANETS[s.planetaActual];
    const progress = s.objetivosPorPlaneta[s.planetaActual];
    const canBoss = !s.anomaliaActiva && s.jefeActivo === null && progress >= planet.umbralJefe;
    return `${this.width}:${s.contratoActivo !== null}:${canBoss}:${s.anomaliaDesbloqueada}`;
  }

  private layoutAll(s: UiSnapshot | null): void {
    this.lastLayoutSignature = s ? this.computeLayoutSignature(s) : `${this.width}:init`;
    const innerW = this.width - PAD_X * 2;
    let y = 10;

    if (!s || s.contratoActivo !== null) {
      this.contractHeaderText.setPosition(PAD_X + 10, y + 7);
      this.contractRewardText.setPosition(PAD_X + innerW - 10, y + 7);
      this.contractTitleText.setPosition(PAD_X + 10, y + 22);
      this.contractProgressText.setPosition(PAD_X + innerW - 10, y + 24);
      y += 58 + GAP;
    }

    this.sectorSectionText.setPosition(PAD_X, y);
    y += 16;

    const secBtnGap = 5;
    const secBtnW = Math.floor((innerW - secBtnGap * 3) / 4);
    this.sectorBtns.forEach((btn, idx) => {
      const w = idx === 3 ? innerW - secBtnW * 3 - secBtnGap * 3 : secBtnW;
      placeBtn(btn, PAD_X + idx * (secBtnW + secBtnGap), y, w, 28);
    });
    y += 34;

    const planet = s ? PLANETS[s.planetaActual] : PLANETS[1];
    const progress = s ? s.objetivosPorPlaneta[s.planetaActual] : 0;
    const showBossBtn = s !== null && !s.anomaliaActiva && s.jefeActivo === null && progress >= planet.umbralJefe;

    if (showBossBtn) {
      setBtnVisible(this.bossBtn, true);
      placeBtn(this.bossBtn, PAD_X, y, innerW, 28);
      this.sectorStatusText.setVisible(false);
      y += 34;
    } else {
      setBtnVisible(this.bossBtn, false);
      this.sectorStatusText.setPosition(PAD_X, y);
      y += 18;
    }

    if (s?.anomaliaDesbloqueada) {
      setBtnVisible(this.anomalyBtn, true);
      setBtnVisible(this.prestigeBtn, true);
      const halfW = Math.floor((innerW - 6) / 2);
      placeBtn(this.anomalyBtn, PAD_X, y, halfW, 28);
      placeBtn(this.prestigeBtn, PAD_X + halfW + 6, y, innerW - halfW - 6, 28);
      y += 34;
    } else {
      setBtnVisible(this.anomalyBtn, false);
      setBtnVisible(this.prestigeBtn, false);
    }

    y += 4;
    this.upgradesSectionText.setPosition(PAD_X, y + 4);
    const amtW = 36;
    const amtGap = 4;
    this.amountBtns.forEach((entry, idx) => {
      const bx = PAD_X + innerW - (3 - idx) * amtW - (2 - idx) * amtGap;
      placeBtn(entry.btn, bx, y, amtW, 22);
    });
    y += 28;

    for (const card of this.upgradeCards) {
      const hasMilestones = card.def.hitos.length > 0;
      const cardH = hasMilestones ? 96 : 78;
      card.y = y;
      card.h = cardH;
      card.titleText.setPosition(PAD_X + 10, y + 8);
      card.levelText.setPosition(PAD_X + innerW - 10, y + 9);
      card.effectText.setPosition(PAD_X + 10, y + 26);
      card.nextText.setPosition(PAD_X + 10, y + 42);
      if (hasMilestones) {
        card.milestoneText.setVisible(true).setPosition(PAD_X + 10, y + 57);
      } else {
        card.milestoneText.setVisible(false);
      }

      const btnW = Math.min(138, Math.floor(innerW * 0.43));
      placeBtn(card.buyBtn, PAD_X + innerW - btnW - 10, y + cardH - 32, btnW, 24);
      y += cardH + GAP;
    }

    this.contentHeight = y + 6;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - PAD_X * 2;
    this.renderContractCard(s, innerW);
    this.renderSectorControls(s, innerW);
    this.renderUpgradeCards(s, innerW);
  }

  private renderContractCard(s: UiSnapshot, innerW: number): void {
    const g = this.contractBg;
    g.clear();
    const contract = s.contratoActivo;
    if (!contract) {
      this.contractHeaderText.setVisible(false);
      this.contractRewardText.setVisible(false);
      this.contractTitleText.setVisible(false);
      this.contractProgressText.setVisible(false);
      return;
    }

    const y = 10;
    g.fillStyle(0x060b16, 0.96);
    g.fillRoundedRect(PAD_X, y, innerW, 58, 6);
    g.lineStyle(1.2, hexToInt(PALETTE.shipAndDrone), 0.55);
    g.strokeRoundedRect(PAD_X, y, innerW, 58, 6);

    const reward =
      contract.recompensaNucleos > 0
        ? `+${formatCredits(contract.recompensaCreditos)} +${contract.recompensaNucleos} Núc.`
        : `+${formatCredits(contract.recompensaCreditos)}`;
    setTextCached(this.contractHeaderText, 'CONTRATO DE SECTOR', PALETTE.shipAndDrone);
    setTextCached(this.contractRewardText, reward, PALETTE.positive);
    setTextCached(this.contractTitleText, contract.titulo, PALETTE.textPrimary);
    setTextCached(
      this.contractProgressText,
      `${formatInt(contract.progreso)} / ${formatInt(contract.meta)}`,
      PALETTE.textSecondary
    );

    const pct = Math.max(0, Math.min(1, contract.progreso / Math.max(1, contract.meta)));
    g.fillStyle(0x101829, 1);
    g.fillRoundedRect(PAD_X + 10, y + 44, innerW - 20, 5, 2);
    g.fillStyle(hexToInt(PALETTE.positive), 1);
    g.fillRoundedRect(PAD_X + 10, y + 44, (innerW - 20) * pct, 5, 2);
  }

  private renderSectorControls(s: UiSnapshot, _innerW: number): void {
    setTextCached(this.sectorSectionText, 'SECTORES PLANETARIOS', PALETTE.textSecondary);

    PLANET_LIST.forEach((planet, idx) => {
      const btn = this.sectorBtns[idx];
      const unlocked = planet.id <= s.planetasDesbloqueados;
      const active = !s.anomaliaActiva && s.planetaActual === planet.id;
      const label = unlocked ? `P${planet.id}` : `🔒 P${planet.id}`;
      drawBtn(
        btn,
        label,
        active ? 0x092433 : unlocked ? 0x09101d : 0x05080f,
        active ? hexToInt(PALETTE.shipAndDrone) : unlocked ? 0x223456 : 0x131c30,
        active ? PALETTE.shipAndDrone : unlocked ? PALETTE.textPrimary : PALETTE.textSecondary,
        unlocked
      );
    });

    const planet = PLANETS[s.planetaActual];
    const progress = s.objetivosPorPlaneta[s.planetaActual];
    if (this.bossBtn.zone.visible) {
      drawBtn(
        this.bossBtn,
        `⚔ Desafiar jefe: ${planet.jefeNombre}`,
        0x260814,
        hexToInt(PALETTE.boss),
        '#FFE4E6',
        true
      );
    } else if (s.anomaliaActiva) {
      setTextCached(
        this.sectorStatusText,
        `Anomalía Infinita · Oleada ${s.oleadaAnomalia} (Máx ${s.maxOleadaAnomalia})`,
        PALETTE.stellarCore
      );
    } else if (s.jefeActivo) {
      setTextCached(
        this.sectorStatusText,
        `Combate jefe: ${s.jefeActivo.nombre}`,
        PALETTE.boss
      );
    } else {
      setTextCached(
        this.sectorStatusText,
        `${planet.nombre}: ${formatInt(progress)}/${formatInt(planet.umbralJefe)} para jefe`,
        PALETTE.textSecondary
      );
    }

    if (s.anomaliaDesbloqueada) {
      drawBtn(
        this.anomalyBtn,
        s.anomaliaActiva ? 'Salir Anomalía' : 'Anomalía Infinita',
        s.anomaliaActiva ? 0x230a38 : 0x0e0920,
        hexToInt(PALETTE.stellarCore),
        PALETTE.stellarCore,
        true
      );

      const coreReward = getPrestigeCoreReward(s.prestigioNivel, s.maxOleadaAnomalia);
      drawBtn(
        this.prestigeBtn,
        `Salto (+${coreReward} Núc.)`,
        0x1d0b2b,
        hexToInt(PALETTE.warning),
        PALETTE.warning,
        true
      );
    }
  }

  private renderUpgradeCards(s: UiSnapshot, innerW: number): void {
    setTextCached(this.upgradesSectionText, 'MEJORAS DE NAVE', PALETTE.textSecondary);

    for (const entry of this.amountBtns) {
      const selected = this.buyAmount === entry.amount;
      const text = entry.amount === 'max' ? 'MÁX' : `×${entry.amount}`;
      drawBtn(
        entry.btn,
        text,
        selected ? 0x0b2533 : 0x070c16,
        selected ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
        selected ? PALETTE.shipAndDrone : PALETTE.textSecondary,
        true
      );
    }

    for (const card of this.upgradeCards) {
      const def = card.def;
      const level = getUpgradeLevel(s.mejoras, def.key);
      const odLevel = isOverdriveSupported(def.key) ? s.sobremarcha[def.key] : 0;
      const isAtCap = level >= def.tope;
      const isOverdrive = isAtCap && isOverdriveSupported(def.key);

      const preview = getBulkUpgradePreview(
        def.key,
        level,
        odLevel,
        this.buyAmount,
        s.creditos
      );
      const singleCost = getUpgradeCost(def.key, level, odLevel);
      const affordable =
        !preview.isMaxed && preview.totalCost !== null && s.creditos >= preview.totalCost;

      const g = card.bg;
      g.clear();
      g.fillStyle(0x060b16, 0.96);
      g.fillRoundedRect(PAD_X, card.y, innerW, card.h, 6);
      const cardBorder = isOverdrive
        ? hexToInt(PALETTE.stellarCore)
        : affordable
          ? 0x264473
          : 0x162238;
      g.lineStyle(1.1, cardBorder, 0.9);
      g.strokeRoundedRect(PAD_X, card.y, innerW, card.h, 6);

      setTextCached(card.titleText, def.nombre, PALETTE.textPrimary);

      const lvText =
        def.tipo === 'Único'
          ? level >= 1
            ? 'ACTIVA'
            : 'ÚNICO'
          : odLevel > 0
            ? `Nv.${level}/${def.tope} · SM +${odLevel}`
            : `Nv.${level}/${def.tope}`;
      setTextCached(
        card.levelText,
        lvText,
        odLevel > 0 ? PALETTE.stellarCore : isAtCap ? PALETTE.positive : PALETTE.shipAndDrone
      );

      setTextCached(
        card.effectText,
        getUpgradeEffectLabel(def.key, level, odLevel, s.mejoras.autoventa),
        PALETTE.textPrimary
      );

      const nextLabel = getNextUpgradeDeltaLabel(
        def.key,
        level,
        isOverdrive,
        s.mejoras.autoventa
      );
      setTextCached(
        card.nextText,
        nextLabel ? `Sig.: ${nextLabel}` : 'Mejora completada',
        isOverdrive ? PALETTE.stellarCore : nextLabel ? PALETTE.positive : PALETTE.textSecondary
      );

      if (def.hitos.length > 0) {
        const nextMilestone = def.hitos.find((h) => level < h.nivel);
        const milestoneStr = nextMilestone
          ? `Hito nv.${nextMilestone.nivel}: ${nextMilestone.efecto}`
          : `Todos los hitos (${def.hitos.length}/${def.hitos.length}) ✓`;
        setTextCached(
          card.milestoneText,
          milestoneStr,
          nextMilestone ? PALETTE.mineralGold : PALETTE.positive
        );
      }

      if (preview.isMaxed || singleCost === null || preview.totalCost === null) {
        drawBtn(card.buyBtn, 'MÁXIMO', 0x06261a, hexToInt(PALETTE.positive), PALETTE.positive, false);
      } else {
        const prefix = preview.levels > 1 ? `+${preview.levels} · ` : isOverdrive ? 'SM · ' : '';
        drawBtn(
          card.buyBtn,
          `${prefix}${formatCredits(preview.totalCost)}`,
          affordable ? (isOverdrive ? 0x1d0b2e : 0x092234) : 0x070b14,
          affordable
            ? hexToInt(isOverdrive ? PALETTE.stellarCore : PALETTE.shipAndDrone)
            : 0x1a2742,
          affordable
            ? isOverdrive
              ? PALETTE.stellarCore
              : PALETTE.shipAndDrone
            : PALETTE.textSecondary,
          affordable
        );
      }
    }
  }
}

export class TechTreeTab {
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly headerTitleText: Phaser.GameObjects.Text;
  private readonly coresBadgeText: Phaser.GameObjects.Text;
  private readonly linesGraphics: Phaser.GameObjects.Graphics;
  private readonly nodes: TechNodeRefs[] = [];

  private readonly inspectorBg: Phaser.GameObjects.Graphics;
  private readonly inspectorTitleText: Phaser.GameObjects.Text;
  private readonly inspectorBranchText: Phaser.GameObjects.Text;
  private readonly inspectorDescText: Phaser.GameObjects.Text;
  private readonly inspectorReqText: Phaser.GameObjects.Text;
  private readonly unlockBtn: InteractiveCardBtn;

  private selectedKey: TechNodeKey = 'imanCuantico';
  private width = 340;
  private contentHeight = 460;
  private visible = true;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    options: TabMountOptions
  ) {
    this.options = options;
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    const ox = (size: string, color: string = PALETTE.textPrimary) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: size,
        fontStyle: 'bold',
        color,
      });
    const mono = (size: string, color: string = PALETTE.textSecondary, bold = false) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: size,
        fontStyle: bold ? 'bold' : 'normal',
        color,
      });

    this.headerTitleText = mono('10px', PALETTE.textSecondary, true);
    this.coresBadgeText = mono('11px', PALETTE.stellarCore, true).setOrigin(1, 0);
    this.linesGraphics = scene.add.graphics();
    this.container.add([this.headerTitleText, this.coresBadgeText, this.linesGraphics]);

    for (const def of TECH_TREE_NODES) {
      const bg = scene.add.graphics();
      const titleText = scene.add
        .text(0, 0, def.nombre, {
          fontFamily: '"Oxanium", sans-serif',
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: PALETTE.textPrimary,
          align: 'center',
        })
        .setOrigin(0.5, 0);
      const costText = mono('9.5px', PALETTE.stellarCore, true).setOrigin(0.5, 1);
      const zone = scene.add.zone(0, 0, 80, 64).setOrigin(0).setInteractive({
        useHandCursor: true,
      });

      this.container.add([bg, zone, titleText, costText]);
      const nodeRef: TechNodeRefs = {
        def,
        bg,
        zone,
        titleText,
        costText,
        x: 0,
        y: 0,
        w: 80,
        h: 64,
        hovered: false,
      };

      zone.on('pointerover', () => {
        if (!isVis()) return;
        nodeRef.hovered = true;
        refresh();
      });
      zone.on('pointerout', () => {
        nodeRef.hovered = false;
        refresh();
      });
      zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (!isVis() || !options.canAcceptClick(pointer.x, pointer.y)) return;
        this.selectedKey = def.key;
        refresh();
      });

      this.nodes.push(nodeRef);
    }

    this.inspectorBg = scene.add.graphics();
    this.inspectorTitleText = ox('13px', PALETTE.textPrimary);
    this.inspectorBranchText = mono('10px', PALETTE.stellarCore, true).setOrigin(1, 0);
    this.inspectorDescText = scene.add.text(0, 0, '', {
      fontFamily: '"DM Sans", sans-serif',
      fontSize: '11.5px',
      color: PALETTE.textSecondary,
    });
    this.inspectorReqText = mono('10px', PALETTE.textSecondary);
    this.container.add([
      this.inspectorBg,
      this.inspectorTitleText,
      this.inspectorBranchText,
      this.inspectorDescText,
      this.inspectorReqText,
    ]);

    this.unlockBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.buyTechNode(this.selectedKey);
        this.options.onEngineMutated?.();
      },
      '11px'
    );

    this.layoutAll();
  }

  setWidth(width: number): number {
    this.width = Math.max(260, width);
    this.layoutAll();
    if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    return this.contentHeight;
  }

  update(snapshot: UiSnapshot): number {
    if (this.destroyed) return this.contentHeight;
    this.lastSnapshot = snapshot;
    this.renderSnapshot(snapshot);
    return this.contentHeight;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.container.setVisible(visible);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy(true);
  }

  private layoutAll(): void {
    const innerW = this.width - PAD_X * 2;
    let y = 12;

    this.headerTitleText.setPosition(PAD_X, y);
    this.coresBadgeText.setPosition(PAD_X + innerW, y - 1);
    y += 22;

    const colGap = 8;
    const rowGap = 18;
    const cellW = Math.floor((innerW - colGap * 2) / 3);
    const cellH = 68;

    for (const node of this.nodes) {
      const nx = PAD_X + node.def.col * (cellW + colGap);
      const ny = y + node.def.row * (cellH + rowGap);
      node.x = nx;
      node.y = ny;
      node.w = cellW;
      node.h = cellH;
      node.zone.setPosition(nx, ny).setSize(cellW, cellH);
      node.titleText.setWordWrapWidth(cellW - 10);
      node.titleText.setPosition(nx + cellW / 2, ny + 8);
      node.costText.setPosition(nx + cellW / 2, ny + cellH - 8);
    }

    y += 3 * cellH + 2 * rowGap + 14;

    const inspectorH = 134;
    this.inspectorTitleText.setPosition(PAD_X + 12, y + 10);
    this.inspectorBranchText.setPosition(PAD_X + innerW - 12, y + 12);
    this.inspectorDescText.setWordWrapWidth(innerW - 24);
    this.inspectorDescText.setPosition(PAD_X + 12, y + 32);
    this.inspectorReqText.setPosition(PAD_X + 12, y + 76);
    placeBtn(this.unlockBtn, PAD_X + 12, y + inspectorH - 36, innerW - 24, 28);

    this.contentHeight = y + inspectorH + 14;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - PAD_X * 2;
    setTextCached(this.headerTitleText, 'MATRIZ TECNOLÓGICA', PALETTE.textSecondary);
    setTextCached(this.coresBadgeText, `${formatInt(s.nucleos)} Núcleos`, PALETTE.stellarCore);

    const lg = this.linesGraphics;
    lg.clear();

    for (const node of this.nodes) {
      for (const reqKey of node.def.requisitos) {
        const parent = this.nodes.find((n) => n.def.key === reqKey);
        if (!parent) continue;
        const unlocked = s.tecnologia[reqKey];
        lg.lineStyle(
          2,
          unlocked ? hexToInt(PALETTE.stellarCore) : 0x1e2c48,
          unlocked ? 0.8 : 0.7
        );
        lg.beginPath();
        lg.moveTo(parent.x + parent.w / 2, parent.y + parent.h);
        lg.lineTo(node.x + node.w / 2, node.y);
        lg.strokePath();
      }
    }

    for (const node of this.nodes) {
      const unlocked = s.tecnologia[node.def.key];
      const reqsMet = node.def.requisitos.every((r) => s.tecnologia[r]);
      const canBuy = !unlocked && reqsMet && s.nucleos >= node.def.costeNucleos;
      const selected = this.selectedKey === node.def.key;

      const fill = unlocked
        ? 0x0a2620
        : canBuy
          ? 0x1d0c2d
          : reqsMet
            ? 0x080f1d
            : 0x05080f;
      const border = selected
        ? hexToInt(PALETTE.shipAndDrone)
        : unlocked
          ? hexToInt(PALETTE.positive)
          : canBuy
            ? hexToInt(PALETTE.stellarCore)
            : 0x1c2a45;

      const g = node.bg;
      g.clear();
      g.fillStyle(fill, 0.96);
      g.fillRoundedRect(node.x, node.y, node.w, node.h, 6);
      g.lineStyle(selected ? 2 : 1.3, border, node.hovered || selected ? 1 : 0.85);
      g.strokeRoundedRect(node.x, node.y, node.w, node.h, 6);

      setTextCached(
        node.titleText,
        node.def.nombre,
        unlocked || reqsMet ? PALETTE.textPrimary : PALETTE.textSecondary
      );
      setTextCached(
        node.costText,
        unlocked ? '✓ ACTIVA' : `${node.def.costeNucleos} Núc.`,
        unlocked ? PALETTE.positive : canBuy ? PALETTE.stellarCore : PALETTE.textSecondary
      );
    }

    const sel = TECH_TREE_NODES.find((n) => n.key === this.selectedKey) ?? TECH_TREE_NODES[0];
    const unlocked = s.tecnologia[sel.key];
    const reqsMet = sel.requisitos.every((r) => s.tecnologia[r]);
    const canBuy = !unlocked && reqsMet && s.nucleos >= sel.costeNucleos;

    const inspectorY = this.contentHeight - 148;
    const ig = this.inspectorBg;
    ig.clear();
    ig.fillStyle(0x060b16, 0.96);
    ig.fillRoundedRect(PAD_X, inspectorY, innerW, 134, 6);
    ig.lineStyle(
      1.2,
      unlocked
        ? hexToInt(PALETTE.positive)
        : canBuy
          ? hexToInt(PALETTE.stellarCore)
          : hexToInt(PALETTE.shipAndDrone),
      0.75
    );
    ig.strokeRoundedRect(PAD_X, inspectorY, innerW, 134, 6);

    setTextCached(this.inspectorTitleText, sel.nombre, PALETTE.textPrimary);
    setTextCached(this.inspectorBranchText, sel.rama.toUpperCase(), PALETTE.stellarCore);
    setTextCached(this.inspectorDescText, sel.descripcion, PALETTE.textSecondary);

    const reqNames = sel.requisitos.map((rk) => {
      const rn = TECH_TREE_NODES.find((n) => n.key === rk);
      return `${rn ? rn.nombre : rk} ${s.tecnologia[rk] ? '✓' : '✗'}`;
    });
    setTextCached(
      this.inspectorReqText,
      reqNames.length > 0 ? `Requisitos: ${reqNames.join(', ')}` : 'Requisitos: Nodo raíz',
      reqsMet ? PALETTE.positive : PALETTE.warning
    );

    if (unlocked) {
      drawBtn(
        this.unlockBtn,
        'Tecnología desbloqueada',
        0x06261a,
        hexToInt(PALETTE.positive),
        PALETTE.positive,
        false
      );
    } else if (!reqsMet) {
      drawBtn(
        this.unlockBtn,
        'Requiere tecnología previa',
        0x070b14,
        0x1a2742,
        PALETTE.textSecondary,
        false
      );
    } else {
      drawBtn(
        this.unlockBtn,
        `Desbloquear (${sel.costeNucleos} Núcleos)`,
        canBuy ? 0x1e0b30 : 0x070b14,
        canBuy ? hexToInt(PALETTE.stellarCore) : 0x1a2742,
        canBuy ? PALETTE.stellarCore : PALETTE.textSecondary,
        canBuy
      );
    }
  }
}
