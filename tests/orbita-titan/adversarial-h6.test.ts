/// <reference types="vite/client" />
import { afterEach, describe, expect, it, vi } from 'vitest';
import indexHtmlRaw from '../../index.html?raw';
import pkg from '../../package.json';
import {
  clearSaveData,
  exportSaveJson,
  loadSaveData,
  parseAndValidateSaveJson,
  persistSaveData,
  validateSaveData,
} from '../../src/features/orbita-titan/game/storage';
import {
  STORAGE_KEY,
  createInitialSaveData,
} from '../../src/features/orbita-titan/game/types';

const EXCLUDED_DEPENDENCIES = [
  'astro',
  '@astrojs/react',
  'react',
  'react-dom',
  'tailwindcss',
  'lucide-react',
  'express',
  'dotenv',
  '@google/genai',
  'tsx',
  'motion',
  '@vitejs/plugin-react',
  'autoprefixer',
  '@types/express',
] as const;

const REQUIRED_DEPENDENCIES = ['phaser', 'vite', 'vitest', 'typescript'] as const;

function isStringRecord(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every((entry) => typeof entry === 'string');
}

function readPackageDependencies(manifest: unknown): {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  allDeps: Record<string, string>;
} {
  if (typeof manifest !== 'object' || manifest === null) {
    throw new Error('package.json inválido');
  }
  const record = manifest as Record<string, unknown>; // Validado previamente como objeto no nulo
  const dependencies = isStringRecord(record.dependencies) ? record.dependencies : {};
  const devDependencies = isStringRecord(record.devDependencies) ? record.devDependencies : {};
  return {
    dependencies,
    devDependencies,
    allDeps: { ...dependencies, ...devDependencies },
  };
}

describe('Adversarial H6.1 (R1, R12) — Dependencias Vite + TypeScript + Phaser sin Astro ni React', () => {
  it('R1: package.json excluye astro, react, tailwind, lucide-react y dependencias del prototipo anterior', () => {
    const { allDeps } = readPackageDependencies(pkg);

    for (const excluded of EXCLUDED_DEPENDENCIES) {
      expect(allDeps).not.toHaveProperty(excluded);
    }
  });

  it('R1: package.json declara phaser (^3.90), vite, vitest y typescript', () => {
    const { dependencies, allDeps } = readPackageDependencies(pkg);

    for (const required of REQUIRED_DEPENDENCIES) {
      expect(allDeps).toHaveProperty(required);
    }
    expect(dependencies).toHaveProperty('phaser');
    expect(dependencies.phaser).toMatch(/^\^?3\.90\./);
  });

  it('R1, R12: no existen archivos heredados astro.config.mjs ni renderer.ts', () => {
    const astroConfigs = import.meta.glob('/astro.config.mjs');
    const legacyRenderers = import.meta.glob(['/renderer.ts', '/src/**/renderer.ts']);

    expect(Object.keys(astroConfigs)).toEqual([]);
    expect(Object.keys(legacyRenderers)).toEqual([]);
  });
});

describe('Adversarial H6.1 (R1, R12) — index.html: viewport, prevención de scroll doble y Google Fonts', () => {
  it('R1, R12: index.html contiene #app, overflow: hidden, touch-action: none y enlaces de Google Fonts', () => {
    expect(indexHtmlRaw).toContain('<div id="app"></div>');
    expect(indexHtmlRaw).toMatch(/#app\s*\{/);
    expect(indexHtmlRaw).toContain('overflow: hidden;');
    expect(indexHtmlRaw).toContain('touch-action: none;');
    expect(indexHtmlRaw).toContain('https://fonts.googleapis.com');
    expect(indexHtmlRaw).toContain('https://fonts.gstatic.com');
    expect(indexHtmlRaw).toContain('Oxanium');
    expect(indexHtmlRaw).toContain('DM+Sans');
    expect(indexHtmlRaw).toContain('JetBrains+Mono');
    expect(indexHtmlRaw).not.toContain('<astro-island');
    expect(indexHtmlRaw).not.toContain('overflow-y-scroll');
    expect(indexHtmlRaw).not.toContain('overflow-y-auto');
  });
});

describe('Adversarial H6.1 (R11) — storage.ts resiliencia ante corrupción, inglés, cuota y sin localStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('no lanza excepción cuando window no está definido (SSR / Node)', () => {
    vi.stubGlobal('window', undefined);

    expect(() => loadSaveData()).not.toThrow();
    const loaded = loadSaveData();
    expect(loaded.hasExistingSave).toBe(false);
    expect(loaded.data.version).toBe(2);

    expect(() => persistSaveData(createInitialSaveData())).not.toThrow();
    expect(() => clearSaveData()).not.toThrow();
  });

  it('no lanza excepción cuando acceder a window.localStorage lanza SecurityError', () => {
    const fakeWindow = {};
    Object.defineProperty(fakeWindow, 'localStorage', {
      get() {
        throw new DOMException('Blocked by sandbox', 'SecurityError');
      },
    });
    vi.stubGlobal('window', fakeWindow);

    expect(() => loadSaveData()).not.toThrow();
    expect(loadSaveData().hasExistingSave).toBe(false);
    expect(() => persistSaveData(createInitialSaveData())).not.toThrow();
    expect(() => clearSaveData()).not.toThrow();
  });

  it('no lanza excepción cuando window.localStorage es null o getItem/setItem/removeItem lanzan error', () => {
    vi.stubGlobal('window', { localStorage: null });
    expect(() => loadSaveData()).not.toThrow();
    expect(loadSaveData().hasExistingSave).toBe(false);
    expect(() => persistSaveData(createInitialSaveData())).not.toThrow();
    expect(() => clearSaveData()).not.toThrow();

    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => {
          throw new DOMException('Blocked', 'SecurityError');
        },
        setItem: () => {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        },
        removeItem: () => {
          throw new DOMException('Blocked', 'SecurityError');
        },
      },
    });

    expect(() => loadSaveData()).not.toThrow();
    expect(loadSaveData().hasExistingSave).toBe(false);
    expect(() => persistSaveData(createInitialSaveData())).not.toThrow();
    expect(() => clearSaveData()).not.toThrow();
  });

  it('rechaza payloads corruptos, fuera de rango y prototype pollution sin lanzar excepciones', () => {
    const corruptInputs = [
      '',
      '   ',
      '{json-truncado',
      'null',
      '[]',
      '123',
      '"texto"',
      'true',
      '{"__proto__":{"polluted":true},"version":1}',
      '{"constructor":{"prototype":{"polluted":true}},"version":1}',
    ];

    for (const raw of corruptInputs) {
      expect(parseAndValidateSaveJson(raw)).toBeNull();
    }
    expect(({} as { polluted?: unknown }).polluted).toBeUndefined();

    const base = createInitialSaveData();
    expect(validateSaveData({ ...base, creditos: Number.NaN })).toBeNull();
    expect(validateSaveData({ ...base, creditos: Number.POSITIVE_INFINITY })).toBeNull();
    expect(validateSaveData({ ...base, creditos: -1 })).toBeNull();
    expect(validateSaveData({ ...base, planetaActual: 3, planetasDesbloqueados: 1 })).toBeNull();
    expect(validateSaveData({ ...base, rango: 0 })).toBeNull();
    expect(validateSaveData({ ...base, mejoras: { ...base.mejoras, danoCanon: -1 } })).toBeNull();
    expect(
      validateSaveData({ ...base, prestigeNodes: { ...base.prestigeNodes, ecoFlota: 11 } })
    ).toBeNull();
    expect(validateSaveData({ ...base, estadisticas: { ...base.estadisticas, mejorDps: -5 } })).toBeNull();
  });

  it('maneja campos en inglés del prototipo anterior sin lanzar excepciones no capturadas', () => {
    const legacyPrototypeSave = {
      version: 1,
      creditos: 1500,
      planetaActual: 2,
      planetasDesbloqueados: 2,
      objetivosPorPlaneta: { '1': 25, '2': 10, '3': 0, '4': 0 },
      bodega: { units: 3, value: 45 },
      mejoras: {
        cannonDamage: 4,
        fireRate: 2,
        hullShield: 1,
        cargoCapacity: 2,
        supportDrone: 1,
        autoSell: false,
      },
      silencio: false,
      muted: false,
      tiempoJugadoSegundos: 120,
      estadisticas: {
        targetsDestroyed: 35,
        bossesDefeated: 1,
        totalCreditsEarned: 2000,
      },
      fleet: { interceptor: 1, corvette: 0, frigate: 0 },
      overclockLevel: 0,
    };

    const fullEnglishSave = {
      version: 1,
      credits: 900,
      currentPlanet: 2,
      unlockedPlanets: 2,
      planetObjectives: { '1': 25, '2': 5, '3': 0, '4': 0 },
      cargo: { units: 2, value: 30 },
      upgrades: {
        cannonDamage: 2,
        fireRate: 1,
        hullShield: 1,
        cargoCapacity: 1,
        supportDrone: 0,
        autoSell: false,
      },
      muted: true,
      timePlayedSeconds: 90,
      stats: {
        targetsDestroyed: 30,
        bossesDefeated: 1,
        totalCreditsEarned: 1100,
      },
    };

    for (const payload of [legacyPrototypeSave, fullEnglishSave]) {
      const store = new Map<string, string>([[STORAGE_KEY, JSON.stringify(payload)]]);
      vi.stubGlobal('window', {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
      });

      expect(() => loadSaveData()).not.toThrow();
      const loaded = loadSaveData();
      expect(loaded.hasExistingSave).toBe(false);
      expect(loaded.data.version).toBe(2);
    }
  });

  it('exportSaveJson y parseAndValidateSaveJson realizan round-trip fiel', () => {
    const initial = createInitialSaveData();
    initial.creditos = 420;
    initial.nucleos = 3;
    const json = exportSaveJson(initial);
    const parsed = parseAndValidateSaveJson(json);
    expect(parsed).toEqual(initial);
  });
});
