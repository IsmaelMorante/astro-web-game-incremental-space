import Phaser from 'phaser';
import {
  formatCredits,
  formatDecimal,
  formatInt,
  getBulkFleetPreview,
  getFleetDamageMultiplier,
  getFormationModifiers,
} from '../../game/formulas';
import {
  FLEET_DEFINITIONS,
  FLEET_FORMATIONS,
  PALETTE,
  TALENT_DEFINITIONS,
  UPGRADE_DEFINITIONS,
  type FleetFormation,
  type FleetFormationDefinition,
  type FleetShipDefinition,
  type FleetShipKey,
  type UpgradeBuyAmount,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import { fleetShipSpriteKey, type FleetSpriteKey } from '../assetKeys';
import { MIN_TOUCH_TARGET_PX } from '../layout';
import type { UiSnapshot } from '../PanelHeader';
import { PIXEL_PALETTE, drawPixelPanel, makePixelTextStyle } from '../pixelUi';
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
} from './tabPrimitives';

interface FleetCardRefs {
  readonly def: FleetShipDefinition;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly spriteImage: Phaser.GameObjects.Image;
  readonly titleText: Phaser.GameObjects.Text;
  readonly roleText: Phaser.GameObjects.Text;
  readonly ownedText: Phaser.GameObjects.Text;
  readonly descText: Phaser.GameObjects.Text;
  readonly statsText: Phaser.GameObjects.Text;
  readonly buyBtn: InteractiveCardBtn;
  badgeX: number;
  badgeY: number;
  y: number;
  h: number;
}

interface AmountBtnEntry {
  readonly amount: UpgradeBuyAmount;
  readonly btn: InteractiveCardBtn;
}

interface FormationBtnEntry {
  readonly def: FleetFormationDefinition;
  readonly btn: InteractiveCardBtn;
}

interface RadarUnitNode {
  readonly shipKey?: FleetShipKey;
  readonly spriteKey: FleetSpriteKey | 'drone-support';
  readonly angleRad: number;
  readonly ringFactor: number;
  readonly rotationRad: number;
  readonly color: string;
}

interface FormationDiagramSpec {
  readonly fillColor: number;
  readonly effectLine: string;
  readonly units: readonly RadarUnitNode[];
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

const PAD_X = TAB_PAD_X;
const GAP = TAB_GAP;
const RADAR_HEIGHT = 144;
const RADAR_UNIT_POOL_SIZE = 9;
const SPRITE_BADGE_SIZE = 44;

const FORMATION_DIAGRAM_SPECS: Record<FleetFormation, FormationDiagramSpec> = {
  vanguardia: {
    fillColor: 0x26100b,
    effectLine: 'Daño drones +20 % · Órbita ×1.00 · Cuña de asalto frontal',
    units: [
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: -2.06, ringFactor: 0.66, rotationRad: 0, color: '#22D3EE' },
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: -1.08, ringFactor: 0.66, rotationRad: 0, color: '#22D3EE' },
      { shipKey: 'corbeta', spriteKey: 'fleet-corvette', angleRad: -2.52, ringFactor: 0.86, rotationRad: 0, color: '#A855F7' },
      { shipKey: 'corbeta', spriteKey: 'fleet-corvette', angleRad: -0.62, ringFactor: 0.86, rotationRad: 0, color: '#A855F7' },
      { shipKey: 'fragata', spriteKey: 'fleet-extractor', angleRad: 2.35, ringFactor: 0.9, rotationRad: 0, color: '#F59E0B' },
      { shipKey: 'fragata', spriteKey: 'fleet-extractor', angleRad: 0.79, ringFactor: 0.9, rotationRad: 0, color: '#F59E0B' },
      { spriteKey: 'drone-support', angleRad: -1.78, ringFactor: 0.42, rotationRad: 0, color: '#38BDF8' },
      { spriteKey: 'drone-support', angleRad: -1.36, ringFactor: 0.42, rotationRad: 0, color: '#38BDF8' },
    ],
  },
  escolta: {
    fillColor: 0x08232d,
    effectLine: 'Regen. escudo +25 % · Órbita ×0.78 · Perímetro defensivo',
    units: [
      { shipKey: 'fragata', spriteKey: 'fleet-escort', angleRad: -Math.PI / 2, ringFactor: 0.84, rotationRad: 0, color: '#10B981' },
      { shipKey: 'fragata', spriteKey: 'fleet-escort', angleRad: Math.PI / 2, ringFactor: 0.84, rotationRad: Math.PI, color: '#10B981' },
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: -0.52, ringFactor: 0.7, rotationRad: -0.52 + Math.PI, color: '#22D3EE' },
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: 2.62, ringFactor: 0.7, rotationRad: 2.62 + Math.PI, color: '#22D3EE' },
      { shipKey: 'corbeta', spriteKey: 'fleet-corvette', angleRad: -2.62, ringFactor: 0.78, rotationRad: -2.62, color: '#A855F7' },
      { shipKey: 'corbeta', spriteKey: 'fleet-corvette', angleRad: 0.52, ringFactor: 0.78, rotationRad: 0.52, color: '#A855F7' },
      { spriteKey: 'drone-support', angleRad: 0, ringFactor: 0.48, rotationRad: Math.PI, color: '#38BDF8' },
      { spriteKey: 'drone-support', angleRad: Math.PI, ringFactor: 0.48, rotationRad: 0, color: '#38BDF8' },
    ],
  },
  enjambre: {
    fillColor: 0x09241b,
    effectLine: 'Cadencia drones +25 % · Órbita ×1.22 · Enjambre envolvente',
    units: [
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: -2.09, ringFactor: 0.88, rotationRad: -2.09 + Math.PI, color: '#22D3EE' },
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: 0, ringFactor: 0.88, rotationRad: Math.PI, color: '#22D3EE' },
      { shipKey: 'caza', spriteKey: 'fleet-interceptor', angleRad: 2.09, ringFactor: 0.88, rotationRad: 2.09 + Math.PI, color: '#22D3EE' },
      { shipKey: 'corbeta', spriteKey: 'fleet-corvette', angleRad: -1.05, ringFactor: 0.94, rotationRad: -1.05, color: '#A855F7' },
      { shipKey: 'corbeta', spriteKey: 'fleet-corvette', angleRad: 1.05, ringFactor: 0.94, rotationRad: 1.05, color: '#A855F7' },
      { shipKey: 'fragata', spriteKey: 'fleet-extractor', angleRad: Math.PI, ringFactor: 0.98, rotationRad: 0, color: '#F59E0B' },
      { shipKey: 'fragata', spriteKey: 'fleet-extractor', angleRad: Math.PI / 2, ringFactor: 0.98, rotationRad: Math.PI * 1.5, color: '#F59E0B' },
      { spriteKey: 'drone-support', angleRad: -0.52, ringFactor: 0.54, rotationRad: -0.52 + Math.PI, color: '#38BDF8' },
      { spriteKey: 'drone-support', angleRad: 2.62, ringFactor: 0.54, rotationRad: 2.62 + Math.PI, color: '#38BDF8' },
    ],
  },
};

export class FleetTab implements PanelTabView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly headerTitleText: Phaser.GameObjects.Text;
  private readonly fleetDpsText: Phaser.GameObjects.Text;
  private readonly multInfoText: Phaser.GameObjects.Text;
  private readonly amountBtns: AmountBtnEntry[] = [];

  private readonly tacticalBg: Phaser.GameObjects.Graphics;
  private readonly tacticalTitleText: Phaser.GameObjects.Text;
  private readonly tacticalActiveBadge: Phaser.GameObjects.Text;
  private readonly formationBtns: FormationBtnEntry[] = [];
  private readonly radarGraphics: Phaser.GameObjects.Graphics;
  private readonly radarThreatText: Phaser.GameObjects.Text;
  private readonly radarStationSprite: Phaser.GameObjects.Image;
  private readonly radarUnitPool: Phaser.GameObjects.Image[] = [];
  private readonly formationSummaryText: Phaser.GameObjects.Text;

  private readonly cards: FleetCardRefs[] = [];

  private width = 340;
  private contentHeight = 640;
  private visible = false;
  private buyAmount: UpgradeBuyAmount = 1;
  private lastSnapshot: UiSnapshot | null = null;
  private destroyed = false;

  private tacticalY = 0;
  private tacticalH = 264;
  private radarX = 0;
  private radarY = 0;
  private radarW = 300;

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

    this.headerTitleText = mono(10, PALETTE.textSecondary, true);
    this.fleetDpsText = mono(11, PALETTE.shipAndDrone, true).setOrigin(1, 0);
    this.multInfoText = mono(10, PALETTE.textSecondary);
    this.container.add([this.headerTitleText, this.fleetDpsText, this.multInfoText]);

    for (const amount of [1, 10, 'max'] as UpgradeBuyAmount[]) {
      const btn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          this.buyAmount = amount;
          refresh();
        },
        '10px'
      );
      this.amountBtns.push({ amount, btn });
    }

    this.tacticalBg = scene.add.graphics();
    this.tacticalTitleText = mono(10, PALETTE.textSecondary, true);
    this.tacticalActiveBadge = mono(10, PALETTE.shipAndDrone, true).setOrigin(1, 0);
    this.container.add([this.tacticalBg, this.tacticalTitleText, this.tacticalActiveBadge]);

    for (const formDef of FLEET_FORMATIONS) {
      const btn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          if (engine.cambiarFormacionFlota(formDef.key)) {
            this.options.onEngineMutated?.();
          }
        },
        '10px'
      );
      this.formationBtns.push({ def: formDef, btn });
    }

    this.radarGraphics = scene.add.graphics();
    this.radarThreatText = mono(9, PALETTE.textSecondary, true).setOrigin(0.5, 0);
    this.radarStationSprite = scene.add.image(0, 0, 'station-t1').setOrigin(0.5, 0.5).setVisible(false);
    this.container.add([this.radarGraphics, this.radarThreatText, this.radarStationSprite]);

    for (let i = 0; i < RADAR_UNIT_POOL_SIZE; i++) {
      const unitImg = scene.add.image(0, 0, 'fleet-interceptor').setOrigin(0.5, 0.5).setVisible(false);
      this.container.add(unitImg);
      this.radarUnitPool.push(unitImg);
    }

    this.formationSummaryText = scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(11, PALETTE.textPrimary, { bold: false })
    );
    this.container.add(this.formationSummaryText);

    for (const def of FLEET_DEFINITIONS) {
      const bg = scene.add.graphics();
      const spriteKey = fleetShipSpriteKey(def.key);
      const spriteImage = scene.add
        .image(0, 0, spriteKey)
        .setOrigin(0.5, 0.5)
        .setVisible(scene.textures.exists(spriteKey));
      const titleText = scene.add.text(0, 0, def.nombre, makePixelTextStyle(13, PALETTE.textPrimary));
      const roleText = mono(10, def.color, true);
      const ownedText = mono(11, def.color, true).setOrigin(1, 0);
      const descText = scene.add.text(
        0,
        0,
        def.descripcion,
        makePixelTextStyle(11, PALETTE.textSecondary, { bold: false })
      );
      const statsText = mono(10, PALETTE.textPrimary);

      this.container.add([
        bg,
        spriteImage,
        titleText,
        roleText,
        ownedText,
        descText,
        statsText,
      ]);

      const buyBtn = createCardButton(
        scene,
        this.container,
        options.canAcceptClick,
        isVis,
        refresh,
        () => {
          const engine = sceneBridge.getEngine();
          if (!engine) return;
          engine.buyFleetShip(def.key, this.buyAmount);
          this.options.onEngineMutated?.();
        },
        '10.5px'
      );

      this.cards.push({
        def,
        bg,
        spriteImage,
        titleText,
        roleText,
        ownedText,
        descText,
        statsText,
        buyBtn,
        badgeX: 0,
        badgeY: 0,
        y: 0,
        h: 160,
      });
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
    for (const entry of this.amountBtns) {
      setBtnVisible(entry.btn, visible);
    }
    for (const entry of this.formationBtns) {
      setBtnVisible(entry.btn, visible);
    }
    for (const card of this.cards) {
      setBtnVisible(card.buyBtn, visible);
    }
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

    this.multInfoText.setPosition(PAD_X, y + 14);
    const amtW = 44;
    const amtGap = 4;
    this.amountBtns.forEach((entry, idx) => {
      const bx = PAD_X + innerW - (3 - idx) * amtW - (2 - idx) * amtGap;
      placeBtn(entry.btn, bx, y, amtW, MIN_TOUCH_TARGET_PX);
    });
    y += MIN_TOUCH_TARGET_PX + 8;

    this.tacticalY = y;
    this.tacticalTitleText.setPosition(PAD_X + 10, y + 8);
    this.tacticalActiveBadge.setPosition(PAD_X + innerW - 10, y + 8);

    const formRowY = y + 26;
    const formGap = 4;
    const formW = Math.max(
      MIN_TOUCH_TARGET_PX,
      Math.floor((innerW - 20 - formGap * 2) / this.formationBtns.length)
    );
    this.formationBtns.forEach((entry, idx) => {
      const bx = PAD_X + 10 + idx * (formW + formGap);
      const w =
        idx === this.formationBtns.length - 1
          ? Math.max(MIN_TOUCH_TARGET_PX, PAD_X + innerW - 10 - bx)
          : formW;
      placeBtn(entry.btn, bx, formRowY, w, MIN_TOUCH_TARGET_PX);
    });

    this.radarX = PAD_X + 10;
    this.radarY = formRowY + MIN_TOUCH_TARGET_PX + 8;
    this.radarW = Math.max(120, innerW - 20);
    this.radarThreatText.setPosition(this.radarX + this.radarW / 2, this.radarY + 4);

    const summaryY = this.radarY + RADAR_HEIGHT + 8;
    this.formationSummaryText.setWordWrapWidth(innerW - 20);
    this.formationSummaryText.setPosition(PAD_X + 10, summaryY);
    this.tacticalH = summaryY + 34 - this.tacticalY;
    y = this.tacticalY + this.tacticalH + GAP;

    for (const card of this.cards) {
      const cardH = 160;
      card.y = y;
      card.h = cardH;
      card.badgeX = PAD_X + 10;
      card.badgeY = y + 8;

      card.spriteImage.setPosition(
        card.badgeX + SPRITE_BADGE_SIZE / 2,
        card.badgeY + SPRITE_BADGE_SIZE / 2
      );

      const textX = card.badgeX + SPRITE_BADGE_SIZE + 10;
      card.titleText.setPosition(textX, y + 9);
      card.roleText.setPosition(textX, y + 27);
      card.ownedText.setPosition(PAD_X + innerW - 10, y + 10);

      card.descText.setWordWrapWidth(innerW - 20);
      card.descText.setPosition(PAD_X + 10, y + 58);
      card.statsText.setPosition(PAD_X + 10, y + 90);

      placeBtn(
        card.buyBtn,
        PAD_X + 10,
        y + cardH - MIN_TOUCH_TARGET_PX - 6,
        innerW - 20,
        MIN_TOUCH_TARGET_PX
      );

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
      s.prestigeNodes
    );

    setTextCached(this.headerTitleText, 'FLOTA DE ESCOLTA', PALETTE.textSecondary);
    setTextCached(this.fleetDpsText, `DPS Flota: ${formatInt(s.stats.dpsFlota)}/s`, PALETTE.shipAndDrone);
    setTextCached(
      this.multInfoText,
      `Bonif.: ×${formatDecimal(fleetMult, 2)}`,
      fleetMult > 1 ? PALETTE.positive : PALETTE.textSecondary
    );

    for (const entry of this.amountBtns) {
      const selected = this.buyAmount === entry.amount;
      drawBtn(
        entry.btn,
        entry.amount === 'max' ? 'MÁX' : `×${entry.amount}`,
        selected ? 0x0b2533 : 0x070c16,
        selected ? hexToInt(PALETTE.shipAndDrone) : 0x1a2742,
        selected ? PALETTE.shipAndDrone : PALETTE.textSecondary,
        true
      );
    }

    this.renderTacticalPanel(s, innerW);
    this.renderFleetCards(s, innerW, fleetMult);
  }

  private renderTacticalPanel(s: UiSnapshot, innerW: number): void {
    const activeFormation = s.fleetFormation;
    const activeDef = FLEET_FORMATIONS.find((f) => f.key === activeFormation) ?? FLEET_FORMATIONS[0];
    const spec = FORMATION_DIAGRAM_SPECS[activeFormation];
    const activeColorInt = hexToInt(activeDef.color);

    drawCardBox(this.tacticalBg, PAD_X, this.tacticalY, innerW, this.tacticalH, activeColorInt, 0x060b16, 0.96, 0.72);
    setTextCached(this.tacticalTitleText, 'FORMACIÓN TÁCTICA', PALETTE.textSecondary);
    setTextCached(this.tacticalActiveBadge, activeDef.nombre.toUpperCase(), activeDef.color);

    for (const entry of this.formationBtns) {
      const selected = entry.def.key === activeFormation;
      const formSpec = FORMATION_DIAGRAM_SPECS[entry.def.key];
      const label = selected ? `▶ ${entry.def.nombre}` : entry.def.nombre;
      drawBtn(
        entry.btn,
        label,
        selected ? formSpec.fillColor : 0x070c16,
        selected ? hexToInt(entry.def.color) : 0x1a2742,
        selected ? entry.def.color : PALETTE.textSecondary,
        true
      );
    }

    this.renderTacticalRadar(s, activeFormation, activeColorInt);
    setTextCached(this.formationSummaryText, spec.effectLine, activeDef.color);
  }

  private renderTacticalRadar(
    s: UiSnapshot,
    formation: FleetFormation,
    accentColor: number
  ): void {
    const g = this.radarGraphics;
    const rx = this.radarX;
    const ry = this.radarY;
    const rw = this.radarW;
    const rh = RADAR_HEIGHT;
    const cx = Math.round(rx + rw / 2);
    const cy = Math.round(ry + rh / 2 + 4);
    const mods = getFormationModifiers(formation);
    const maxRing = Math.min(rw * 0.42, rh * 0.4);

    drawPixelPanel(g, rx, ry, rw, rh, {
      fill: 0x050914,
      bevelTop: accentColor,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      clear: true,
    });

    g.lineStyle(1, 0x16243d, 0.7);
    g.beginPath();
    g.moveTo(rx + 8, cy);
    g.lineTo(rx + rw - 8, cy);
    g.moveTo(cx, ry + 16);
    g.lineTo(cx, ry + rh - 8);
    g.strokePath();

    const baseScale = mods.orbitRadiusMult / 1.22;
    const ringScales = [0.46, 0.72, 0.96];
    for (const ratio of ringScales) {
      const radius = maxRing * ratio * baseScale;
      g.lineStyle(1, accentColor, formation === 'escolta' ? 0.42 : 0.25);
      g.strokeCircle(cx, cy, radius);
    }

    this.drawFormationOverlayGeometry(g, cx, cy, maxRing, formation, accentColor);
    setTextCached(this.radarThreatText, '▲ EJE AMENAZA', PALETTE.textSecondary);

    const stationKey = `station-t${s.stationTier}`;
    if (this.scene.textures.exists(stationKey)) {
      this.radarStationSprite
        .setTexture(stationKey)
        .setPosition(cx, cy)
        .setDisplaySize(24, 24)
        .setRotation(0)
        .setVisible(true);
    } else {
      this.radarStationSprite.setVisible(false);
      g.fillStyle(hexToInt(PALETTE.shipAndDrone), 0.95);
      g.fillTriangle(cx, cy - 8, cx - 6, cy + 6, cx + 6, cy + 6);
    }

    const spec = FORMATION_DIAGRAM_SPECS[formation];
    const orbitMax = maxRing * Math.min(1.02, Math.max(0.66, baseScale));

    spec.units.forEach((node, idx) => {
      const sprite = this.radarUnitPool[idx];
      if (!sprite) return;

      const r = orbitMax * node.ringFactor;
      const ux = Math.round(cx + Math.cos(node.angleRad) * r);
      const uy = Math.round(cy + Math.sin(node.angleRad) * r);
      const owned = node.shipKey
        ? (s.flota[node.shipKey] || 0) > 0
        : s.stats.cantidadDrones > 0;

      g.lineStyle(1, hexToInt(node.color), owned ? 0.55 : 0.2);
      g.strokeCircle(ux, uy, 10);

      if (this.scene.textures.exists(node.spriteKey)) {
        sprite
          .setTexture(node.spriteKey)
          .setPosition(ux, uy)
          .setDisplaySize(16, 16)
          .setRotation(node.rotationRad)
          .setAlpha(owned ? 1 : 0.45)
          .setVisible(true);
      } else {
        sprite.setVisible(false);
        g.fillStyle(hexToInt(node.color), owned ? 0.95 : 0.45);
        g.fillCircle(ux, uy, 4);
      }
    });

    for (let i = spec.units.length; i < this.radarUnitPool.length; i++) {
      this.radarUnitPool[i].setVisible(false);
    }
  }

  private drawFormationOverlayGeometry(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    maxRing: number,
    formation: FleetFormation,
    accentColor: number
  ): void {
    if (formation === 'vanguardia') {
      g.lineStyle(1.4, accentColor, 0.55);
      g.beginPath();
      g.moveTo(cx, cy - maxRing * 0.96);
      g.lineTo(cx - maxRing * 0.58, cy + maxRing * 0.25);
      g.moveTo(cx, cy - maxRing * 0.96);
      g.lineTo(cx + maxRing * 0.58, cy + maxRing * 0.25);
      g.strokePath();
      return;
    }

    if (formation === 'escolta') {
      const shieldR = maxRing * 0.52;
      g.lineStyle(2.2, accentColor, 0.72);
      g.beginPath();
      g.arc(cx, cy, shieldR, -Math.PI * 0.85, -Math.PI * 0.15);
      g.strokePath();
      g.beginPath();
      g.arc(cx, cy, shieldR, Math.PI * 0.15, Math.PI * 0.85);
      g.strokePath();
      return;
    }

    g.lineStyle(1, accentColor, 0.35);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (maxRing * 0.25), cy + Math.sin(a) * (maxRing * 0.25));
      g.lineTo(cx + Math.cos(a) * (maxRing * 0.98), cy + Math.sin(a) * (maxRing * 0.98));
      g.strokePath();
    }
  }

  private renderFleetCards(s: UiSnapshot, innerW: number, fleetMult: number): void {
    for (const card of this.cards) {
      const def = card.def;
      const owned = s.flota[def.key] || 0;
      const preview = getBulkFleetPreview(def.key, owned, this.buyAmount, s.creditos);
      const affordable = s.creditos >= preview.totalCost;
      const dmgEach = Math.round(def.danoBase * fleetMult);
      const unitDps = dmgEach * def.cadencia;
      const colorInt = hexToInt(def.color);

      drawCardBox(card.bg, PAD_X, card.y, innerW, card.h, affordable ? colorInt : 0x162238, 0x060b16, 0.96, affordable ? 0.78 : 0.9);
      drawPixelPanel(card.bg, card.badgeX, card.badgeY, SPRITE_BADGE_SIZE, SPRITE_BADGE_SIZE, {
        fill: PIXEL_PALETTE.panelBgDeep,
        bevelTop: owned > 0 ? colorInt : PIXEL_PALETTE.bevelLight,
        bevelBottom: PIXEL_PALETTE.bevelDark,
      });

      const spriteKey = fleetShipSpriteKey(def.key);
      if (this.scene.textures.exists(spriteKey)) {
        card.spriteImage
          .setTexture(spriteKey)
          .setScale(1)
          .setAlpha(owned > 0 ? 1 : 0.65)
          .setVisible(true);
      } else {
        card.spriteImage.setVisible(false);
      }

      setTextCached(card.titleText, def.nombre, PALETTE.textPrimary);
      setTextCached(card.roleText, def.rol.toUpperCase(), def.color);
      setTextCached(card.ownedText, `×${owned}`, owned > 0 ? def.color : PALETTE.textSecondary);
      setTextCached(
        card.statsText,
        `${formatInt(dmgEach)} daño · ${formatDecimal(def.cadencia, 1)}/s (${formatInt(unitDps * Math.max(1, owned))}/s)`
      );

      const prefix = preview.count > 1 ? `+${preview.count} · ` : '';
      drawBtn(
        card.buyBtn,
        `${prefix}${formatCredits(preview.totalCost)}`,
        affordable ? 0x092234 : 0x070b14,
        affordable ? colorInt : 0x1a2742,
        affordable ? def.color : PALETTE.textSecondary,
        affordable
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
    const titleText = scene.add.text(0, 0, title, makePixelTextStyle(10, PALETTE.shipAndDrone));
    this.container.add([bg, titleText]);

    const rows: StatRowRefs[] = [];
    for (let i = 0; i < rowCount; i++) {
      const labelText = scene.add.text(
        0,
        0,
        '',
        makePixelTextStyle(11, PALETTE.textSecondary, { bold: false })
      );
      const valueText = scene.add
        .text(0, 0, '', makePixelTextStyle(11, PALETTE.textPrimary))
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
      drawPixelPanel(sec.bg, PAD_X, sec.y, innerW, sec.h, {
        fill: PIXEL_PALETTE.panelBg,
        bevelTop: PIXEL_PALETTE.bevelLight,
        bevelBottom: PIXEL_PALETTE.bevelDark,
        rivets: true,
        clear: true,
      });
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
      ['Radio de imán / Refinado', `${formatInt(stats.radioIman)} px · ${stats.autoRefinadoActivo ? 'Auto' : 'Manual'}`],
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
