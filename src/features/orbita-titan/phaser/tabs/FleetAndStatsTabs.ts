import Phaser from 'phaser';
import {
  formatCredits,
  formatDecimal,
  formatInt,
  getBulkFleetPreview,
  getFleetDamageMultiplier,
} from '../../game/formulas';
import {
  FLEET_DEFINITIONS,
  PALETTE,
  TALENT_DEFINITIONS,
  UPGRADE_DEFINITIONS,
  type FleetShipDefinition,
  type UpgradeBuyAmount,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import type { UiSnapshot } from '../PanelHeader';
import { sceneBridge } from '../sceneBridge';
import type { TabMountOptions } from './UpgradesAndTechTabs';

interface FleetCardRefs {
  readonly def: FleetShipDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly titleText: Phaser.GameObjects.Text;
  readonly roleText: Phaser.GameObjects.Text;
  readonly ownedText: Phaser.GameObjects.Text;
  readonly descText: Phaser.GameObjects.Text;
  readonly statsText: Phaser.GameObjects.Text;
  readonly buyBtnBg: Phaser.GameObjects.Graphics;
  readonly buyBtnZone: Phaser.GameObjects.Zone;
  readonly buyBtnLabel: Phaser.GameObjects.Text;
  btnX: number;
  btnY: number;
  btnW: number;
  btnH: number;
  btnHovered: boolean;
  btnEnabled: boolean;
  y: number;
  h: number;
}

interface AmountBtnRefs {
  readonly amount: UpgradeBuyAmount;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly zone: Phaser.GameObjects.Zone;
  readonly label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
}

interface StatRowRefs {
  readonly labelText: Phaser.GameObjects.Text;
  readonly valueText: Phaser.GameObjects.Text;
}

interface StatSectionCard {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly titleText: Phaser.GameObjects.Text;
  readonly rows: StatRowRefs[];
  y: number;
  h: number;
}

const PAD_X = 12;
const GAP = 8;

export class FleetTab {
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly headerTitleText: Phaser.GameObjects.Text;
  private readonly fleetDpsText: Phaser.GameObjects.Text;
  private readonly multInfoText: Phaser.GameObjects.Text;
  private readonly amountBtns: AmountBtnRefs[] = [];
  private readonly cards: FleetCardRefs[] = [];

  private width = 340;
  private contentHeight = 420;
  private visible = true;
  private buyAmount: UpgradeBuyAmount = 1;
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

    const mono = (size: string, color: string = PALETTE.textSecondary, bold = false) =>
      scene.add.text(0, 0, '', {
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: size,
        fontStyle: bold ? 'bold' : 'normal',
        color,
      });

    this.headerTitleText = mono('10px', PALETTE.textSecondary, true);
    this.fleetDpsText = mono('11px', PALETTE.shipAndDrone, true).setOrigin(1, 0);
    this.multInfoText = mono('10px', PALETTE.textSecondary);
    this.container.add([this.headerTitleText, this.fleetDpsText, this.multInfoText]);

    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };

    for (const amount of [1, 5, 'max'] as UpgradeBuyAmount[]) {
      const bg = scene.add.graphics();
      const label = mono('10px', PALETTE.textPrimary, true).setOrigin(0.5);
      const zone = scene.add.zone(0, 0, 36, 22).setOrigin(0).setInteractive({
        useHandCursor: true,
      });
      this.container.add([bg, zone, label]);
      const entry: AmountBtnRefs = {
        amount,
        bg,
        zone,
        label,
        x: 0,
        y: 0,
        w: 36,
        h: 22,
        hovered: false,
      };
      zone.on('pointerover', () => {
        if (!this.visible || this.destroyed) return;
        entry.hovered = true;
        refresh();
      });
      zone.on('pointerout', () => {
        entry.hovered = false;
        refresh();
      });
      zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (!this.visible || this.destroyed || !options.canAcceptClick(pointer.x, pointer.y)) return;
        this.buyAmount = amount;
        refresh();
      });
      this.amountBtns.push(entry);
    }

    for (const def of FLEET_DEFINITIONS) {
      const bg = scene.add.graphics();
      const titleText = scene.add.text(0, 0, def.nombre, {
        fontFamily: '"Oxanium", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.textPrimary,
      });
      const roleText = mono('9.5px', def.color, true);
      const ownedText = mono('11px', def.color, true).setOrigin(1, 0);
      const descText = scene.add.text(0, 0, def.descripcion, {
        fontFamily: '"DM Sans", sans-serif',
        fontSize: '11px',
        color: PALETTE.textSecondary,
      });
      const statsText = mono('10px', PALETTE.textPrimary);

      const buyBtnBg = scene.add.graphics();
      const buyBtnLabel = mono('10.5px', PALETTE.textPrimary, true).setOrigin(0.5);
      const buyBtnZone = scene.add.zone(0, 0, 120, 26).setOrigin(0).setInteractive({
        useHandCursor: true,
      });

      this.container.add([
        bg,
        titleText,
        roleText,
        ownedText,
        descText,
        statsText,
        buyBtnBg,
        buyBtnZone,
        buyBtnLabel,
      ]);

      const card: FleetCardRefs = {
        def,
        bg,
        titleText,
        roleText,
        ownedText,
        descText,
        statsText,
        buyBtnBg,
        buyBtnZone,
        buyBtnLabel,
        btnX: 0,
        btnY: 0,
        btnW: 120,
        btnH: 26,
        btnHovered: false,
        btnEnabled: false,
        y: 0,
        h: 108,
      };

      buyBtnZone.on('pointerover', () => {
        if (!this.visible || this.destroyed) return;
        card.btnHovered = true;
        refresh();
      });
      buyBtnZone.on('pointerout', () => {
        card.btnHovered = false;
        refresh();
      });
      buyBtnZone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
        if (
          !this.visible ||
          this.destroyed ||
          !card.btnEnabled ||
          !options.canAcceptClick(pointer.x, pointer.y)
        ) {
          return;
        }
        const engine = sceneBridge.getEngine();
        if (!engine) return;
        engine.buyFleetShip(def.key, this.buyAmount);
        this.options.onEngineMutated?.();
      });

      this.cards.push(card);
    }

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
    this.fleetDpsText.setPosition(PAD_X + innerW, y - 1);
    y += 18;

    this.multInfoText.setPosition(PAD_X, y + 3);
    const amtW = 36;
    const amtGap = 4;
    this.amountBtns.forEach((entry, idx) => {
      const bx = PAD_X + innerW - (3 - idx) * amtW - (2 - idx) * amtGap;
      entry.x = bx;
      entry.y = y;
      entry.zone.setPosition(bx, y).setSize(amtW, 22);
      entry.label.setPosition(bx + amtW / 2, y + 11);
    });
    y += 30;

    for (const card of this.cards) {
      const cardH = 124;
      card.y = y;
      card.h = cardH;
      card.titleText.setPosition(PAD_X + 10, y + 8);
      card.roleText.setPosition(PAD_X + 10, y + 25);
      card.ownedText.setPosition(PAD_X + innerW - 10, y + 9);
      card.descText.setWordWrapWidth(innerW - 20);
      card.descText.setPosition(PAD_X + 10, y + 40);
      card.statsText.setPosition(PAD_X + 10, y + 73);

      const btnW = Math.min(156, Math.floor(innerW * 0.52));
      const bx = PAD_X + innerW - btnW - 10;
      const by = y + cardH - 32;
      card.btnX = bx;
      card.btnY = by;
      card.btnW = btnW;
      card.btnH = 24;
      card.buyBtnZone.setPosition(bx, by).setSize(btnW, 24);
      card.buyBtnLabel.setPosition(bx + btnW / 2, by + 12);

      y += cardH + GAP;
    }

    this.contentHeight = y + 8;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - PAD_X * 2;
    const fleetMult = getFleetDamageMultiplier(
      s.tecnologia,
      s.talentos,
      s.prestigioNivel,
      s.sobrecargaRestanteSeg > 0,
      s.postura
    );

    setTextCached(this.headerTitleText, 'FLOTA DE ESCOLTA', PALETTE.textSecondary);
    setTextCached(this.fleetDpsText, `DPS Flota: ${formatInt(s.stats.dpsFlota)}/s`, PALETTE.shipAndDrone);
    setTextCached(
      this.multInfoText,
      `Bonif. flota: ×${formatDecimal(fleetMult, 2)}`,
      fleetMult > 1 ? PALETTE.positive : PALETTE.textSecondary
    );

    for (const entry of this.amountBtns) {
      const selected = this.buyAmount === entry.amount;
      entry.bg.clear();
      entry.bg.fillStyle(selected ? 0x0b2533 : 0x070c16, 0.96);
      entry.bg.fillRoundedRect(entry.x, entry.y, entry.w, entry.h, 4);
      entry.bg.lineStyle(
        1.2,
        selected ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
        selected || entry.hovered ? 1 : 0.8
      );
      entry.bg.strokeRoundedRect(entry.x, entry.y, entry.w, entry.h, 4);
      setTextCached(
        entry.label,
        entry.amount === 'max' ? 'MÁX' : `×${entry.amount}`,
        selected ? PALETTE.shipAndDrone : PALETTE.textSecondary
      );
    }

    for (const card of this.cards) {
      const def = card.def;
      const owned = s.flota[def.key] || 0;
      const preview = getBulkFleetPreview(def.key, owned, this.buyAmount, s.creditos);
      const affordable = s.creditos >= preview.totalCost;
      const dmgEach = Math.round(def.danoBase * fleetMult);
      const unitDps = dmgEach * def.cadencia;

      const g = card.bg;
      g.clear();
      g.fillStyle(0x060b16, 0.96);
      g.fillRoundedRect(PAD_X, card.y, innerW, card.h, 6);
      g.lineStyle(1.1, affordable ? hexToInt(def.color) : 0x162238, affordable ? 0.75 : 0.9);
      g.strokeRoundedRect(PAD_X, card.y, innerW, card.h, 6);

      setTextCached(card.titleText, def.nombre, PALETTE.textPrimary);
      setTextCached(card.roleText, def.rol.toUpperCase(), def.color);
      setTextCached(card.ownedText, `×${owned}`, owned > 0 ? def.color : PALETTE.textSecondary);
      setTextCached(
        card.statsText,
        `${formatInt(dmgEach)} daño · ${formatDecimal(def.cadencia, 1)}/s (${formatInt(unitDps * Math.max(1, owned))}/s)`
      );

      card.btnEnabled = affordable;
      if (card.buyBtnZone.input) {
        card.buyBtnZone.input.cursor = affordable ? 'pointer' : 'not-allowed';
      }

      const bg = card.buyBtnBg;
      bg.clear();
      bg.fillStyle(affordable ? 0x092234 : 0x070b14, affordable ? 0.96 : 0.65);
      bg.fillRoundedRect(card.btnX, card.btnY, card.btnW, card.btnH, 4);
      bg.lineStyle(
        1.2,
        affordable ? hexToInt(def.color) : 0x1a2742,
        affordable && card.btnHovered ? 1 : 0.85
      );
      bg.strokeRoundedRect(card.btnX, card.btnY, card.btnW, card.btnH, 4);

      const prefix = preview.count > 1 ? `+${preview.count} · ` : '';
      setTextCached(
        card.buyBtnLabel,
        `${prefix}${formatCredits(preview.totalCost)}`,
        affordable ? def.color : PALETTE.textSecondary
      );
    }
  }
}

export class StatsTab {
  private readonly container: Phaser.GameObjects.Container;
  private readonly sections: StatSectionCard[] = [];

  private width = 340;
  private contentHeight = 600;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    parentContainer: Phaser.GameObjects.Container,
    _options?: TabMountOptions
  ) {
    this.container = scene.add.container(0, 0);
    parentContainer.add(this.container);

    const milestoneDefs = UPGRADE_DEFINITIONS.filter((u) => u.hitos.length > 0);
    this.sections.push(this.createSection(scene, 'POTENCIA DE FUEGO', 5));
    this.sections.push(this.createSection(scene, 'TALENTOS ELEGIDOS', TALENT_DEFINITIONS.length));
    this.sections.push(this.createSection(scene, 'DEFENSA Y CARGA', 6));
    this.sections.push(this.createSection(scene, 'RESUMEN DE HITOS', milestoneDefs.length));
    this.sections.push(this.createSection(scene, 'CONTADORES DE MISIÓN', 12));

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
    this.container.setVisible(visible);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy(true);
  }

  private createSection(scene: Phaser.Scene, title: string, rowCount: number): StatSectionCard {
    const bg = scene.add.graphics();
    const titleText = scene.add.text(0, 0, title, {
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: PALETTE.shipAndDrone,
    });
    this.container.add([bg, titleText]);

    const rows: StatRowRefs[] = [];
    for (let i = 0; i < rowCount; i++) {
      const labelText = scene.add.text(0, 0, '', {
        fontFamily: '"DM Sans", sans-serif',
        fontSize: '11px',
        color: PALETTE.textSecondary,
      });
      const valueText = scene.add
        .text(0, 0, '', {
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: '10.5px',
          fontStyle: 'bold',
          color: PALETTE.textPrimary,
        })
        .setOrigin(1, 0);
      this.container.add([labelText, valueText]);
      rows.push({ labelText, valueText });
    }

    return { bg, titleText, rows, y: 0, h: 0 };
  }

  private layoutAll(): void {
    const innerW = this.width - PAD_X * 2;
    let y = 12;

    for (const sec of this.sections) {
      const rowH = 18;
      const cardH = 30 + sec.rows.length * rowH + 6;
      sec.y = y;
      sec.h = cardH;
      sec.titleText.setPosition(PAD_X + 10, y + 8);
      sec.rows.forEach((row, idx) => {
        const ry = y + 28 + idx * rowH;
        row.labelText.setPosition(PAD_X + 10, ry);
        row.valueText.setPosition(PAD_X + innerW - 10, ry);
      });
      y += cardH + GAP;
    }

    this.contentHeight = y + 8;
  }

  private renderSnapshot(s: UiSnapshot): void {
    const innerW = this.width - PAD_X * 2;
    const { stats, estadisticas } = s;

    for (const sec of this.sections) {
      sec.bg.clear();
      sec.bg.fillStyle(0x060b16, 0.96);
      sec.bg.fillRoundedRect(PAD_X, sec.y, innerW, sec.h, 6);
      sec.bg.lineStyle(1, 0x1a2742, 0.9);
      sec.bg.strokeRoundedRect(PAD_X, sec.y, innerW, sec.h, 6);
    }

    this.fillRows(this.sections[0], [
      ['Daño de cañón', `${formatInt(stats.danoCanon)} × ${stats.proyectilesPorDisparo}`],
      ['Cadencia de tiro', `${formatDecimal(stats.cadencia, 2)} disp/s`],
      [
        'Prob. / Mult. crítico',
        `${Math.round(stats.probCritico * 100)} % (×${formatDecimal(stats.multCritico, 2)})`,
      ],
      [
        'DPS Cañón / Drones / Flota',
        `${formatInt(stats.dpsCanon)} / ${formatInt(stats.dpsDrones)} / ${formatInt(stats.dpsFlota)}`,
      ],
      ['DPS Total (Récord)', `${formatInt(stats.dpsTotal)}/s (${formatInt(estadisticas.mejorDps)})`, PALETTE.mineralGold],
    ]);

    this.fillRows(
      this.sections[1],
      TALENT_DEFINITIONS.map((def) => {
        const count = s.talentos[def.key] || 0;
        return [
          def.nombre,
          count > 0 ? `×${count}` : '0',
          count > 0 ? def.color : PALETTE.textSecondary,
        ];
      })
    );

    this.fillRows(this.sections[2], [
      ['Casco máximo', formatInt(stats.cascoMax)],
      ['Escudo máximo', formatInt(stats.escudoMax), PALETTE.shield],
      [
        'Regen. combate / fuera',
        `${formatDecimal(stats.regenCombatePorSeg, 1)}/s · ${formatDecimal(stats.regenFueraCombatePorSeg, 1)}/s`,
      ],
      ['Reducción de daño', `${Math.round(stats.reduccionDano * 100)} %`],
      ['Capacidad bodega / Imán', `${formatInt(stats.capacidadBodega)} · ${formatInt(stats.radioIman)} px`],
      ['Multiplicador botín', `×${formatDecimal(stats.multBotin, 2)}`, PALETTE.positive],
    ]);

    const milestoneDefs = UPGRADE_DEFINITIONS.filter((u) => u.hitos.length > 0);
    this.fillRows(
      this.sections[3],
      milestoneDefs.map((def) => {
        const lv = s.mejoras[def.key as keyof typeof s.mejoras];
        const numLv = typeof lv === 'number' ? lv : 0;
        const unlocked = def.hitos.filter((h) => numLv >= h.nivel).length;
        const complete = unlocked === def.hitos.length;
        return [
          def.nombre,
          `${unlocked}/${def.hitos.length} hitos`,
          complete ? PALETTE.positive : unlocked > 0 ? PALETTE.mineralGold : PALETTE.textSecondary,
        ];
      })
    );

    this.fillRows(this.sections[4], [
      ['Objetivos destruidos', formatInt(estadisticas.objetivosDestruidos)],
      ['Asteroides minados', formatInt(estadisticas.asteroidesDestruidos)],
      ['Enemigos abatidos', formatInt(estadisticas.enemigosDestruidos)],
      ['Élites eliminados', formatInt(estadisticas.elitesDestruidos)],
      ['Jefes derrotados', formatInt(estadisticas.jefesDerrotados)],
      ['Créditos acumulados', formatCredits(estadisticas.creditosTotalesGanados), PALETTE.mineralGold],
      ['Núcleos obtenidos', formatInt(estadisticas.nucleosTotalesGanados), PALETTE.stellarCore],
      ['Pulsos manuales', formatInt(estadisticas.pulsosManuales)],
      ['Eventos completados', formatInt(estadisticas.eventosCompletados)],
      ['Contratos completados', formatInt(estadisticas.contratosCompletados)],
      ['Proyectiles deflectados', formatInt(estadisticas.proyectilesDeflectados)],
      ['Mejor racha de orbes', `×${formatInt(estadisticas.mejorRachaOrbes)}`],
    ]);
  }

  private fillRows(
    section: StatSectionCard,
    entries: Array<readonly [string, string, string?]>
  ): void {
    section.rows.forEach((row, idx) => {
      const item = entries[idx];
      if (!item) return;
      setTextCached(row.labelText, item[0], PALETTE.textSecondary);
      setTextCached(row.valueText, item[1], item[2] ?? PALETTE.textPrimary);
    });
  }
}
