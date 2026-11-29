import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SpaceGameEngine } from '../../src/features/orbita-titan/game/engine';
import {
  PLANETS,
  SKILL_TREE_NODES_MAP,
  createInitialSaveData,
  type PlanetId,
  type SaveDataV2,
} from '../../src/features/orbita-titan/game/types';
import {
  isScreenShakeEnabled,
  setScreenShakeEnabled,
} from '../../src/features/orbita-titan/phaser/GameFeelController';
import {
  hudEvents,
  type CooldownsTickPayload,
} from '../../src/features/orbita-titan/phaser/hudEvents';
import { MIN_TOUCH_TARGET_PX, computeGameLayout } from '../../src/features/orbita-titan/phaser/layout';
import { sceneBridge } from '../../src/features/orbita-titan/phaser/sceneBridge';

const phaserStub = vi.hoisted(() => {
  type EventHandler = (...args: unknown[]) => void;

  interface ParentedDisplayObject {
    visible: boolean;
    parent: FakeContainer | null;
  }

  class FakeEventEmitter {
    private readonly listeners = new Map<string, Set<EventHandler>>();

    listenerCount(event: string): number {
      return this.listeners.get(event)?.size ?? 0;
    }

    on(event: string, fn: EventHandler): this {
      let set = this.listeners.get(event);
      if (!set) {
        set = new Set();
        this.listeners.set(event, set);
      }
      set.add(fn);
      return this;
    }

    once(event: string, fn: EventHandler): this {
      const wrapper: EventHandler = (...args) => {
        this.off(event, wrapper);
        fn(...args);
      };
      return this.on(event, wrapper);
    }

    off(event: string, fn: EventHandler): this {
      this.listeners.get(event)?.delete(fn);
      return this;
    }

    emit(event: string, ...args: unknown[]): boolean {
      const set = this.listeners.get(event);
      if (!set || set.size === 0) return false;
      for (const fn of [...set]) {
        fn(...args);
      }
      return true;
    }
  }

  interface RectDrawOp {
    readonly op: 'fillRect' | 'fillRoundedRect' | 'strokeRect' | 'strokeRoundedRect';
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly color: number;
    readonly alpha: number;
  }

  interface CircleDrawOp {
    readonly op: 'fillCircle' | 'strokeCircle';
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly color: number;
    readonly alpha: number;
  }

  class FakeGeometryMask {
    destroyed = false;
    destroy(): void {
      this.destroyed = true;
    }
  }

  class FakeGraphics {
    visible = true;
    parent: FakeContainer | null = null;
    destroyed = false;
    blendMode = 0;
    rectOps: RectDrawOp[] = [];
    circleOps: CircleDrawOp[] = [];
    lineSegments = 0;
    private currentFillColor = 0xffffff;
    private currentFillAlpha = 1;
    private currentLineColor = 0xffffff;
    private currentLineAlpha = 1;

    clear(): this {
      this.rectOps = [];
      this.circleOps = [];
      this.lineSegments = 0;
      return this;
    }

    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }

    setBlendMode(mode: number): this {
      this.blendMode = mode;
      return this;
    }

    fillStyle(color: number, alpha = 1): this {
      this.currentFillColor = color;
      this.currentFillAlpha = alpha;
      return this;
    }

    lineStyle(_width: number, color: number, alpha = 1): this {
      this.currentLineColor = color;
      this.currentLineAlpha = alpha;
      return this;
    }

    fillRect(x: number, y: number, w: number, h: number): this {
      this.rectOps.push({
        op: 'fillRect',
        x,
        y,
        w,
        h,
        color: this.currentFillColor,
        alpha: this.currentFillAlpha,
      });
      return this;
    }

    fillRoundedRect(x: number, y: number, w: number, h: number): this {
      this.rectOps.push({
        op: 'fillRoundedRect',
        x,
        y,
        w,
        h,
        color: this.currentFillColor,
        alpha: this.currentFillAlpha,
      });
      return this;
    }

    strokeRect(x: number, y: number, w: number, h: number): this {
      this.rectOps.push({
        op: 'strokeRect',
        x,
        y,
        w,
        h,
        color: this.currentLineColor,
        alpha: this.currentLineAlpha,
      });
      return this;
    }

    strokeRoundedRect(x: number, y: number, w: number, h: number): this {
      this.rectOps.push({
        op: 'strokeRoundedRect',
        x,
        y,
        w,
        h,
        color: this.currentLineColor,
        alpha: this.currentLineAlpha,
      });
      return this;
    }

    fillCircle(x: number, y: number, radius: number): this {
      this.circleOps.push({
        op: 'fillCircle',
        x,
        y,
        radius,
        color: this.currentFillColor,
        alpha: this.currentFillAlpha,
      });
      return this;
    }

    strokeCircle(x: number, y: number, radius: number): this {
      this.circleOps.push({
        op: 'strokeCircle',
        x,
        y,
        radius,
        color: this.currentLineColor,
        alpha: this.currentLineAlpha,
      });
      return this;
    }

    fillTriangle(): this {
      return this;
    }

    beginPath(): this {
      return this;
    }

    moveTo(): this {
      return this;
    }

    lineTo(): this {
      this.lineSegments += 1;
      return this;
    }

    strokePath(): this {
      return this;
    }

    createGeometryMask(): FakeGeometryMask {
      return new FakeGeometryMask();
    }

    destroy(): void {
      this.destroyed = true;
    }
  }

  class FakeText {
    text: string;
    style: { color?: string; fontSize?: string; wordWrapWidth?: number };
    x: number;
    y: number;
    visible = true;
    parent: FakeContainer | null = null;
    alpha = 1;
    originX = 0;
    originY = 0;
    destroyed = false;

    constructor(
      x: number,
      y: number,
      text: string,
      style: { color?: string; fontSize?: string } = {}
    ) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.style = { ...style };
    }

    get width(): number {
      return Math.max(8, this.text.length * 6.5);
    }

    get height(): number {
      return 14;
    }

    setText(value: string): this {
      this.text = value;
      return this;
    }

    setColor(color: string): this {
      this.style.color = color;
      return this;
    }

    setFontSize(size: number | string): this {
      this.style.fontSize = typeof size === 'number' ? `${size}px` : size;
      return this;
    }

    setWordWrapWidth(width: number): this {
      this.style.wordWrapWidth = width;
      return this;
    }

    setOrigin(ox = 0.5, oy = ox): this {
      this.originX = ox;
      this.originY = oy;
      return this;
    }

    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }

    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }

    setAlpha(alpha: number): this {
      this.alpha = alpha;
      return this;
    }

    destroy(): void {
      this.destroyed = true;
    }
  }

  class FakeZone extends FakeEventEmitter {
    x: number;
    y: number;
    width: number;
    height: number;
    visible = true;
    parent: FakeContainer | null = null;
    originX = 0.5;
    originY = 0.5;
    destroyed = false;
    input: { enabled: boolean; cursor: string } | null = null;

    constructor(x: number, y: number, width: number, height: number) {
      super();
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
    }

    setOrigin(ox = 0.5, oy = ox): this {
      this.originX = ox;
      this.originY = oy;
      return this;
    }

    setInteractive(options?: { useHandCursor?: boolean }): this {
      this.input = {
        enabled: true,
        cursor: options?.useHandCursor ? 'pointer' : 'default',
      };
      return this;
    }

    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }

    setSize(w: number, h: number): this {
      this.width = w;
      this.height = h;
      return this;
    }

    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }

    destroy(): void {
      this.destroyed = true;
    }
  }

  class FakeImage {
    x: number;
    y: number;
    texture: { key: string };
    displayWidth = 16;
    displayHeight = 16;
    visible = true;
    parent: FakeContainer | null = null;
    alpha = 1;
    originX = 0.5;
    originY = 0.5;
    destroyed = false;

    constructor(x: number, y: number, key: string) {
      this.x = x;
      this.y = y;
      this.texture = { key };
    }

    setTexture(key: string): this {
      this.texture = { key };
      return this;
    }

    setDisplaySize(w: number, h: number): this {
      this.displayWidth = w;
      this.displayHeight = h;
      return this;
    }

    setOrigin(ox = 0.5, oy = ox): this {
      this.originX = ox;
      this.originY = oy;
      return this;
    }

    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }

    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }

    setAlpha(alpha: number): this {
      this.alpha = alpha;
      return this;
    }

    destroy(): void {
      this.destroyed = true;
    }
  }

  class FakeContainer {
    x: number;
    y: number;
    scaleX = 1;
    scaleY = 1;
    visible = true;
    parent: FakeContainer | null = null;
    mask: FakeGeometryMask | null = null;
    destroyed = false;
    readonly children: unknown[] = [];

    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }

    add(item: unknown | unknown[]): this {
      const list = Array.isArray(item) ? item : [item];
      for (const child of list) {
        this.children.push(child);
        if (typeof child === 'object' && child !== null && 'parent' in child) {
          (child as ParentedDisplayObject).parent = this;
        }
      }
      return this;
    }

    setPosition(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }

    setScale(x: number, y = x): this {
      this.scaleX = x;
      this.scaleY = y;
      return this;
    }

    setVisible(visible: boolean): this {
      this.visible = visible;
      return this;
    }

    setMask(mask: FakeGeometryMask): this {
      this.mask = mask;
      return this;
    }

    clearMask(): this {
      this.mask = null;
      return this;
    }

    destroy(): void {
      this.destroyed = true;
    }
  }

  class FakeScene {
    readonly events = new FakeEventEmitter();
    readonly input = new FakeEventEmitter();
    readonly registeredTextures = new Set<string>([
      'icon-credits',
      'icon-boss',
      'icon-pin',
      'icon-lock',
      'icon-unlock',
      'icon-deflector',
      'icon-nova',
      'icon-fleet-vanguardia',
      'icon-fleet-escolta',
      'icon-fleet-enjambre',
      'mineral-hierro',
      'mineral-ferroNucleo',
    ]);
    readonly createdTexts: FakeText[] = [];
    readonly createdZones: FakeZone[] = [];
    readonly createdGraphics: FakeGraphics[] = [];
    readonly createdContainers: FakeContainer[] = [];
    stopped = false;

    readonly textures = {
      exists: (key: string): boolean => this.registeredTextures.has(key),
    };

    readonly time = {
      delayedCall: (_ms: number, fn: () => void): void => {
        fn();
      },
    };

    readonly scene = {
      stop: (): void => {
        this.stopped = true;
        this.events.emit('shutdown');
      },
    };

    readonly add = {
      container: (x = 0, y = 0): FakeContainer => {
        const c = new FakeContainer(x, y);
        this.createdContainers.push(c);
        return c;
      },
      graphics: (): FakeGraphics => {
        const g = new FakeGraphics();
        this.createdGraphics.push(g);
        return g;
      },
      text: (
        x: number,
        y: number,
        text: string,
        style?: { color?: string; fontSize?: string }
      ): FakeText => {
        const t = new FakeText(x, y, text, style);
        this.createdTexts.push(t);
        return t;
      },
      zone: (x: number, y: number, w: number, h: number): FakeZone => {
        const z = new FakeZone(x, y, w, h);
        this.createdZones.push(z);
        return z;
      },
      image: (x: number, y: number, key: string): FakeImage => new FakeImage(x, y, key),
    };

    readonly make = {
      graphics: (): FakeGraphics => {
        const g = new FakeGraphics();
        this.createdGraphics.push(g);
        return g;
      },
    };
  }

  const Phaser = {
    Scene: FakeScene,
    Scenes: {
      Events: {
        SHUTDOWN: 'shutdown',
      },
    },
    BlendModes: {
      ADD: 1,
    },
  };

  return {
    Phaser,
    FakeScene,
    FakeGraphics,
    FakeText,
    FakeZone,
    FakeContainer,
  };
});

vi.mock('phaser', () => ({ default: phaserStub.Phaser }));

import type Phaser from 'phaser';
import { ArenaHud } from '../../src/features/orbita-titan/phaser/ArenaHud';
import { ControlPanelScene } from '../../src/features/orbita-titan/phaser/ControlPanelScene';

type FakeSceneInstance = InstanceType<typeof phaserStub.FakeScene>;
type FakeZoneInstance = InstanceType<typeof phaserStub.FakeZone>;
type FakeTextInstance = InstanceType<typeof phaserStub.FakeText>;
type FakeGraphicsInstance = InstanceType<typeof phaserStub.FakeGraphics>;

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

function asPhaserScene(scene: FakeSceneInstance): Phaser.Scene {
  // FakeScene implementa el subconjunto de Phaser.Scene requerido por ArenaHud en Node.
  return scene as unknown as Phaser.Scene;
}

function clickZone(zone: FakeZoneInstance, customX?: number, customY?: number): boolean {
  if (!zone.visible || !zone.input?.enabled) return false;
  const x = customX ?? zone.x + zone.width / 2;
  const y = customY ?? zone.y + zone.height / 2;
  zone.emit('pointerup', { x, y, id: 1, isDown: false });
  return true;
}

function isObjectVisible(obj: { visible: boolean; parent: InstanceType<typeof phaserStub.FakeContainer> | null }): boolean {
  let current: { visible: boolean; parent: InstanceType<typeof phaserStub.FakeContainer> | null } | null = obj;
  while (current) {
    if (!current.visible) return false;
    current = current.parent;
  }
  return true;
}

function visibleTexts(scene: FakeSceneInstance): FakeTextInstance[] {
  return scene.createdTexts.filter((t) => isObjectVisible(t));
}

function findButtonPairByLabel(
  scene: FakeSceneInstance,
  labelPrefix: string
): { label: FakeTextInstance; zone: FakeZoneInstance } {
  const label = scene.createdTexts.find(
    (t) => isObjectVisible(t) && t.text.startsWith(labelPrefix)
  );
  if (!label) {
    throw new Error(`No se encontró etiqueta visible con prefijo "${labelPrefix}"`);
  }
  const zone = scene.createdZones.find(
    (z) =>
      z.parent === label.parent &&
      isObjectVisible(z) &&
      z.input?.enabled &&
      z.listenerCount('pointerup') > 0 &&
      label.x >= z.x &&
      label.x <= z.x + z.width &&
      label.y >= z.y &&
      label.y <= z.y + z.height
  );
  if (!zone) {
    throw new Error(`No se encontró zona táctil activa para "${label.text}"`);
  }
  return { label, zone };
}

function createControlPanelScene(): FakeSceneInstance {
  const panel = new ControlPanelScene();
  panel.create();
  // ControlPanelScene extiende Phaser.Scene (stubbeado con FakeScene en este entorno de test).
  return panel as unknown as FakeSceneInstance;
}

function mountArenaHud(
  save: SaveDataV2,
  width = 1280,
  height = 720
): { engine: SpaceGameEngine; hostScene: FakeSceneInstance; hud: ArenaHud } {
  const engine = sceneBridge.initEngine(save);
  sceneBridge.setScreen('PLAYING');

  const hostScene = new phaserStub.FakeScene();
  hudEvents.attachMirrorEmitter(hostScene.events);

  const hud = new ArenaHud(asPhaserScene(hostScene));
  hud.setLayout(computeGameLayout(width, height, false));
  hudEvents.emitImmediate(engine);
  return { engine, hostScene, hud };
}

function buildCooldownsTick(overrides: Partial<CooldownsTickPayload> = {}): CooldownsTickPayload {
  return {
    escudoActual: 100,
    escudoMax: 100,
    cascoActual: 100,
    cascoMax: 100,
    deflectorCooldown: 0,
    deflectorMaxCooldown: 8,
    novaCharge: 0,
    novaActiveRemaining: 0,
    fleetFormation: 'vanguardia',
    consumableCooldowns: { sobrecarga: 0, reparacion: 0, emp: 0 },
    sobrecargaRestanteSeg: 0,
    manualPulseCooldown: 0,
    pointDefenseCooldown: 0,
    lockedTargetId: null,
    objetivoFijadoNombre: null,
    orbCombo: 0,
    orbComboTimer: 0,
    autoRefinadoActivo: false,
    alertaTexto: null,
    ...overrides,
  };
}

describe('Órbita Titán — H12.3 UI semi-diegética (ArenaHud y ControlPanelScene)', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: new MemoryStorage() });
    hudEvents.reset();
    sceneBridge.setActiveModal(null);
    sceneBridge.clearTalentDraft();
    sceneBridge.setScreen('TITLE');
    sceneBridge.setActiveTab('upgrades');
    hudEvents.setDrawerOpen(true);
    hudEvents.setPortraitDrawerExpanded(false);
  });

  afterEach(() => {
    setScreenShakeEnabled(true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setScreenShakeEnabled(true);
  });

  it('H12.1-BEZEL: ArenaHud dibuja bisel táctico y máscara en arenaRect, y oculta todo en arenas mínimas o tras destroy()', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    const { hostScene, hud } = mountArenaHud(save);
    const landscapeLayout = computeGameLayout(1280, 720, false);

    const hudGraphics = hostScene.createdGraphics[0] as FakeGraphicsInstance;
    const visorBorder = hudGraphics.rectOps.find(
      (op) => op.op === 'strokeRect' && op.w === landscapeLayout.arenaRect.width - 12
    );
    expect(visorBorder).toEqual(
      expect.objectContaining({
        x: 6,
        y: 57,
        w: landscapeLayout.arenaRect.width - 12,
        h: landscapeLayout.arenaRect.height - 52 - 62 - 10,
      })
    );
    expect(hudGraphics.lineSegments).toBeGreaterThanOrEqual(8);

    hud.setLayout({
      ...landscapeLayout,
      arenaRect: { x: 0, y: 0, width: 100, height: 120 },
    });
    expect(visibleTexts(hostScene)).toHaveLength(0);
    expect(hostScene.createdZones.some((z) => z.visible && z.input?.enabled)).toBe(false);

    hud.destroy();
    const rootContainer = hostScene.createdContainers[0];
    expect(rootContainer?.destroyed).toBe(true);
  });

  it('H12.1-TELEMETRY: ArenaHud muestra sector, créditos, rango, evento, píldoras tácticas, rastreador fijado y alerta en escritorio y compacto', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    save.creditos = 1420;
    save.rango = 3;
    save.xp = 45;
    save.objetivosPorPlaneta[1] = 7;
    save.pinnedSkillNode = 'arm_t1_calibre';
    save.minerales.hierro = 12;
    const { hostScene, hud } = mountArenaHud(save);

    const desktopStrings = visibleTexts(hostScene).map((t) => t.text);
    expect(desktopStrings.some((s) => s.startsWith('SEC 01 ·'))).toBe(true);
    expect(desktopStrings).toContain(`OLEADA 7/${PLANETS[1].umbralJefe}`);
    expect(desktopStrings.some((s) => s.startsWith('NV 3 ·'))).toBe(true);
    expect(desktopStrings).toContain('NODO FIJADO');
    expect(desktopStrings).toContain(SKILL_TREE_NODES_MAP.arm_t1_calibre.nombre);

    hostScene.events.emit('boss:updated', {
      boss: {
        id: 99,
        name: 'Acorazado Titán',
        hp: 300,
        maxHp: 1000,
        phase: 2,
        stunRemaining: 0,
        sweepTelegraphRemaining: 0,
      },
      planetaActual: 1 as PlanetId,
      objetivosPorPlaneta: save.objetivosPorPlaneta,
      anomaliaActiva: false,
      oleadaAnomalia: 0,
      anomalyWaveKills: 0,
      activeEvent: { key: 'lluviaOro', remainingSec: 8.2, durationSec: 14 },
      tacticalEvent: null,
      alertaTexto: 'BARRIDO INMINENTE',
    });
    hostScene.events.emit(
      'cooldowns:tick',
      buildCooldownsTick({
        escudoActual: 40,
        cascoActual: 80,
        novaCharge: 55,
        sobrecargaRestanteSeg: 4.1,
        lockedTargetId: 12,
        objetivoFijadoNombre: 'Acorazado Titán',
        orbCombo: 4,
        orbComboTimer: 1.8,
        autoRefinadoActivo: true,
        alertaTexto: 'BARRIDO INMINENTE',
      })
    );

    const overlayStrings = visibleTexts(hostScene).map((t) => t.text);
    expect(overlayStrings).toContain('JEFE F2 300');
    expect(overlayStrings).toContain('OBJ. FIJADO');
    expect(overlayStrings).toContain('RACHA ×4');
    expect(overlayStrings).toContain('SOBREC. 5s');
    expect(overlayStrings).toContain('BARRIDO INMINENTE');
    expect(overlayStrings).toContain('Lluvia de meteoritos de oro');
    expect(overlayStrings).toContain('9s');

    hud.setLayout(computeGameLayout(390, 844, false));
    const compactStrings = visibleTexts(hostScene).map((t) => t.text);
    expect(compactStrings).toContain('SEC 01');
    expect(compactStrings).toContain('JEFE');
    expect(compactStrings).toContain('NV 3');
  });

  it('H12.1-VITALS: barra inferior muestra porcentajes de CASCO y ESCUDO con alerta crimson bajo umbral crítico', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    const { hostScene } = mountArenaHud(save);

    const hullLabel = hostScene.createdTexts.find((t) => t.text === 'CASCO');
    const shieldLabel = hostScene.createdTexts.find((t) => t.text === 'ESCUDO');
    expect(hullLabel?.style.color).toBe('#10b981');
    expect(shieldLabel?.style.color).toBe('#38bdf8');

    hostScene.events.emit(
      'cooldowns:tick',
      buildCooldownsTick({
        escudoActual: 10,
        cascoActual: 25,
        novaCharge: 100,
      })
    );

    const criticalTexts = visibleTexts(hostScene).map((t) => t.text);
    expect(criticalTexts).toContain('25%');
    expect(criticalTexts).toContain('10%');
    expect(hullLabel?.style.color).toBe('#ef4444');
    expect(shieldLabel?.style.color).toBe('#ef4444');
  });

  it('H12.1-CONTROLS: botones Deflector, Nova y Flota cumplen >= 44x44 px, adaptan móvil y ejecutan acciones reales del motor', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    save.mejoras.danoCanon = 12;
    save.mejoras.cadencia = 8;
    const { engine, hostScene, hud } = mountArenaHud(save);

    const deflBtn = findButtonPairByLabel(hostScene, 'DEFLECTOR');
    const novaBtn = findButtonPairByLabel(hostScene, 'NOVA');
    const flotaBtn = findButtonPairByLabel(hostScene, 'FLOTA');

    for (const btn of [deflBtn, novaBtn, flotaBtn]) {
      expect(btn.zone.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
      expect(btn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    }

    expect(clickZone(novaBtn.zone)).toBe(true);
    expect(engine.getRenderFrameState().novaActiveRemaining).toBe(0);

    for (let i = 0; i < 300; i++) {
      engine.step(0.1);
      if (engine.getSnapshot().novaCharge >= 100) break;
    }
    expect(engine.getSnapshot().novaCharge).toBe(100);
    hudEvents.emitImmediate(engine);

    expect(clickZone(deflBtn.zone)).toBe(true);
    expect(engine.getSnapshot().deflectorCooldown).toBeGreaterThan(0);

    const prevCd = engine.getSnapshot().deflectorCooldown;
    expect(clickZone(deflBtn.zone)).toBe(true);
    expect(engine.getSnapshot().deflectorCooldown).toBe(prevCd);

    expect(clickZone(novaBtn.zone)).toBe(true);
    expect(engine.getRenderFrameState().novaActiveRemaining).toBeGreaterThan(0);

    expect(engine.getSnapshot().fleetFormation).toBe('vanguardia');
    expect(clickZone(flotaBtn.zone)).toBe(true);
    expect(engine.getSnapshot().fleetFormation).toBe('escolta');

    const drawerBtn = findButtonPairByLabel(hostScene, '▶');
    expect(drawerBtn.zone.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(drawerBtn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(clickZone(drawerBtn.zone)).toBe(true);
    expect(hudEvents.getDrawerState().drawerOpen).toBe(false);

    hud.setLayout(computeGameLayout(390, 844, false));
    expect(deflBtn.zone.visible).toBe(true);
    expect(deflBtn.zone.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(deflBtn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(novaBtn.zone.visible).toBe(true);
    expect(novaBtn.zone.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(novaBtn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(flotaBtn.zone.visible).toBe(false);
    expect(flotaBtn.zone.input?.enabled).toBe(false);
    expect(drawerBtn.zone.visible).toBe(false);
    expect(drawerBtn.zone.input?.enabled).toBe(false);
  });

  it('H12.2-CHASSIS_HEADER: ControlPanelScene pinta chasis #0d1526/#1e2d4a con esquinas tácticas, título y LED reactivo', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    save.planetasDesbloqueados = 2;
    save.objetivosPorPlaneta[1] = PLANETS[1].umbralJefe;
    const engine = sceneBridge.initEngine(save);
    sceneBridge.setScreen('PLAYING');
    sceneBridge.updateLayout(1280, 720);

    const scene = createControlPanelScene();

    const bgGraphics = scene.createdGraphics[0] as FakeGraphicsInstance;
    expect(
      bgGraphics.rectOps.some(
        (op) => op.op === 'fillRect' && op.color === 0x0d1526 && op.w === 435 && op.h === 720
      )
    ).toBe(true);
    expect(
      bgGraphics.rectOps.some((op) => op.op === 'strokeRect' && op.color === 0x1e2d4a)
    ).toBe(true);

    expect(visibleTexts(scene).some((t) => t.text === 'CONSOLA DE NAVEGACIÓN')).toBe(true);
    const sectorBadge = scene.createdTexts.find((t) => t.text === 'S01');
    expect(sectorBadge?.visible).toBe(true);
    expect(sectorBadge?.style.color).toBe('#10b981');

    expect(engine.invocarJefe()).toBe(true);
    sceneBridge.emit('snapshot:updated', { snapshot: engine.getSnapshot() });
    expect(sectorBadge?.style.color).toBe('#ef4444');
  });

  it('H12.2-TABS: la barra de pestañas expone las 6 pestañas limpias >= 44 px de alto sin Tecnol. y sincroniza SceneBridge', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    sceneBridge.initEngine(save);
    sceneBridge.setScreen('PLAYING');
    sceneBridge.updateLayout(1280, 720);

    const scene = createControlPanelScene();
    const expectedLabels = ['Mejoras', 'Árbol', 'Carga', 'Sectores', 'Flota', 'Stats'];

    for (const label of expectedLabels) {
      const btn = findButtonPairByLabel(scene, label);
      expect(btn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    }
    expect(scene.createdTexts.some((t) => t.text.includes('Tecnol'))).toBe(false);

    const skillsBtn = findButtonPairByLabel(scene, 'Árbol');
    expect(clickZone(skillsBtn.zone)).toBe(true);
    expect(sceneBridge.getActiveTab()).toBe('skills');
    expect(skillsBtn.label.style.color).toBe('#38bdf8');
  });

  it('H12.2-FOOTER_JUMP_SELL: la barra inferior ejecuta SALTAR S02 >, INVOCAR JEFE y VENDER respetando minerales protegidos', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    save.planetaActual = 1;
    save.planetasDesbloqueados = 2;
    save.minerales.hierro = 5;
    save.proteccionMinerales.hierro = false;
    save.minerales.ferroNucleo = 2;
    save.proteccionMinerales.ferroNucleo = true;
    const engine = sceneBridge.initEngine(save);
    sceneBridge.setScreen('PLAYING');
    sceneBridge.updateLayout(1280, 720);

    const scene = createControlPanelScene();

    const sellBtn = findButtonPairByLabel(scene, 'VENDER +');
    expect(sellBtn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(clickZone(sellBtn.zone)).toBe(true);
    expect(engine.getSnapshot().minerales.hierro).toBe(0);
    expect(engine.getSnapshot().minerales.ferroNucleo).toBe(2);
    expect(engine.getSnapshot().creditos).toBeGreaterThan(0);
    expect(scene.createdTexts.some((t) => t.text === 'SIN CARGA')).toBe(true);

    const jumpBtn = findButtonPairByLabel(scene, 'SALTAR S02 >');
    expect(jumpBtn.zone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(clickZone(jumpBtn.zone)).toBe(true);
    expect(engine.getSnapshot().planetaActual).toBe(2);

    const nextSave = createInitialSaveData();
    nextSave.silencio = true;
    nextSave.planetaActual = 2;
    nextSave.planetasDesbloqueados = 2;
    nextSave.objetivosPorPlaneta[2] = PLANETS[2].umbralJefe;
    const bossEngine = sceneBridge.initEngine(nextSave);
    sceneBridge.emit('snapshot:updated', { snapshot: bossEngine.getSnapshot() });

    const invokeBtn = findButtonPairByLabel(scene, '⚔ INVOCAR JEFE');
    expect(clickZone(invokeBtn.zone)).toBe(true);
    expect(bossEngine.getSnapshot().jefeActivo).not.toBeNull();
  });

  it('H12.2-PORTRAIT_CHEVRON: en móvil muestra chevrón ▲/▼, carga total y expande/colapsa el cajón al pulsar; TITLE detiene la escena', () => {
    const save = createInitialSaveData();
    save.silencio = true;
    save.minerales.hierro = 9;
    save.minerales.cristal = 3;
    sceneBridge.initEngine(save);
    sceneBridge.setScreen('PLAYING');
    sceneBridge.updateLayout(390, 844);

    const scene = createControlPanelScene();

    expect(visibleTexts(scene).some((t) => t.text === 'CONSOLA NAV')).toBe(true);
    expect(visibleTexts(scene).some((t) => t.text === 'CARGA 12')).toBe(true);

    const chevron = scene.createdTexts.find((t) => t.text === '▲');
    expect(chevron?.visible).toBe(true);

    const headerZone = scene.createdZones.find(
      (z) => z.visible && z.input?.enabled && z.width === 390 && z.height === MIN_TOUCH_TARGET_PX
    );
    expect(headerZone).toBeDefined();
    if (!headerZone) {
      throw new Error('Se esperaba cabecera táctil >= 44 px en modo vertical');
    }

    expect(clickZone(headerZone)).toBe(true);
    expect(hudEvents.getDrawerState().portraitDrawerExpanded).toBe(true);
    expect(chevron?.text).toBe('▼');

    expect(clickZone(headerZone)).toBe(true);
    expect(hudEvents.getDrawerState().portraitDrawerExpanded).toBe(false);
    expect(chevron?.text).toBe('▲');

    sceneBridge.setScreen('TITLE');
    expect(scene.stopped).toBe(true);
    expect(visibleTexts(scene)).toHaveLength(0);
  });

  it('H12.6-MIXER_SHAKE: AudioMixerPopover muestra TEMBLOR PANTALLA ON/OFF >= 44px y alterna isScreenShakeEnabled', () => {
    const save = createInitialSaveData();
    save.silencio = false;
    const { hostScene } = mountArenaHud(save);

    const mixerBtn = findButtonPairByLabel(hostScene, '🔊');
    expect(clickZone(mixerBtn.zone)).toBe(true);

    const shakeHeading = visibleTexts(hostScene).find((t) => t.text === 'TEMBLOR PANTALLA');
    expect(shakeHeading).toBeDefined();
    const shakeLabel = visibleTexts(hostScene).find(
      (t) =>
        t.parent === shakeHeading?.parent &&
        t.text === 'ON' &&
        Math.abs(t.y - (shakeHeading?.y ?? 0)) <= 4
    );
    expect(shakeLabel).toBeDefined();
    const shakeZone = hostScene.createdZones.find(
      (z) =>
        z.parent === shakeLabel?.parent &&
        isObjectVisible(z) &&
        z.input?.enabled &&
        z.input.cursor === 'pointer' &&
        z.listenerCount('pointerup') > 0 &&
        (shakeLabel?.x ?? 0) >= z.x &&
        (shakeLabel?.x ?? 0) <= z.x + z.width &&
        (shakeLabel?.y ?? 0) >= z.y &&
        (shakeLabel?.y ?? 0) <= z.y + z.height
    );
    expect(shakeZone).toBeDefined();
    if (!shakeLabel || !shakeZone) {
      throw new Error('Se esperaba botón táctil ON/OFF junto a TEMBLOR PANTALLA');
    }

    expect(shakeZone.width).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(shakeZone.height).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET_PX);
    expect(isScreenShakeEnabled()).toBe(true);

    expect(clickZone(shakeZone)).toBe(true);
    expect(isScreenShakeEnabled()).toBe(false);
    expect(shakeLabel.text).toBe('OFF');

    expect(clickZone(shakeZone)).toBe(true);
    expect(isScreenShakeEnabled()).toBe(true);
    expect(shakeLabel.text).toBe('ON');
  });
});
