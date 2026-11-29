/// <reference types="vite/client" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import { getBulkUpgradePreview, getUpgradeCost } from '../../src/features/orbita-titan/game/formulas';
import {
  MINERALS,
  SKILL_TREE_NODES,
  SKILL_TREE_NODES_MAP,
  createInitialSaveData,
  type SkillBranch,
  type UpgradeBuyAmount,
} from '../../src/features/orbita-titan/game/types';
import {
  routeKeyInput,
  type ControlTab,
  type InputContext,
} from '../../src/features/orbita-titan/phaser/InputRouter';
import { SceneBridge } from '../../src/features/orbita-titan/phaser/sceneBridge';
import controlPanelSceneRaw from '../../src/features/orbita-titan/phaser/ControlPanelScene.ts?raw';
import fleetTabsRaw from '../../src/features/orbita-titan/phaser/tabs/FleetAndStatsTabs.ts?raw';
import upgradesTabsRaw from '../../src/features/orbita-titan/phaser/tabs/UpgradesAndTechTabs.ts?raw';

class MemoryStorage {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

const EXPECTED_BRANCHES: readonly SkillBranch[] = ['armamento', 'defensa', 'flota', 'mineria'];

const EXPECTED_CONTROL_TABS: readonly ControlTab[] = [
  'upgrades',
  'skills',
  'cargo',
  'sectors',
  'fleet',
  'stats',
];

const UI_BUY_AMOUNTS: readonly UpgradeBuyAmount[] = [1, 10, 'max'];

function createEngineWithCredits(creditos: number): SpaceGameEngine {
  const save = createInitialSaveData();
  save.silencio = true;
  save.creditos = creditos;
  return new SpaceGameEngine(save);
}

function assertBranchNodes(branch: SkillBranch): void {
  const branchNodes = SKILL_TREE_NODES.filter((node) => node.branch === branch).sort(
    (a, b) => a.tier - b.tier
  );
  expect(branchNodes).toHaveLength(6);
  expect(branchNodes.map((node) => node.tier)).toEqual([1, 2, 3, 4, 5, 6]);

  for (const node of branchNodes) {
    expect(SKILL_TREE_NODES_MAP[node.id]).toBe(node);
    expect(node.creditCost).toBeGreaterThan(0);

    const mineralEntries = Object.entries(node.mineralCosts);
    expect(mineralEntries.length).toBeGreaterThan(0);
    for (const [mineralId, amount] of mineralEntries) {
      expect(MINERALS).toHaveProperty(mineralId);
      expect(amount).toBeGreaterThan(0);
    }

    if (node.tier === 1) {
      expect(node.requires).toBeUndefined();
      continue;
    }

    const prevNode = branchNodes.find((candidate) => candidate.tier === node.tier - 1);
    expect(prevNode).toBeDefined();
    expect(node.requires).toBe(prevNode?.id);
  }
}

describe('Órbita Titán — H6.4 Cableado UI y regresiones', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: new MemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('H6.4-SKILL_TREE: SKILL_TREE_NODES define 24 nodos en 4 ramas de 6 tiers con dependencias válidas', () => {
    expect(SKILL_TREE_NODES).toHaveLength(24);
    expect(Object.keys(SKILL_TREE_NODES_MAP)).toHaveLength(24);

    const branchSet = new Set(SKILL_TREE_NODES.map((node) => node.branch));
    expect(branchSet).toEqual(new Set(EXPECTED_BRANCHES));

    for (const branch of EXPECTED_BRANCHES) {
      assertBranchNodes(branch);
    }
  });

  it('H6.4-CONTROL_TAB: ControlTab incluye las 6 pestañas activas (sin tech) y Alt+1..6 en InputRouter, SceneBridge y ControlPanelScene', () => {
    expect(EXPECTED_CONTROL_TABS).toHaveLength(6);
    expect(EXPECTED_CONTROL_TABS).not.toContain('tech');

    const playingCtx: InputContext = { screen: 'PLAYING', activeModal: null };
    EXPECTED_CONTROL_TABS.forEach((tab, index) => {
      expect(routeKeyInput({ code: `Digit${index + 1}`, altKey: true }, playingCtx)).toEqual({
        type: 'SWITCH_TAB',
        tab,
      });
    });
    expect(routeKeyInput({ code: 'Digit7', altKey: true }, playingCtx)).toBeNull();

    const bridge = new SceneBridge();
    const emittedTabs: ControlTab[] = [];
    bridge.on('tab:changed', ({ tab }) => emittedTabs.push(tab));

    const tabSwitchOrder: readonly ControlTab[] = [
      'skills',
      'cargo',
      'sectors',
      'fleet',
      'stats',
      'upgrades',
    ];
    for (const tab of tabSwitchOrder) {
      bridge.setActiveTab(tab);
      expect(bridge.getActiveTab()).toBe(tab);
    }
    expect(emittedTabs).toEqual(tabSwitchOrder);

    for (const tab of EXPECTED_CONTROL_TABS) {
      expect(controlPanelSceneRaw).toContain(`key: '${tab}'`);
      expect(controlPanelSceneRaw).toMatch(new RegExp(`\\b${tab}:\\s*new\\s+\\w+Tab\\(`));
    }
    expect(controlPanelSceneRaw).not.toContain("key: 'tech'");
    expect(controlPanelSceneRaw).not.toMatch(/\btech:\s*new\s+\w+Tab\(/);
  });

  it('H6.4-UPGRADE_BUY_AMOUNT: UpgradeBuyAmount 1 | 10 | max es compatible con getBulkUpgradePreview y engine.buyUpgrade', () => {
    expect(upgradesTabsRaw).toContain("const amounts: UpgradeBuyAmount[] = [1, 10, 'max']");
    expect(fleetTabsRaw).toContain("[1, 10, 'max'] as UpgradeBuyAmount[]");

    const singleEngine = createEngineWithCredits(1000);
    const singlePreview = getBulkUpgradePreview('danoCanon', 0, 0, UI_BUY_AMOUNTS[0], 1000);
    expect(singlePreview.levels).toBe(1);
    expect(singlePreview.totalCost).toBe(getUpgradeCost('danoCanon', 0));
    expect(singleEngine.buyUpgrade('danoCanon', UI_BUY_AMOUNTS[0])).toBe(true);
    expect(singleEngine.getSnapshot().mejoras.danoCanon).toBe(1);
    expect(singleEngine.getSnapshot().creditos).toBe(1000 - singlePreview.totalCost);

    const tenEngine = createEngineWithCredits(50_000);
    const tenPreview = getBulkUpgradePreview('danoCanon', 0, 0, UI_BUY_AMOUNTS[1], 50_000);
    expect(tenPreview.levels).toBe(10);
    expect(tenEngine.buyUpgrade('danoCanon', UI_BUY_AMOUNTS[1])).toBe(true);
    expect(tenEngine.getSnapshot().mejoras.danoCanon).toBe(10);
    expect(tenEngine.getSnapshot().creditos).toBe(50_000 - tenPreview.totalCost);

    const maxEngine = createEngineWithCredits(500);
    const maxPreview = getBulkUpgradePreview('danoCanon', 0, 0, UI_BUY_AMOUNTS[2], 500);
    expect(maxPreview.levels).toBeGreaterThan(1);
    expect(maxPreview.totalCost).toBeLessThanOrEqual(500);
    expect(maxEngine.buyUpgrade('danoCanon', UI_BUY_AMOUNTS[2])).toBe(true);
    expect(maxEngine.getSnapshot().mejoras.danoCanon).toBe(maxPreview.levels);
    expect(maxEngine.getSnapshot().creditos).toBe(500 - maxPreview.totalCost);

    const brokeEngine = createEngineWithCredits(0);
    expect(brokeEngine.buyUpgrade('danoCanon', 'max')).toBe(false);
    expect(brokeEngine.getSnapshot().mejoras.danoCanon).toBe(0);
  });

  it('H6.4-NO_STANCE: cero regresiones de ShipStance o stance en src/features/orbita-titan ni en SaveDataV2/HudSnapshot', () => {
    const sourceFiles = import.meta.glob<string>('../../src/features/orbita-titan/**/*.ts', {
      query: '?raw',
      import: 'default',
      eager: true,
    });

    const entries = Object.entries(sourceFiles);
    expect(entries.length).toBeGreaterThan(0);

    for (const [filePath, contents] of entries) {
      expect(contents, `Se encontró ShipStance/stance en ${filePath}`).not.toMatch(
        /\b(ShipStance|stance)\b/i
      );
    }

    const save = createInitialSaveData();
    const engine = createEngineWithCredits(0);
    const snapshot = engine.getSnapshot();
    expect('stance' in save).toBe(false);
    expect('stance' in snapshot).toBe(false);
  });
});
