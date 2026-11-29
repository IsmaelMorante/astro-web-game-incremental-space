import Phaser from 'phaser';
import { formatCredits, formatInt } from '../../game/formulas';
import {
  MINERALS,
  PALETTE,
  SKILL_TREE_NODES,
  SKILL_TREE_NODES_MAP,
  type MineralId,
  type PlanetId,
  type SkillBranch,
  type SkillNodeDefinition,
  type SkillNodeId,
} from '../../game/types';
import { hexToInt, setTextCached } from '../ArenaRenderer';
import { mineralTextureKey } from '../assetKeys';
import { MIN_TOUCH_TARGET_PX } from '../layout';
import {
  PIXEL_PALETTE,
  drawPixelCornerBrackets,
  drawPixelPanel,
  makePixelTextStyle,
} from '../pixelUi';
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

interface BranchColumnSpec {
  readonly branch: SkillBranch;
  readonly label: string;
  readonly shortLabel: string;
  readonly code: string;
  readonly color: string;
}

const BRANCH_COLUMNS: readonly BranchColumnSpec[] = [
  { branch: 'armamento', label: 'Artillería', shortLabel: 'Artill.', code: 'ART', color: '#FF5E3A' },
  { branch: 'defensa', label: 'Defensa', shortLabel: 'Defensa', code: 'DEF', color: '#22D3EE' },
  { branch: 'flota', label: 'Flota', shortLabel: 'Flota', code: 'FLT', color: '#A855F7' },
  { branch: 'mineria', label: 'Minería', shortLabel: 'Minería', code: 'MIN', color: '#34D399' },
];

const TIER_COUNT = 6;
const MAX_MINERAL_COSTS = 3;
const GRAPH_NODE_H = MIN_TOUCH_TARGET_PX;
const GRAPH_ROW_GAP = 14;

type NodeVisualState = 'unlocked' | 'canBuy' | 'available' | 'locked';

interface MineralChipSlot {
  readonly icon: Phaser.GameObjects.Image;
  readonly text: Phaser.GameObjects.Text;
}

interface GraphNodeSlot {
  readonly nodeDef: SkillNodeDefinition;
  readonly branchSpec: BranchColumnSpec;
  readonly col: number;
  readonly row: number;
  readonly bg: Phaser.GameObjects.Graphics;
  readonly tierText: Phaser.GameObjects.Text;
  readonly stateText: Phaser.GameObjects.Text;
  readonly lockIcon: Phaser.GameObjects.Image | null;
  readonly pinBadgeBg: Phaser.GameObjects.Graphics;
  readonly pinIcon: Phaser.GameObjects.Image | null;
  readonly zone: Phaser.GameObjects.Zone;
  x: number;
  y: number;
  w: number;
  h: number;
  hovered: boolean;
}

interface InspectorRefs {
  readonly bg: Phaser.GameObjects.Graphics;
  readonly badgeBg: Phaser.GameObjects.Graphics;
  readonly badgeText: Phaser.GameObjects.Text;
  readonly statusText: Phaser.GameObjects.Text;
  readonly titleText: Phaser.GameObjects.Text;
  readonly effectText: Phaser.GameObjects.Text;
  readonly reqText: Phaser.GameObjects.Text;
  readonly creditText: Phaser.GameObjects.Text;
  readonly unlockedHintText: Phaser.GameObjects.Text;
  readonly mineralSlots: MineralChipSlot[];
  readonly unlockBtn: InteractiveCardBtn;
  readonly pinBtn: InteractiveCardBtn;
  readonly jumpBtn: InteractiveCardBtn;
}

function getBranchColumnSpec(branch: SkillBranch): BranchColumnSpec {
  return BRANCH_COLUMNS.find((spec) => spec.branch === branch) ?? BRANCH_COLUMNS[0];
}

function canAffordNode(node: SkillNodeDefinition, snapshot: UiSnapshot): boolean {
  if (snapshot.creditos < node.creditCost) return false;
  const entries = Object.entries(node.mineralCosts) as [MineralId, number][];
  return entries.every(([mineralId, req]) => (snapshot.minerales[mineralId] || 0) >= req);
}

function computeNodeState(node: SkillNodeDefinition, snapshot: UiSnapshot): NodeVisualState {
  if (snapshot.skillNodes[node.id]) return 'unlocked';
  const prereqMet = !node.requires || Boolean(snapshot.skillNodes[node.requires]);
  if (!prereqMet) return 'locked';
  return canAffordNode(node, snapshot) ? 'canBuy' : 'available';
}

function resolveDefaultSelectedNode(snapshot: UiSnapshot): SkillNodeId {
  if (snapshot.pinnedSkillNode && snapshot.pinnedSkillNode in SKILL_TREE_NODES_MAP) {
    return snapshot.pinnedSkillNode;
  }

  let firstAvailable: SkillNodeId | null = null;
  for (const node of SKILL_TREE_NODES) {
    const state = computeNodeState(node, snapshot);
    if (state === 'canBuy') return node.id;
    if (state === 'available' && firstAvailable === null) {
      firstAvailable = node.id;
    }
  }

  return firstAvailable ?? SKILL_TREE_NODES[0].id;
}

function findJumpSectorForNode(
  node: SkillNodeDefinition,
  snapshot: UiSnapshot
): PlanetId | null {
  const entries = Object.entries(node.mineralCosts) as [MineralId, number][];
  let fallbackSector: PlanetId | null = null;

  for (const [mineralId, req] of entries) {
    const sectorId = MINERALS[mineralId]?.sectorId;
    if (!sectorId || sectorId > snapshot.planetasDesbloqueados) continue;
    if (!snapshot.anomaliaActiva && sectorId === snapshot.planetaActual) continue;

    if ((snapshot.minerales[mineralId] || 0) < req) {
      return sectorId;
    }
    if (fallbackSector === null) {
      fallbackSector = sectorId;
    }
  }

  return fallbackSector;
}

function getStatusDisplay(
  state: NodeVisualState,
  isPinned: boolean
): { readonly label: string; readonly color: string } {
  if (state === 'unlocked') return { label: 'ACTIVA ✓', color: PALETTE.positive };
  if (isPinned) return { label: 'FIJADA HUD', color: PALETTE.mineralGold };
  if (state === 'canBuy') return { label: 'LISTA', color: PALETTE.shipAndDrone };
  if (state === 'available') return { label: 'DISPONIBLE', color: PALETTE.textPrimary };
  return { label: 'BLOQUEADA', color: PALETTE.textSecondary };
}

export class SkillsTab implements PanelTabView {
  private readonly scene: Phaser.Scene;
  private readonly container: Phaser.GameObjects.Container;
  private readonly options: TabMountOptions;

  private readonly headerTitleText: Phaser.GameObjects.Text;
  private readonly progressText: Phaser.GameObjects.Text;
  private readonly graphBg: Phaser.GameObjects.Graphics;
  private readonly connectorGraphics: Phaser.GameObjects.Graphics;
  private readonly colHeaderTexts: Phaser.GameObjects.Text[] = [];
  private readonly rowHeaderTexts: Phaser.GameObjects.Text[] = [];
  private readonly nodeSlots: GraphNodeSlot[] = [];
  private readonly nodeSlotById = new Map<SkillNodeId, GraphNodeSlot>();
  private readonly inspector: InspectorRefs;

  private selectedNodeId: SkillNodeId | null = null;
  private jumpSectorId: PlanetId | null = null;
  private width = 340;
  private contentHeight = 680;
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

    this.headerTitleText = scene.add.text(0, 0, '', makePixelTextStyle(10, PALETTE.textSecondary));
    this.progressText = scene.add
      .text(0, 0, '', makePixelTextStyle(11, PALETTE.shipAndDrone))
      .setOrigin(1, 0);
    this.graphBg = scene.add.graphics();
    this.connectorGraphics = scene.add.graphics();
    this.container.add([
      this.headerTitleText,
      this.progressText,
      this.graphBg,
      this.connectorGraphics,
    ]);

    this.createGraphHeaders();
    this.createGraphNodes();
    this.inspector = this.createInspector();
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
    for (const slot of this.nodeSlots) {
      if (slot.zone.input) {
        slot.zone.input.enabled = visible;
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.container.destroy(true);
  }

  private createGraphHeaders(): void {
    for (const spec of BRANCH_COLUMNS) {
      const colText = this.scene.add
        .text(0, 0, spec.shortLabel, makePixelTextStyle(10, spec.color))
        .setOrigin(0.5, 0);
      this.container.add(colText);
      this.colHeaderTexts.push(colText);
    }

    for (let tier = 1; tier <= TIER_COUNT; tier++) {
      const rowLabel = tier === TIER_COUNT ? 'K6' : `T${tier}`;
      const rowText = this.scene.add
        .text(
          0,
          0,
          rowLabel,
          makePixelTextStyle(10, tier === TIER_COUNT ? PALETTE.mineralGold : PALETTE.textSecondary)
        )
        .setOrigin(0.5);
      this.container.add(rowText);
      this.rowHeaderTexts.push(rowText);
    }
  }

  private createGraphNodes(): void {
    const hasPinTex = this.scene.textures.exists('icon-pin');
    const hasLockTex = this.scene.textures.exists('icon-lock');

    BRANCH_COLUMNS.forEach((branchSpec, colIdx) => {
      const branchNodes = SKILL_TREE_NODES.filter((n) => n.branch === branchSpec.branch).sort(
        (a, b) => a.tier - b.tier
      );
      branchNodes.forEach((nodeDef, rowIdx) => {
        const slot = this.createGraphNodeSlot(
          nodeDef,
          branchSpec,
          colIdx,
          rowIdx,
          hasPinTex,
          hasLockTex
        );
        this.nodeSlots.push(slot);
        this.nodeSlotById.set(nodeDef.id, slot);
      });
    });
  }

  private createGraphNodeSlot(
    nodeDef: SkillNodeDefinition,
    branchSpec: BranchColumnSpec,
    col: number,
    row: number,
    hasPinTex: boolean,
    hasLockTex: boolean
  ): GraphNodeSlot {
    const bg = this.scene.add.graphics();
    const tierText = this.scene.add
      .text(0, 0, '', makePixelTextStyle(11, PALETTE.textPrimary))
      .setOrigin(0.5);
    const stateText = this.scene.add
      .text(0, 0, '', makePixelTextStyle(9, PALETTE.textSecondary))
      .setOrigin(0.5);
    const lockIcon = hasLockTex
      ? this.scene.add.image(0, 0, 'icon-lock').setDisplaySize(10, 10).setVisible(false)
      : null;
    const pinBadgeBg = this.scene.add.graphics();
    const pinIcon = hasPinTex
      ? this.scene.add.image(0, 0, 'icon-pin').setDisplaySize(11, 11).setVisible(false)
      : null;
    const zone = this.scene.add
      .zone(0, 0, MIN_TOUCH_TARGET_PX, MIN_TOUCH_TARGET_PX)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });

    this.container.add([bg, zone, tierText, stateText, pinBadgeBg]);
    if (lockIcon) this.container.add(lockIcon);
    if (pinIcon) this.container.add(pinIcon);

    const slot: GraphNodeSlot = {
      nodeDef,
      branchSpec,
      col,
      row,
      bg,
      tierText,
      stateText,
      lockIcon,
      pinBadgeBg,
      pinIcon,
      zone,
      x: 0,
      y: 0,
      w: MIN_TOUCH_TARGET_PX,
      h: GRAPH_NODE_H,
      hovered: false,
    };

    this.bindNodeSlotEvents(slot);
    return slot;
  }

  private bindNodeSlotEvents(slot: GraphNodeSlot): void {
    slot.zone.on('pointerover', () => {
      if (!this.visible || this.destroyed) return;
      slot.hovered = true;
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    });
    slot.zone.on('pointerout', () => {
      slot.hovered = false;
      if (!this.destroyed && this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    });
    slot.zone.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (!this.visible || this.destroyed) return;
      if (!this.options.canAcceptClick(pointer.x, pointer.y)) return;
      this.selectedNodeId = slot.nodeDef.id;
      if (this.lastSnapshot) {
        this.renderSnapshot(this.lastSnapshot);
        this.options.onContentHeightChanged?.(this.contentHeight);
      }
    });
  }

  private createInspector(): InspectorRefs {
    const refresh = () => {
      if (this.lastSnapshot) this.renderSnapshot(this.lastSnapshot);
    };
    const isVis = () => this.visible && !this.destroyed;

    const bg = this.scene.add.graphics();
    const badgeBg = this.scene.add.graphics();
    const badgeText = this.scene.add.text(0, 0, '', makePixelTextStyle(9, PALETTE.textPrimary));
    const statusText = this.scene.add
      .text(0, 0, '', makePixelTextStyle(10, PALETTE.textSecondary))
      .setOrigin(1, 0);
    const titleText = this.scene.add.text(0, 0, '', makePixelTextStyle(13, PALETTE.textPrimary));
    const effectText = this.scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(11, PALETTE.textPrimary, { bold: false })
    );
    const reqText = this.scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(10, PALETTE.warning, { bold: false })
    );
    const creditText = this.scene.add.text(0, 0, '', makePixelTextStyle(10, PALETTE.mineralGold));
    const unlockedHintText = this.scene.add.text(
      0,
      0,
      '',
      makePixelTextStyle(10, PALETTE.positive)
    );

    this.container.add([
      bg,
      badgeBg,
      badgeText,
      statusText,
      titleText,
      effectText,
      reqText,
      creditText,
      unlockedHintText,
    ]);

    const mineralSlots: MineralChipSlot[] = [];
    for (let i = 0; i < MAX_MINERAL_COSTS; i++) {
      const icon = this.scene.add
        .image(0, 0, mineralTextureKey('hierro'))
        .setDisplaySize(16, 16)
        .setVisible(false);
      const text = this.scene.add
        .text(0, 0, '', makePixelTextStyle(10, PALETTE.textSecondary))
        .setOrigin(0, 0.5)
        .setVisible(false);
      this.container.add([icon, text]);
      mineralSlots.push({ icon, text });
    }

    const unlockBtn = createCardButton(
      this.scene,
      this.container,
      this.options.canAcceptClick,
      isVis,
      refresh,
      () => this.handleUnlockSelected(),
      '10.5px'
    );
    const pinBtn = createCardButton(
      this.scene,
      this.container,
      this.options.canAcceptClick,
      isVis,
      refresh,
      () => this.handleTogglePinSelected(),
      '10.5px'
    );
    const jumpBtn = createCardButton(
      this.scene,
      this.container,
      this.options.canAcceptClick,
      isVis,
      refresh,
      () => this.handleJumpSector(),
      '10.5px'
    );

    return {
      bg,
      badgeBg,
      badgeText,
      statusText,
      titleText,
      effectText,
      reqText,
      creditText,
      unlockedHintText,
      mineralSlots,
      unlockBtn,
      pinBtn,
      jumpBtn,
    };
  }

  private handleUnlockSelected(): void {
    const engine = sceneBridge.getEngine();
    if (!engine || !this.selectedNodeId) return;
    engine.comprarNodoHabilidad(this.selectedNodeId);
    this.options.onEngineMutated?.();
  }

  private handleTogglePinSelected(): void {
    const engine = sceneBridge.getEngine();
    if (!engine || !this.selectedNodeId || !this.lastSnapshot) return;
    const nextPin =
      this.lastSnapshot.pinnedSkillNode === this.selectedNodeId ? null : this.selectedNodeId;
    engine.fijarObjetivoHabilidad(nextPin);
    this.options.onEngineMutated?.();
  }

  private handleJumpSector(): void {
    const engine = sceneBridge.getEngine();
    if (!engine || !this.jumpSectorId) return;
    engine.selectPlanet(this.jumpSectorId);
    this.options.onEngineMutated?.();
  }

  private renderSnapshot(s: UiSnapshot): void {
    if (!this.selectedNodeId || !(this.selectedNodeId in SKILL_TREE_NODES_MAP)) {
      this.selectedNodeId = resolveDefaultSelectedNode(s);
    }

    const innerW = this.width - TAB_PAD_X * 2;
    let y = 10;

    const totalUnlocked = Object.values(s.skillNodes).filter(Boolean).length;
    setTextCached(this.headerTitleText, 'ÁRBOL TECH (24 NODOS)', PALETTE.textSecondary);
    this.headerTitleText.setPosition(TAB_PAD_X, y);

    setTextCached(
      this.progressText,
      `${totalUnlocked}/24`,
      totalUnlocked === 24 ? PALETTE.positive : PALETTE.shipAndDrone
    );
    this.progressText.setPosition(TAB_PAD_X + innerW, y);
    y += 18;

    y = this.renderGraphSection(s, innerW, y);
    y += TAB_GAP;

    const selectedNode = SKILL_TREE_NODES_MAP[this.selectedNodeId] ?? SKILL_TREE_NODES[0];
    y = this.renderInspectorCard(selectedNode, s, innerW, y);

    this.contentHeight = y + 10;
  }

  private renderGraphSection(s: UiSnapshot, innerW: number, startY: number): number {
    const padX = 8;
    const tierColW = 18;
    const gridX = TAB_PAD_X + padX + tierColW + 4;
    const gridW = Math.max(MIN_TOUCH_TARGET_PX * 4 + 12, innerW - padX * 2 - tierColW - 4);
    const maxNodeW = 58;
    const rawColGap = Math.floor((gridW - maxNodeW * 4) / 3);
    const nodeW =
      rawColGap >= 8
        ? maxNodeW
        : Math.max(MIN_TOUCH_TARGET_PX, Math.floor((gridW - 8 * 3) / 4));
    const colGap = Math.max(6, Math.floor((gridW - nodeW * 4) / 3));
    const totalColsW = nodeW * 4 + colGap * 3;
    const alignedGridX = gridX + Math.max(0, Math.floor((gridW - totalColsW) / 2));

    let cy = startY + 8;
    const useCodeLabel = nodeW + colGap < 64;
    BRANCH_COLUMNS.forEach((spec, colIdx) => {
      const cx = alignedGridX + colIdx * (nodeW + colGap) + nodeW / 2;
      const colText = this.colHeaderTexts[colIdx];
      setTextCached(colText, useCodeLabel ? spec.code : spec.shortLabel, spec.color);
      colText.setPosition(cx, cy);
    });
    cy += 18;

    const gridTopY = cy;
    this.rowHeaderTexts.forEach((rowText, rowIdx) => {
      const ry = gridTopY + rowIdx * (GRAPH_NODE_H + GRAPH_ROW_GAP) + GRAPH_NODE_H / 2;
      rowText.setPosition(TAB_PAD_X + padX + tierColW / 2, ry);
    });

    for (const slot of this.nodeSlots) {
      slot.x = Math.round(alignedGridX + slot.col * (nodeW + colGap));
      slot.y = Math.round(gridTopY + slot.row * (GRAPH_NODE_H + GRAPH_ROW_GAP));
      slot.w = nodeW;
      slot.h = GRAPH_NODE_H;
      slot.zone.setPosition(slot.x, slot.y).setSize(slot.w, slot.h);
    }

    this.drawConnectors(s);

    for (const slot of this.nodeSlots) {
      this.renderGraphNodeSlot(slot, s);
    }

    const graphBottomY = gridTopY + TIER_COUNT * GRAPH_NODE_H + (TIER_COUNT - 1) * GRAPH_ROW_GAP + 10;
    drawCardBox(
      this.graphBg,
      TAB_PAD_X,
      startY,
      innerW,
      graphBottomY - startY,
      0x1a2942,
      0x050912,
      0.95
    );

    return graphBottomY;
  }

  private drawConnectors(s: UiSnapshot): void {
    const g = this.connectorGraphics;
    g.clear();

    for (const slot of this.nodeSlots) {
      const reqId = slot.nodeDef.requires;
      if (!reqId) continue;
      const prereq = this.nodeSlotById.get(reqId);
      if (!prereq) continue;

      const prereqUnlocked = Boolean(s.skillNodes[reqId]);
      const nodeUnlocked = Boolean(s.skillNodes[slot.nodeDef.id]);
      const x1 = prereq.x + prereq.w / 2;
      const y1 = prereq.y + prereq.h;
      const x2 = slot.x + slot.w / 2;
      const y2 = slot.y;

      if (prereqUnlocked) {
        const lineColor = nodeUnlocked
          ? hexToInt(PALETTE.positive)
          : hexToInt(slot.branchSpec.color);
        g.lineStyle(2, lineColor, nodeUnlocked ? 0.98 : 0.9);
        this.strokeConnectorPath(g, x1, y1, x2, y2);
      } else {
        g.lineStyle(2, 0x1e2c48, 0.78);
        this.strokeConnectorPath(g, x1, y1, x2, y2);
      }
    }
  }

  private strokeConnectorPath(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): void {
    g.beginPath();
    g.moveTo(x1, y1);
    if (Math.abs(x1 - x2) <= 1) {
      g.lineTo(x2, y2);
    } else {
      const midY = Math.round((y1 + y2) / 2);
      g.lineTo(x1, midY);
      g.lineTo(x2, midY);
      g.lineTo(x2, y2);
    }
    g.strokePath();
  }

  private renderGraphNodeSlot(slot: GraphNodeSlot, s: UiSnapshot): void {
    const state = computeNodeState(slot.nodeDef, s);
    const isSelected = this.selectedNodeId === slot.nodeDef.id;
    const isPinned = s.pinnedSkillNode === slot.nodeDef.id;
    const branchColorInt = hexToInt(slot.branchSpec.color);

    const fill =
      state === 'unlocked'
        ? 0x07241c
        : state === 'canBuy'
          ? 0x0b2034
          : state === 'available'
            ? 0x091324
            : 0x060a14;
    const border =
      state === 'unlocked'
        ? hexToInt(slot.nodeDef.tier === 6 ? PALETTE.mineralGold : PALETTE.positive)
        : state === 'locked'
          ? PIXEL_PALETTE.bevelLight
          : branchColorInt;

    const g = slot.bg;
    drawPixelPanel(g, slot.x, slot.y, slot.w, slot.h, {
      fill,
      bevelTop: isSelected ? hexToInt(PALETTE.mineralGold) : slot.hovered ? PIXEL_PALETTE.bevelLightStrong : border,
      bevelBottom: PIXEL_PALETTE.bevelDark,
      accentColor: isSelected ? hexToInt(PALETTE.mineralGold) : state === 'unlocked' || state === 'canBuy' ? border : undefined,
      accentSide: 'top',
      clear: true,
    });
    if (isSelected) {
      drawPixelCornerBrackets(
        g,
        slot.x - 2,
        slot.y - 2,
        slot.w + 4,
        slot.h + 4,
        hexToInt(PALETTE.mineralGold),
        5
      );
    }

    const tierCode = slot.nodeDef.tier === 6 ? '★6' : `T${slot.nodeDef.tier}`;
    const tierColor =
      state === 'unlocked'
        ? PALETTE.positive
        : state === 'locked'
          ? '#64748B'
          : PALETTE.textPrimary;
    setTextCached(slot.tierText, tierCode, tierColor);
    slot.tierText.setPosition(Math.round(slot.x + slot.w / 2), Math.round(slot.y + slot.h * 0.36));

    this.renderNodeStateBadge(slot, state, isPinned);
  }

  private renderNodeStateBadge(
    slot: GraphNodeSlot,
    state: NodeVisualState,
    isPinned: boolean
  ): void {
    const subY = slot.y + Math.round(slot.h * 0.72);
    if (state === 'locked' && slot.lockIcon) {
      slot.stateText.setVisible(false);
      slot.lockIcon.setPosition(slot.x + slot.w / 2, subY).setVisible(true);
    } else {
      slot.lockIcon?.setVisible(false);
      const subLabel =
        state === 'unlocked'
          ? '✓'
          : state === 'canBuy'
            ? 'LISTA'
            : state === 'available'
              ? 'DISP'
              : 'BLOQ';
      const subColor =
        state === 'unlocked'
          ? PALETTE.positive
          : state === 'canBuy'
            ? slot.branchSpec.color
            : state === 'available'
              ? PALETTE.textSecondary
              : '#475569';
      setTextCached(slot.stateText, subLabel, subColor);
      slot.stateText.setPosition(slot.x + slot.w / 2, subY);
    }

    slot.pinBadgeBg.clear();
    if (!isPinned) {
      slot.pinIcon?.setVisible(false);
      return;
    }

    const px = Math.round(slot.x + slot.w - 8);
    const py = Math.round(slot.y + 8);
    drawPixelPanel(slot.pinBadgeBg, px - 6, py - 6, 12, 12, {
      fill: 0x261d06,
      bevelTop: hexToInt(PALETTE.mineralGold),
      bevelBottom: PIXEL_PALETTE.outerBorder,
      clear: true,
    });
    if (slot.pinIcon) {
      slot.pinIcon.setPosition(px, py).setVisible(true);
    }
  }

  private renderInspectorCard(
    node: SkillNodeDefinition,
    s: UiSnapshot,
    innerW: number,
    startY: number
  ): number {
    const ins = this.inspector;
    const branchSpec = getBranchColumnSpec(node.branch);
    const state = computeNodeState(node, s);
    const unlocked = state === 'unlocked';
    const isPinned = s.pinnedSkillNode === node.id;
    const status = getStatusDisplay(state, isPinned);
    const pad = 10;
    const contentW = innerW - pad * 2;

    let cy = startY + 10;
    const tierTag = node.tier === 6 ? 'KEYSTONE T6' : `TIER ${node.tier}`;
    setTextCached(ins.badgeText, `${branchSpec.label.toUpperCase()} · ${tierTag}`, branchSpec.color);
    const badgeW = Math.round(Math.min(contentW - 76, ins.badgeText.width + 12));
    drawPixelPanel(ins.badgeBg, TAB_PAD_X + pad, cy - 2, badgeW, 18, {
      fill: 0x0a1424,
      bevelTop: hexToInt(branchSpec.color),
      bevelBottom: PIXEL_PALETTE.bevelDark,
      clear: true,
    });
    ins.badgeText.setPosition(TAB_PAD_X + pad + 6, cy + 2);

    setTextCached(ins.statusText, status.label, status.color);
    ins.statusText.setPosition(TAB_PAD_X + innerW - pad, cy + 1);
    cy += 22;

    ins.titleText.setWordWrapWidth(contentW);
    setTextCached(ins.titleText, node.nombre, PALETTE.textPrimary);
    ins.titleText.setPosition(TAB_PAD_X + pad, cy);
    cy += Math.max(18, ins.titleText.height) + 4;

    ins.effectText.setWordWrapWidth(contentW);
    setTextCached(ins.effectText, node.efecto, unlocked ? PALETTE.positive : PALETTE.textPrimary);
    ins.effectText.setPosition(TAB_PAD_X + pad, cy);
    cy += Math.max(16, ins.effectText.height) + 6;

    cy = this.renderInspectorCostsAndActions(node, s, state, isPinned, innerW, contentW, pad, cy);

    const cardH = cy - startY;
    const cardBorder = unlocked
      ? hexToInt(PALETTE.positive)
      : state === 'canBuy'
        ? hexToInt(branchSpec.color)
        : isPinned
          ? hexToInt(PALETTE.mineralGold)
          : 0x1a2942;
    drawCardBox(
      ins.bg,
      TAB_PAD_X,
      startY,
      innerW,
      cardH,
      cardBorder,
      unlocked ? 0x061b18 : 0x060b16
    );

    return startY + cardH;
  }

  private renderInspectorCostsAndActions(
    node: SkillNodeDefinition,
    s: UiSnapshot,
    state: NodeVisualState,
    isPinned: boolean,
    innerW: number,
    contentW: number,
    pad: number,
    startY: number
  ): number {
    const ins = this.inspector;
    let cy = startY;

    if (state === 'locked' && node.requires) {
      const reqNode = SKILL_TREE_NODES_MAP[node.requires];
      const reqLabel = reqNode ? `${reqNode.nombre} (T${reqNode.tier})` : node.requires;
      setTextCached(ins.reqText, `Requiere: ${reqLabel}`, PALETTE.warning);
      ins.reqText.setPosition(TAB_PAD_X + pad, cy);
      cy += 16;
    } else {
      ins.reqText.setVisible(false);
    }

    if (state === 'unlocked') {
      ins.creditText.setVisible(false);
      this.hideInspectorMineralSlots();
      this.jumpSectorId = null;
      setBtnVisible(ins.unlockBtn, false);
      setBtnVisible(ins.pinBtn, false);
      setBtnVisible(ins.jumpBtn, false);
      setTextCached(ins.unlockedHintText, 'Bonificación aplicada de forma permanente', PALETTE.positive);
      ins.unlockedHintText.setWordWrapWidth(contentW).setPosition(TAB_PAD_X + pad, cy);
      return cy + Math.max(16, ins.unlockedHintText.height) + 10;
    }

    ins.unlockedHintText.setVisible(false);
    const hasCredits = s.creditos >= node.creditCost;
    setTextCached(
      ins.creditText,
      `Créditos: ${formatCredits(s.creditos)} / ${formatCredits(node.creditCost)}`,
      hasCredits ? PALETTE.mineralGold : '#FCA5A5'
    );
    ins.creditText.setPosition(TAB_PAD_X + pad, cy);
    cy += 17;

    const mineralEntries = Object.entries(node.mineralCosts) as [MineralId, number][];
    cy = this.layoutInspectorMinerals(mineralEntries, s, TAB_PAD_X + pad, contentW, cy);
    cy += 8;

    const jumpSector = findJumpSectorForNode(node, s);
    this.jumpSectorId = jumpSector;
    return this.layoutInspectorButtons(node, state === 'canBuy', isPinned, jumpSector, innerW, pad, cy);
  }

  private hideInspectorMineralSlots(): void {
    for (const slot of this.inspector.mineralSlots) {
      slot.icon.setVisible(false);
      slot.text.setVisible(false);
    }
  }

  private layoutInspectorMinerals(
    mineralEntries: [MineralId, number][],
    s: UiSnapshot,
    startX: number,
    maxW: number,
    startY: number
  ): number {
    this.hideInspectorMineralSlots();
    if (mineralEntries.length === 0) return startY;

    let cursorX = startX;
    let cursorY = startY + 9;
    const rightEdge = startX + maxW;

    for (let i = 0; i < Math.min(mineralEntries.length, this.inspector.mineralSlots.length); i++) {
      const [mineralId, req] = mineralEntries[i];
      const slot = this.inspector.mineralSlots[i];
      const owned = s.minerales[mineralId] || 0;
      const ok = owned >= req;
      const def = MINERALS[mineralId];
      const texKey = mineralTextureKey(mineralId);
      const hasTex = this.scene.textures.exists(texKey);

      setTextCached(
        slot.text,
        `${formatInt(owned)}/${formatInt(req)} ${def.nombre.split(' ')[0]}`,
        ok ? PALETTE.positive : PALETTE.textSecondary
      );

      const chipW = (hasTex ? 20 : 0) + slot.text.width + 12;
      if (cursorX > startX && cursorX + chipW > rightEdge) {
        cursorX = startX;
        cursorY += 20;
      }

      if (hasTex) {
        slot.icon
          .setTexture(texKey)
          .setDisplaySize(16, 16)
          .setPosition(cursorX + 8, cursorY)
          .setVisible(true);
        cursorX += 20;
      }
      slot.text.setPosition(cursorX, cursorY);
      cursorX += slot.text.width + 12;
    }

    return cursorY + 12;
  }

  private layoutInspectorButtons(
    node: SkillNodeDefinition,
    canBuy: boolean,
    isPinned: boolean,
    jumpSector: PlanetId | null,
    innerW: number,
    pad: number,
    startY: number
  ): number {
    const ins = this.inspector;
    const gap = 6;
    const availW = innerW - pad * 2;
    const leftX = TAB_PAD_X + pad;
    const halfW = Math.max(MIN_TOUCH_TARGET_PX, Math.floor((availW - gap) / 2));
    const rightX = leftX + halfW + gap;
    const rightW = Math.max(MIN_TOUCH_TARGET_PX, TAB_PAD_X + innerW - pad - rightX);

    setBtnVisible(ins.unlockBtn, true);
    placeBtn(ins.unlockBtn, leftX, startY, halfW, MIN_TOUCH_TARGET_PX);
    drawBtn(
      ins.unlockBtn,
      'Desbloquear',
      canBuy ? 0x092634 : 0x070b14,
      canBuy ? hexToInt(node.color) : 0x1a2742,
      canBuy ? node.color : PALETTE.textSecondary,
      canBuy
    );

    setBtnVisible(ins.pinBtn, true);
    placeBtn(ins.pinBtn, rightX, startY, rightW, MIN_TOUCH_TARGET_PX);
    drawBtn(
      ins.pinBtn,
      isPinned ? 'Soltar HUD' : 'Fijar HUD',
      isPinned ? 0x261d06 : 0x08101d,
      isPinned ? hexToInt(PALETTE.mineralGold) : 0x223456,
      isPinned ? PALETTE.mineralGold : PALETTE.textPrimary,
      true
    );

    let endY = startY + MIN_TOUCH_TARGET_PX + 10;
    if (jumpSector !== null) {
      const row2Y = startY + MIN_TOUCH_TARGET_PX + 6;
      setBtnVisible(ins.jumpBtn, true);
      placeBtn(ins.jumpBtn, leftX, row2Y, availW, MIN_TOUCH_TARGET_PX);
      drawBtn(
        ins.jumpBtn,
        `Ir al Sector ${jumpSector}`,
        0x081a2a,
        hexToInt(PALETTE.shipAndDrone),
        PALETTE.shipAndDrone,
        true
      );
      endY = row2Y + MIN_TOUCH_TARGET_PX + 10;
    } else {
      setBtnVisible(ins.jumpBtn, false);
    }

    return endY;
  }
}
