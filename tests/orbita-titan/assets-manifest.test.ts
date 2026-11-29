import { describe, expect, it } from 'vitest';
import {
  DROP_IMAGE_ASSETS,
  DROP_SPRITE_KEYS,
  ENTITY_IMAGE_ASSETS,
  ENTITY_SPRITE_KEYS,
  FLEET_IMAGE_ASSETS,
  FLEET_SPRITE_KEYS,
  fleetShipSpriteKey,
  MINERAL_ASSET_IDS,
  MINERAL_IMAGE_ASSETS,
  SECTOR_BACKGROUND_KEYS,
  SECTOR_BACKGROUND_SPECS,
  UI_ICON_KEYS,
  UI_ICON_SPECS,
  VFX_ATLAS_KEYS,
  VFX_ATLAS_SPECS,
} from '../../src/features/orbita-titan/phaser/assetKeys';

interface NodeFsLike {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: 'utf8'): string;
  readFileSync(path: URL): Uint8Array;
}

interface ParsedVfxAtlas {
  readonly frames: readonly unknown[];
  readonly meta: {
    readonly image: string;
  };
}

const PUBLIC_ROOT_URL = new URL('../../public/', import.meta.url);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNodeFsLike(value: unknown): value is NodeFsLike {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.existsSync === 'function' && typeof value.readFileSync === 'function';
}

async function loadNodeFs(): Promise<NodeFsLike> {
  const fsSpecifier = 'node:fs';
  const loaded: unknown = await import(/* @vite-ignore */ fsSpecifier);
  if (!isNodeFsLike(loaded)) {
    throw new Error('node:fs runtime module does not expose expected file APIs');
  }
  return loaded;
}

function resolvePublicAssetUrl(relativePath: string): URL {
  const normalized = relativePath.replace(/^\/+/, '');
  return new URL(normalized, PUBLIC_ROOT_URL);
}

function collectCoreAssetPaths(): string[] {
  return [
    ...MINERAL_IMAGE_ASSETS.map((entry) => entry.path),
    ...ENTITY_IMAGE_ASSETS.map((entry) => entry.path),
    ...VFX_ATLAS_SPECS.flatMap((spec) => [spec.pngPath, spec.jsonPath]),
  ];
}

function collectH7AssetPaths(): string[] {
  return [
    ...collectCoreAssetPaths(),
    ...SECTOR_BACKGROUND_SPECS.map((entry) => entry.path),
    ...UI_ICON_SPECS.map((entry) => entry.path),
  ];
}

function collectH8AssetPaths(): string[] {
  return [...collectH7AssetPaths(), ...DROP_IMAGE_ASSETS.map((entry) => entry.path)];
}

const PNG_MAGIC_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

function hasValidPngHeader(fs: NodeFsLike, assetPath: string): boolean {
  const bytes = fs.readFileSync(resolvePublicAssetUrl(assetPath));
  if (bytes.length < PNG_MAGIC_BYTES.length) {
    return false;
  }
  return PNG_MAGIC_BYTES.every((expectedByte, index) => bytes[index] === expectedByte);
}

function findMissingPublicPaths(fs: NodeFsLike, paths: readonly string[]): string[] {
  return paths.filter((assetPath) => !fs.existsSync(resolvePublicAssetUrl(assetPath)));
}

function parseVfxAtlasJson(rawJson: string, jsonPath: string): ParsedVfxAtlas {
  const parsed: unknown = JSON.parse(rawJson);
  if (!isRecord(parsed)) {
    throw new Error(`${jsonPath}: expected root JSON object`);
  }
  if (!Array.isArray(parsed.frames)) {
    throw new Error(`${jsonPath}: expected "frames" to be an array`);
  }
  if (!isRecord(parsed.meta) || typeof parsed.meta.image !== 'string') {
    throw new Error(`${jsonPath}: expected "meta.image" to be a string`);
  }
  return {
    frames: parsed.frames,
    meta: { image: parsed.meta.image },
  };
}

describe('Órbita Titán — Integridad del manifiesto de assets (H3.1–H3.3, H7.3, H8.3, H10.3)', () => {
  it('H3.1–H3.3: declara 16 iconos de mineral, 15 sprites de entidad y 6 atlas VFX (43 archivos únicos en public/)', async () => {
    const fs = await loadNodeFs();

    expect(MINERAL_ASSET_IDS).toHaveLength(16);
    expect(MINERAL_IMAGE_ASSETS).toHaveLength(16);
    expect(ENTITY_SPRITE_KEYS).toHaveLength(15);
    expect(ENTITY_IMAGE_ASSETS).toHaveLength(15);
    expect(VFX_ATLAS_KEYS).toHaveLength(6);
    expect(VFX_ATLAS_SPECS).toHaveLength(6);

    const declaredPaths = collectCoreAssetPaths();

    expect(declaredPaths).toHaveLength(43);
    expect(new Set(declaredPaths).size).toBe(43);
    expect(findMissingPublicPaths(fs, declaredPaths)).toEqual([]);
  });

  it('H3.3: cada JSON de atlas VFX parsea como JSON válido, tiene frames no vacío y meta.image coincide con su PNG', async () => {
    const fs = await loadNodeFs();

    for (const spec of VFX_ATLAS_SPECS) {
      const rawJson = fs.readFileSync(resolvePublicAssetUrl(spec.jsonPath), 'utf8');
      const atlas = parseVfxAtlasJson(rawJson, spec.jsonPath);
      const expectedPngFilename = spec.pngPath.split('/').pop();

      expect(atlas.frames.length, `${spec.jsonPath} frames`).toBeGreaterThan(0);
      expect(atlas.frames.length, `${spec.jsonPath} frameCount`).toBe(spec.frameCount);
      expect(atlas.meta.image, `${spec.jsonPath} meta.image`).toBe(expectedPngFilename);
    }
  });

  it('H7.3: declara 6 fondos de sector y 10 iconos de UI (59 archivos únicos totales en public/)', async () => {
    const fs = await loadNodeFs();

    expect(SECTOR_BACKGROUND_KEYS).toHaveLength(6);
    expect(SECTOR_BACKGROUND_SPECS).toHaveLength(6);
    expect(SECTOR_BACKGROUND_SPECS.map((entry) => entry.key)).toEqual([...SECTOR_BACKGROUND_KEYS]);

    expect(UI_ICON_KEYS).toHaveLength(10);
    expect(UI_ICON_SPECS).toHaveLength(10);
    expect(UI_ICON_SPECS.map((entry) => entry.key)).toEqual([...UI_ICON_KEYS]);

    const declaredPaths = collectH7AssetPaths();

    expect(declaredPaths).toHaveLength(59);
    expect(new Set(declaredPaths).size).toBe(59);
    expect(findMissingPublicPaths(fs, declaredPaths)).toEqual([]);
  });

  it('H8.3: declara 5 sprites de drop de combate alineados con DROP_SPRITE_KEYS (64 archivos únicos totales en public/)', async () => {
    const fs = await loadNodeFs();

    expect(DROP_SPRITE_KEYS).toHaveLength(5);
    expect(DROP_IMAGE_ASSETS).toHaveLength(5);
    expect(DROP_IMAGE_ASSETS.map((entry) => entry.key)).toEqual([...DROP_SPRITE_KEYS]);
    const dropPaths = DROP_IMAGE_ASSETS.map((entry) => entry.path);
    expect(dropPaths).toEqual(DROP_SPRITE_KEYS.map((key) => `assets/sprites/${key}.png`));
    expect(findMissingPublicPaths(fs, dropPaths)).toEqual([]);

    const declaredPaths: string[] = [...collectH7AssetPaths(), ...dropPaths];

    expect(declaredPaths).toHaveLength(64);
    expect(new Set(declaredPaths).size).toBe(64);
    expect(findMissingPublicPaths(fs, declaredPaths)).toEqual([]);
  });

  it('H10.3: declara 4 sprites de flota PNG válidos alineados con FLEET_SPRITE_KEYS (68 archivos únicos totales en public/)', async () => {
    const fs = await loadNodeFs();
    const expectedFleetKeys = [
      'fleet-interceptor',
      'fleet-extractor',
      'fleet-escort',
      'fleet-corvette',
    ];

    expect(FLEET_SPRITE_KEYS).toEqual(expectedFleetKeys);
    expect(FLEET_IMAGE_ASSETS).toHaveLength(4);
    expect(FLEET_IMAGE_ASSETS.map((entry) => entry.key)).toEqual(expectedFleetKeys);

    const fleetPaths = FLEET_IMAGE_ASSETS.map((entry) => entry.path);
    expect(fleetPaths).toEqual(expectedFleetKeys.map((key) => `assets/sprites/${key}.png`));
    expect(findMissingPublicPaths(fs, fleetPaths)).toEqual([]);

    for (const fleetPath of fleetPaths) {
      expect(hasValidPngHeader(fs, fleetPath), `${fleetPath} PNG header`).toBe(true);
    }

    const declaredPaths: string[] = [...collectH8AssetPaths(), ...fleetPaths];

    expect(declaredPaths).toHaveLength(68);
    expect(new Set(declaredPaths).size).toBe(68);
    expect(findMissingPublicPaths(fs, declaredPaths)).toEqual([]);
  });

  it('H10.3: fleetShipSpriteKey() mapea cada tipo de nave y formación al sprite de flota esperado', () => {
    expect(fleetShipSpriteKey('caza')).toBe('fleet-interceptor');
    expect(fleetShipSpriteKey('caza', 'vanguardia')).toBe('fleet-interceptor');
    expect(fleetShipSpriteKey('caza', 'escolta')).toBe('fleet-interceptor');
    expect(fleetShipSpriteKey('caza', 'enjambre')).toBe('fleet-interceptor');

    expect(fleetShipSpriteKey('corbeta')).toBe('fleet-corvette');
    expect(fleetShipSpriteKey('corbeta', 'vanguardia')).toBe('fleet-corvette');
    expect(fleetShipSpriteKey('corbeta', 'escolta')).toBe('fleet-corvette');
    expect(fleetShipSpriteKey('corbeta', 'enjambre')).toBe('fleet-corvette');

    expect(fleetShipSpriteKey('fragata')).toBe('fleet-extractor');
    expect(fleetShipSpriteKey('fragata', 'vanguardia')).toBe('fleet-extractor');
    expect(fleetShipSpriteKey('fragata', 'enjambre')).toBe('fleet-extractor');
    expect(fleetShipSpriteKey('fragata', 'escolta')).toBe('fleet-escort');
  });
});
