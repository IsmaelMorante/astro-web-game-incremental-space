import Phaser from 'phaser';
import {
  canHyperspaceJump,
  formatCredits,
  formatInt,
  formatTimeMMSS,
  getPrestigeCoreReward,
  getPrestigeNodeCost,
  getSectorMasteryBonuses,
  getSingularityFragmentsEarned,
} from '../../game/formulas';
import {
  MINERALS,
  PALETTE,
  PLANETS,
  PLANET_LIST,
  PRESTIGE_NODE_LIST,
  SECTOR_MASTERY_THRESHOLDS,
  type PlanetId,
  type PrestigeNodeDefinition,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import { mineralTextureKey } from '../assetKeys';
import { MIN_TOUCH_TARGET_PX } from '../layout';
import { drawPixelBar, makePixelTextStyle } from '../pixelUi';
import { sceneBridge } from '../sceneBridge';
import {
  TAB_GAP,
  TAB_PAD_X,
  createCardButton,
  drawBtn,
  drawCardBox,
  placeBtn,
  setBtnVisible,
  type InteractiveCardBtn,
  type PanelTabView,
  type TabMountOptions,
  type UiSnapshot,
} from './tabPrimitives';

interface PrestigeNodeCardRefs {
  readonly def: PrestigeNodeDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly titleText: Phaser.GameObjects.Text;
  readonly levelText: Phaser.GameObjects.Text;
  readonly descText: Phaser.GameObjects.Text;
  readonly buyBtn: InteractiveCardBtn;
  y: number;
  h: number;
}

export class SectorsTab implements PanelTabView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly contractBg: Phaser.GameObjects.Graphics;
  private readonly contractHeaderText: Phaser.GameObjects.Text;
  private readonly contractRewardText: Phaser.GameObjects.Text;
  private readonly contractTitleText: Phaser.GameObjects.Text;
  private readonly contractProgressText: Phaser.GameObjects.Text;
  private readonly contractMineralIcon: Phaser.GameObjects.Image;
  private readonly contractMineralText: Phaser.GameObjects.Text;

  private readonly fiebreBg: Phaser.GameObjects.Graphics;
  private readonly fiebreTitleText: Phaser.GameObjects.Text;
  private readonly fiebreSubText: Phaser.GameObjects.Text;
  private readonly fiebreJumpBtn: InteractiveCardBtn;

  private readonly sectorHeaderText: Phaser.GameObjects.Text;
  private readonly sectorBtns: InteractiveCardBtn[] = [];

  private readonly detailBg: Phaser.GameObjects.Graphics;
  private readonly detailTitleText: Phaser.GameObjects.Text;
  private readonly detailModText: Phaser.GameObjects.Text;
  private readonly rareIcon: Phaser.GameObjects.Image;
  private readonly rareText: Phaser.GameObjects.Text;
  private readonly epicIcon: Phaser.GameObjects.Image;
  private readonly epicText: Phaser.GameObjects.Text;
  private readonly masteryTitleText: Phaser.GameObjects.Text;
  private readonly masteryBonusText: Phaser.GameObjects.Text;
  private readonly masteryAllText: Phaser.GameObjects.Text;
  private readonly bossStatusText: Phaser.GameObjects.Text;
  private readonly bossBtn: InteractiveCardBtn;

  private readonly prestigeSectionText: Phaser.GameObjects.Text;
  private readonly fsBadgeText: Phaser.GameObjects.Text;
  private readonly anomalyBtn: InteractiveCardBtn;
  private readonly jumpBtn: InteractiveCardBtn;
  private readonly prestigeCards: PrestigeNodeCardRefs[] = [];

  private width = 340;
  private contentHeight = 960;
  private visible = false;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    options: TabMountOptions
  ) {
    this.scene = scene;
    this.options = options;
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    const mono = (size: number, color: string = PALETTE.textSecondary, bold = false) =>
      scene.add.text(0, 0, '', makePixelTextStyle(size, color, { bold }));
    const titlePx = (size: number, color: string = PALETTE.textPrimary) =>
      scene.add.text(0, 0, '', makePixelTextStyle(size, color));

    this.contractBg = scene.add.graphics();
    this.contractHeaderText = mono(10, PALETTE.shipAndDrone, true);
    this.contractRewardText = mono(10, PALETTE.positive, true).setOrigin(1, 0);
    this.contractTitleText = titlePx(12, PALETTE.textPrimary);
    this.contractProgressText = mono(10, PALETTE.textSecondary, true).setOrigin(1, 0);
    this.contractMineralIcon = scene.add
      .image(0, 0, mineralTextureKey('hierro'))
      .setDisplaySize(16, 16)
      .setVisible(false);
    this.contractMineralText = mono(10, PALETTE.positive, true).setOrigin(0, 0.5).setVisible(false);
    this.container.add([
      this.contractBg,
      this.contractHeaderText,
      this.contractRewardText,
      this.contractTitleText,
      this.contractProgressText,
      this.contractMineralIcon,
      this.contractMineralText,
    ]);

    this.fiebreBg = scene.add.graphics();
    this.fiebreTitleText = mono(11, PALETTE.mineralGold, true);
    this.fiebreSubText = mono(10, PALETTE.textSecondary);
    this.container.add([this.fiebreBg, this.fiebreTitleText, this.fiebreSubText]);
    this.fiebreJumpBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine || !this.lastSnapshot) return;
        engine.selectPlanet(this.lastSnapshot.fiebreMineral.sectorId);
        this.options.onEngineMutated?.();
      },
      '10px'
    );

    this.sectorHeaderText = mono(10, PALETTE.textSecondary, true);
    this.container.add(this.sectorHeaderText);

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
          '11px'
        )
      );
    }

    this.detailBg = scene.add.graphics();
    this.detailTitleText = titlePx(13, PALETTE.textPrimary);
    this.detailModText = scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(11, PALETTE.textSecondary, { bold: false })
    );
    this.rareIcon = scene.add
      .image(0, 0, mineralTextureKey('ferroNucleo'))
      .setDisplaySize(16, 16)
      .setVisible(false);
    this.rareText = mono(10, PALETTE.textPrimary);
    this.epicIcon = scene.add
      .image(0, 0, mineralTextureKey('corazonTitan'))
      .setDisplaySize(16, 16)
      .setVisible(false);
    this.epicText = mono(10, PALETTE.textPrimary);
    this.masteryTitleText = mono(10, PALETTE.shipAndDrone, true);
    this.masteryBonusText = mono(10, PALETTE.positive);
    this.masteryAllText = mono(10, PALETTE.textSecondary);
    this.bossStatusText = mono(10, PALETTE.textPrimary, true);
    this.container.add([
      this.detailBg,
      this.detailTitleText,
      this.detailModText,
      this.rareIcon,
      this.rareText,
      this.epicIcon,
      this.epicText,
      this.masteryTitleText,
      this.masteryBonusText,
      this.masteryAllText,
      this.bossStatusText,
    ]);

    this.bossBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.invocarJefe();
        this.options.onEngineMutated?.();
      },
      '11px'
    );

    this.prestigeSectionText = mono(10, PALETTE.stellarCore, true);
    this.fsBadgeText = mono(11, PALETTE.stellarCore, true).setOrigin(1, 0);
    this.container.add([this.prestigeSectionText, this.fsBadgeText]);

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
      '10px'
    );

    this.jumpBtn = createCardButton(
      scene,
      this.container,
      options.canAcceptClick,
      isVis,
      refresh,
      () => {
        sceneBridge.setActiveModal('PRESTIGE_CONFIRM');
      },
      '10px'
    );

    for (const def of PRESTIGE_NODE_LIST) {
      const bg = scene.add.graphics();
      const titleText = titlePx(12, PALETTE.textPrimary);
      const levelText = mono(10, def.color, true).setOrigin(1, 0);
      const descText = scene.add.text(
        0,
        0,
        def.descripcion,
        makePixelTextStyle(11, PALETTE.textSecondary, { bold: false })
      );
      this.container.add([bg, titleText, levelText, descText]);

      const buyBtn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          engine.comprarNodoPrestigio(def.id);
          this.options.onEngineMutated?.();
        },
        '10px'
      );

      this.prestigeCards.push({
        def,
        bg,
        titleText,
        levelText,
        descText,
        buyBtn,
        y: 0,
        h: 96,
      });
    }
  }

  setWidth(width: number): number {
    this.width = Math.max(260, width);
    if (this.lastSnapshot) {
      this.renderSnapshot(this.lastSnapshot);
    }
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

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - TAB_PAD_X * 2;
    let y = 10;

    y = this.renderContractSection(s, innerW, y);
    y = this.renderFiebreSection(s, innerW, y);
    y = this.renderSectorGridSection(s, innerW, y);
    y = this.renderActiveSectorDetail(s, innerW, y);
    y = this.renderEndgameAndPrestige(s, innerW, y);

    this.contentHeight = y + 8;
  }

  private renderContractSection(s: UiSnapshot, innerW: number, y: number): number {
    this.contractBg.clear();
    const contract = s.contratoActivo;
    if (!contract) {
      this.contractHeaderText.setVisible(false);
      this.contractRewardText.setVisible(false);
      this.contractTitleText.setVisible(false);
      this.contractProgressText.setVisible(false);
      this.contractMineralIcon.setVisible(false);
      this.contractMineralText.setVisible(false);
      return y;
    }

    const boxH = 74;
    drawCardBox(this.contractBg, TAB_PAD_X, y, innerW, boxH, hexToInt(PALETTE.shipAndDrone), 0x060b16, 0.96, 0.65);

    const timerSuffix =
      contract.remainingSec !== undefined ? ` · ${Math.max(0, Math.ceil(contract.remainingSec))}s` : '';
    setTextCached(
      this.contractHeaderText,
      `CONTRATO DE CUADRANTE${timerSuffix}`,
      PALETTE.shipAndDrone
    );
    this.contractHeaderText.setPosition(TAB_PAD_X + 10, y + 7);

    const rewardParts = [`+${formatCredits(contract.recompensaCreditos)}`];
    if (contract.recompensaNucleos > 0) rewardParts.push(`+${contract.recompensaNucleos} Núc.`);
    setTextCached(this.contractRewardText, rewardParts.join(' '), PALETTE.positive);
    this.contractRewardText.setPosition(TAB_PAD_X + innerW - 10, y + 7);

    setTextCached(this.contractTitleText, contract.titulo, PALETTE.textPrimary);
    this.contractTitleText.setPosition(TAB_PAD_X + 10, y + 23);

    setTextCached(
      this.contractProgressText,
      `${formatInt(contract.progreso)} / ${formatInt(contract.meta)}`,
      PALETTE.textSecondary
    );
    this.contractProgressText.setPosition(TAB_PAD_X + innerW - 10, y + 25);

    const pct = Math.max(0, Math.min(1, contract.progreso / Math.max(1, contract.meta)));
    drawPixelBar(this.contractBg, TAB_PAD_X + 10, y + 44, innerW - 20, 6, pct, hexToInt(PALETTE.positive), {
      frameWidth: 1,
    });

    if (contract.recompensaMineralId) {
      const mDef = MINERALS[contract.recompensaMineralId];
      const mKey = mineralTextureKey(contract.recompensaMineralId);
      const qty = contract.recompensaMineralCantidad ?? 1;
      let textX = TAB_PAD_X + 10;
      if (this.scene.textures.exists(mKey)) {
        this.contractMineralIcon
          .setTexture(mKey)
          .setPosition(TAB_PAD_X + 18, y + 60)
          .setVisible(true);
        textX = TAB_PAD_X + 30;
      } else {
        this.contractMineralIcon.setVisible(false);
      }
      setTextCached(this.contractMineralText, `Bono contrato: +${qty} ${mDef.nombre}`, mDef.color);
      this.contractMineralText.setPosition(textX, y + 60);
    } else {
      this.contractMineralIcon.setVisible(false);
      this.contractMineralText.setVisible(false);
    }

    return y + boxH + TAB_GAP;
  }

  private renderFiebreSection(s: UiSnapshot, innerW: number, y: number): number {
    const fiebreSector = s.fiebreMineral.sectorId;
    const fiebrePlanet = PLANETS[fiebreSector];
    const remSec = Math.max(
      0,
      Math.ceil((s.fiebreMineral.endsAt - s.tiempoJugadoSegundos * 1000) / 1000)
    );
    const unlocked = fiebreSector <= s.planetasDesbloqueados;
    const alreadyHere = !s.anomaliaActiva && s.planetaActual === fiebreSector;
    const showJump = unlocked && !alreadyHere;

    const boxH = 60;
    drawCardBox(this.fiebreBg, TAB_PAD_X, y, innerW, boxH, hexToInt(PALETTE.mineralGold), 0x100d05, 0.92, 0.72);

    setTextCached(
      this.fiebreTitleText,
      `🔥 FIEBRE MINERAL (×2): S${fiebreSector} · ${fiebrePlanet.nombre}`,
      PALETTE.mineralGold
    );
    this.fiebreTitleText.setPosition(TAB_PAD_X + 10, y + 10);

    setTextCached(
      this.fiebreSubText,
      `Rotación en ${formatTimeMMSS(remSec)}${unlocked ? '' : ' · Sector bloqueado'}`,
      PALETTE.textSecondary
    );
    this.fiebreSubText.setPosition(TAB_PAD_X + 10, y + 29);

    if (showJump) {
      const btnW = 74;
      setBtnVisible(this.fiebreJumpBtn, true);
      placeBtn(
        this.fiebreJumpBtn,
        TAB_PAD_X + innerW - btnW - 8,
        y + Math.floor((boxH - MIN_TOUCH_TARGET_PX) / 2),
        btnW,
        MIN_TOUCH_TARGET_PX
      );
      drawBtn(
        this.fiebreJumpBtn,
        `Ir a S${fiebreSector}`,
        0x1d1606,
        hexToInt(PALETTE.mineralGold),
        PALETTE.mineralGold,
        true
      );
    } else {
      setBtnVisible(this.fiebreJumpBtn, false);
    }

    return y + boxH + TAB_GAP;
  }

  private renderSectorGridSection(s: UiSnapshot, innerW: number, y: number): number {
    setTextCached(this.sectorHeaderText, 'SECTORES PLANETARIOS (S1–S6)', PALETTE.textSecondary);
    this.sectorHeaderText.setPosition(TAB_PAD_X, y);
    y += 17;

    const cols = 3;
    const gap = 6;
    const btnW = Math.floor((innerW - gap * (cols - 1)) / cols);
    PLANET_LIST.forEach((planet, idx) => {
      const btn = this.sectorBtns[idx];
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const bx = TAB_PAD_X + col * (btnW + gap);
      const by = y + row * (MIN_TOUCH_TARGET_PX + gap);
      const w = col === cols - 1 ? TAB_PAD_X + innerW - bx : btnW;
      placeBtn(btn, bx, by, w, MIN_TOUCH_TARGET_PX);

      const unlocked = planet.id <= s.planetasDesbloqueados;
      const active = !s.anomaliaActiva && s.planetaActual === planet.id;
      const hasFiebre = s.fiebreMineral.sectorId === planet.id;
      const label = unlocked ? `S${planet.id}${hasFiebre ? ' 🔥' : ''}` : `🔒 S${planet.id}`;

      drawBtn(
        btn,
        label,
        active ? 0x092433 : unlocked ? 0x09101d : 0x05080f,
        active
          ? hexToInt(PALETTE.shipAndDrone)
          : hasFiebre && unlocked
            ? hexToInt(PALETTE.mineralGold)
            : unlocked
              ? 0x223456
              : 0x131c30,
        active ? PALETTE.shipAndDrone : unlocked ? PALETTE.textPrimary : PALETTE.textSecondary,
        unlocked
      );
    });

    return y + 2 * MIN_TOUCH_TARGET_PX + gap + TAB_GAP;
  }

  private renderActiveSectorDetail(s: UiSnapshot, innerW: number, y: number): number {
    const sectorId = s.planetaActual;
    const planet = PLANETS[sectorId];
    const progress = s.objetivosPorPlaneta[sectorId];
    const masteryEntry = s.sectorMastery[sectorId];
    const masteryBonuses = getSectorMasteryBonuses(s.sectorMastery, sectorId);

    const pad = 10;
    const contentW = innerW - pad * 2;
    let cy = y + 10;

    setTextCached(
      this.detailTitleText,
      `S${sectorId}. ${planet.nombre}`,
      PALETTE.textPrimary
    );
    this.detailTitleText.setPosition(TAB_PAD_X + pad, cy);
    cy += 20;

    this.detailModText.setWordWrapWidth(contentW);
    setTextCached(
      this.detailModText,
      `${planet.modificadorNombre}: ${planet.modificadorDescripcion}`,
      PALETTE.textSecondary
    );
    this.detailModText.setPosition(TAB_PAD_X + pad, cy);
    cy += Math.max(16, this.detailModText.height) + 6;

    const rareDef = MINERALS[planet.rareMineral];
    const epicDef = MINERALS[planet.epicMineral];
    const rareKey = mineralTextureKey(planet.rareMineral);
    const epicKey = mineralTextureKey(planet.epicMineral);

    if (this.scene.textures.exists(rareKey)) {
      this.rareIcon.setTexture(rareKey).setPosition(TAB_PAD_X + pad + 8, cy + 8).setVisible(true);
    } else {
      this.rareIcon.setVisible(false);
    }
    setTextCached(
      this.rareText,
      `${rareDef.nombre} (×${formatInt(s.minerales[rareDef.id] || 0)})`,
      rareDef.color
    );
    this.rareText.setPosition(TAB_PAD_X + pad + 20, cy + 1);
    cy += 18;

    if (this.scene.textures.exists(epicKey)) {
      this.epicIcon.setTexture(epicKey).setPosition(TAB_PAD_X + pad + 8, cy + 8).setVisible(true);
    } else {
      this.epicIcon.setVisible(false);
    }
    setTextCached(
      this.epicText,
      `${epicDef.nombre} (×${formatInt(s.minerales[epicDef.id] || 0)})`,
      epicDef.color
    );
    this.epicText.setPosition(TAB_PAD_X + pad + 20, cy + 1);
    cy += 22;

    const nextThreshold =
      masteryEntry.rank < 5 ? SECTOR_MASTERY_THRESHOLDS[masteryEntry.rank] : SECTOR_MASTERY_THRESHOLDS[4];
    setTextCached(
      this.masteryTitleText,
      `Maestría S${sectorId}: Rango ${masteryEntry.rank}/5 (${formatInt(masteryEntry.kills)}/${formatInt(nextThreshold)} bajas)`,
      PALETTE.shipAndDrone
    );
    this.masteryTitleText.setPosition(TAB_PAD_X + pad, cy);
    cy += 16;

    const dmgPct = Math.round((masteryBonuses.damageMult - 1) * 100);
    const dropPct = Math.round((masteryBonuses.rareEpicDropMult - 1) * 100);
    setTextCached(
      this.masteryBonusText,
      `Bonos: +${dmgPct} % daño y botín · +${dropPct} % drop raro/épico`,
      PALETTE.positive
    );
    this.masteryBonusText.setPosition(TAB_PAD_X + pad, cy);
    cy += 15;

    const rankStrip = PLANET_LIST.map((p) => `S${p.id}:R${s.sectorMastery[p.id].rank}`).join(' · ');
    this.masteryAllText.setWordWrapWidth(contentW);
    setTextCached(this.masteryAllText, rankStrip, PALETTE.textSecondary);
    this.masteryAllText.setPosition(TAB_PAD_X + pad, cy);
    cy += Math.max(14, this.masteryAllText.height) + 8;

    const readyBoss = !s.anomaliaActiva && s.jefeActivo === null && progress >= planet.umbralJefe;
    const bossStatus = s.jefeActivo
      ? `Jefe activo: ${s.jefeActivo.nombre}`
      : s.anomaliaActiva
        ? `Anomalía Infinita · Oleada ${s.oleadaAnomalia}`
        : `Jefe ${planet.jefeNombre}: ${formatInt(progress)}/${formatInt(planet.umbralJefe)} bajas`;
    setTextCached(
      this.bossStatusText,
      bossStatus,
      readyBoss ? PALETTE.positive : s.jefeActivo ? PALETTE.boss : PALETTE.textPrimary
    );
    this.bossStatusText.setPosition(TAB_PAD_X + pad, cy);
    cy += 18;

    placeBtn(this.bossBtn, TAB_PAD_X + pad, cy, contentW, MIN_TOUCH_TARGET_PX);
    drawBtn(
      this.bossBtn,
      readyBoss
        ? `⚔ Invocar Jefe: ${planet.jefeNombre}`
        : s.jefeActivo
          ? 'Jefe en combate'
          : `Invocar Jefe (${formatInt(progress)}/${formatInt(planet.umbralJefe)})`,
      readyBoss ? 0x2b0a18 : 0x070b14,
      readyBoss ? hexToInt(PALETTE.boss) : 0x1a2742,
      readyBoss ? '#FFE4E6' : PALETTE.textSecondary,
      readyBoss
    );
    cy += MIN_TOUCH_TARGET_PX + 10;

    const boxH = cy - y;
    drawCardBox(
      this.detailBg,
      TAB_PAD_X,
      y,
      innerW,
      boxH,
      readyBoss ? hexToInt(PALETTE.boss) : hexToInt(planet.theme.particleColor),
      0x060b16,
      0.96,
      0.75
    );

    const masteryBarY = this.masteryTitleText.y + 13;
    const prevThresh = SECTOR_MASTERY_THRESHOLDS[Math.max(0, masteryEntry.rank - 1)];
    const mPct =
      masteryEntry.rank >= 5
        ? 1
        : Math.max(0, Math.min(1, (masteryEntry.kills - prevThresh) / Math.max(1, nextThreshold - prevThresh)));
    drawPixelBar(this.detailBg, TAB_PAD_X + pad, masteryBarY, contentW, 4, mPct, hexToInt(PALETTE.shipAndDrone), {
      frameWidth: 1,
    });

    return y + boxH + TAB_GAP + 4;
  }

  private renderEndgameAndPrestige(s: UiSnapshot, innerW: number, y: number): number {
    setTextCached(
      this.prestigeSectionText,
      `ENDGAME Y PRESTIGIO (NV. ${s.prestigioNivel})`,
      PALETTE.stellarCore
    );
    this.prestigeSectionText.setPosition(TAB_PAD_X, y);

    setTextCached(
      this.fsBadgeText,
      `${formatInt(s.fragmentosSingularidad)} Frag. Sing.`,
      PALETTE.stellarCore
    );
    this.fsBadgeText.setPosition(TAB_PAD_X + innerW, y);
    y += 18;

    const showAnomaly = s.anomaliaDesbloqueada;
    const canJump = canHyperspaceJump(s.planetasDesbloqueados);

    if (showAnomaly || canJump) {
      const gap = 6;
      if (showAnomaly && canJump) {
        const halfW = Math.floor((innerW - gap) / 2);
        setBtnVisible(this.anomalyBtn, true);
        setBtnVisible(this.jumpBtn, true);
        placeBtn(this.anomalyBtn, TAB_PAD_X, y, halfW, MIN_TOUCH_TARGET_PX);
        placeBtn(this.jumpBtn, TAB_PAD_X + halfW + gap, y, innerW - halfW - gap, MIN_TOUCH_TARGET_PX);
      } else if (showAnomaly) {
        setBtnVisible(this.anomalyBtn, true);
        setBtnVisible(this.jumpBtn, false);
        placeBtn(this.anomalyBtn, TAB_PAD_X, y, innerW, MIN_TOUCH_TARGET_PX);
      } else {
        setBtnVisible(this.anomalyBtn, false);
        setBtnVisible(this.jumpBtn, true);
        placeBtn(this.jumpBtn, TAB_PAD_X, y, innerW, MIN_TOUCH_TARGET_PX);
      }

      if (showAnomaly) {
        drawBtn(
          this.anomalyBtn,
          s.anomaliaActiva ? 'Salir Anomalía' : 'Anomalía Infinita',
          s.anomaliaActiva ? 0x230a38 : 0x0e0920,
          hexToInt(PALETTE.stellarCore),
          PALETTE.stellarCore,
          true
        );
      }
      if (canJump) {
        const fs = getSingularityFragmentsEarned(
          s.planetasDesbloqueados,
          s.objetivosPorPlaneta,
          s.estadisticas.creditosTotalesGanados
        );
        const cores = getPrestigeCoreReward(s.prestigioNivel, s.maxOleadaAnomalia);
        drawBtn(
          this.jumpBtn,
          `Salto (+${fs} FS · +${cores} Núc.)`,
          0x1d0b2b,
          hexToInt(PALETTE.warning),
          PALETTE.warning,
          true
        );
      }
      y += MIN_TOUCH_TARGET_PX + TAB_GAP;
    } else {
      setBtnVisible(this.anomalyBtn, false);
      setBtnVisible(this.jumpBtn, false);
    }

    for (const card of this.prestigeCards) {
      const lv = s.prestigeNodes[card.def.id] || 0;
      const cost = getPrestigeNodeCost(card.def.id, lv);
      const isMax = cost === null;
      const canBuy = !isMax && s.fragmentosSingularidad >= cost;

      const pad = 10;
      const contentW = innerW - pad * 2;
      let cy = y + 8;

      setTextCached(card.titleText, card.def.nombre, PALETTE.textPrimary);
      card.titleText.setPosition(TAB_PAD_X + pad, cy);
      setTextCached(
        card.levelText,
        `Nv.${lv}/${card.def.maxLevel}`,
        lv > 0 ? card.def.color : PALETTE.textSecondary
      );
      card.levelText.setPosition(TAB_PAD_X + innerW - pad, cy + 1);
      cy += 18;

      card.descText.setWordWrapWidth(contentW);
      setTextCached(card.descText, card.def.descripcion, PALETTE.textSecondary);
      card.descText.setPosition(TAB_PAD_X + pad, cy);
      cy += Math.max(15, card.descText.height) + 8;

      placeBtn(card.buyBtn, TAB_PAD_X + pad, cy, contentW, MIN_TOUCH_TARGET_PX);
      drawBtn(
        card.buyBtn,
        isMax ? 'Nivel máximo ✓' : `Mejorar (${cost} Frag. Sing.)`,
        canBuy ? 0x1e0b30 : 0x070b14,
        canBuy ? hexToInt(card.def.color) : 0x1a2742,
        canBuy ? card.def.color : PALETTE.textSecondary,
        canBuy
      );
      cy += MIN_TOUCH_TARGET_PX + 8;

      card.y = y;
      card.h = cy - y;
      drawCardBox(
        card.bg,
        TAB_PAD_X,
        card.y,
        innerW,
        card.h,
        canBuy ? hexToInt(card.def.color) : 0x162238
      );
      y += card.h + TAB_GAP;
    }

    return y;
  }
}
