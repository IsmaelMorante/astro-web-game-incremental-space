import type { FleetFormation, FleetShipKey, MineralId, PlanetId } from '../game/types';

export interface ImageAssetEntry {
  readonly key: string;
  readonly path: string;
}

export interface VfxAtlasSpec {
  readonly key: VfxAtlasKey;
  readonly pngPath: string;
  readonly jsonPath: string;
  readonly frameCount: number;
  readonly frameRate: number;
  readonly repeat: number;
}

export const MINERAL_ASSET_IDS = [
  'hierro',
  'silicio',
  'titanio',
  'cristal',
  'ferroNucleo',
  'cobaltoPuro',
  'plasmaSolido',
  'isotopoSolar',
  'gravitonita',
  'cristalCrono',
  'corazonTitan',
  'reliquiaCobalto',
  'arcoEtereo',
  'coronaEstelar',
  'nucleoAbisal',
  'singularidad',
] as const satisfies readonly MineralId[];

export const ENTITY_SPRITE_KEYS = [
  'station-t1',
  'station-t2',
  'station-t3',
  'station-t4',
  'station-t5',
  'drone-support',
  'asteroid-small',
  'asteroid-large',
  'enemy-scout',
  'enemy-interceptor',
  'enemy-elite',
  'convoy-dorado',
  'overload-node',
  'boss-titan',
  'boss-weakpoint',
] as const;

export type EntitySpriteKey = (typeof ENTITY_SPRITE_KEYS)[number];

export const VFX_ATLAS_KEYS = [
  'vfx-allied-laser-bolt',
  'vfx-enemy-plasma-shot',
  'vfx-reactor-explosion',
  'vfx-deflector-implosion',
  'vfx-ion-zap-hit',
  'vfx-loot-collect-burst',
] as const;

export type VfxAtlasKey = (typeof VFX_ATLAS_KEYS)[number];

export function mineralTextureKey(id: MineralId): `mineral-${MineralId}` {
  return `mineral-${id}`;
}

export const MINERAL_IMAGE_ASSETS: readonly ImageAssetEntry[] = MINERAL_ASSET_IDS.map((id) => ({
  key: mineralTextureKey(id),
  path: `assets/ui/minerales/${id}.png`,
}));

export const ENTITY_IMAGE_ASSETS: readonly ImageAssetEntry[] = ENTITY_SPRITE_KEYS.map((key) => ({
  key,
  path: `assets/sprites/${key}.png`,
}));

export const DROP_SPRITE_KEYS = [
  'drop-credit',
  'drop-xp',
  'drop-heal',
  'drop-mineral-rare',
  'drop-nova',
] as const;

export type DropSpriteKey = (typeof DROP_SPRITE_KEYS)[number];

export const DROP_IMAGE_ASSETS: readonly ImageAssetEntry[] = DROP_SPRITE_KEYS.map((key) => ({
  key,
  path: `assets/sprites/${key}.png`,
}));

export const FLEET_SPRITE_KEYS = [
  'fleet-interceptor',
  'fleet-extractor',
  'fleet-escort',
  'fleet-corvette',
] as const;

export type FleetSpriteKey = (typeof FLEET_SPRITE_KEYS)[number];

export const FLEET_IMAGE_ASSETS: readonly ImageAssetEntry[] = FLEET_SPRITE_KEYS.map((key) => ({
  key,
  path: `assets/sprites/${key}.png`,
}));

export function fleetShipSpriteKey(
  shipKey: FleetShipKey,
  formation?: FleetFormation
): FleetSpriteKey {
  if (shipKey === 'caza') return 'fleet-interceptor';
  if (shipKey === 'corbeta') return 'fleet-corvette';
  return formation === 'escolta' ? 'fleet-escort' : 'fleet-extractor';
}

function vfxSpec(
  key: VfxAtlasKey,
  frameCount: number,
  frameRate: number,
  repeat: number
): VfxAtlasSpec {
  return {
    key,
    pngPath: `assets/vfx/${key}.png`,
    jsonPath: `assets/vfx/${key}.json`,
    frameCount,
    frameRate,
    repeat,
  };
}

export const VFX_ATLAS_SPECS: readonly VfxAtlasSpec[] = [
  vfxSpec('vfx-allied-laser-bolt', 15, 30, -1),
  vfxSpec('vfx-enemy-plasma-shot', 24, 30, -1),
  vfxSpec('vfx-reactor-explosion', 52, 30, 0),
  vfxSpec('vfx-deflector-implosion', 51, 30, 0),
  vfxSpec('vfx-ion-zap-hit', 28, 30, 0),
  vfxSpec('vfx-loot-collect-burst', 42, 30, 0),
];

export const SECTOR_BACKGROUND_KEYS = [
  'bg-sector-1',
  'bg-sector-2',
  'bg-sector-3',
  'bg-sector-4',
  'bg-sector-5',
  'bg-sector-6',
] as const;

export type SectorBackgroundKey = (typeof SECTOR_BACKGROUND_KEYS)[number];

export function sectorBackgroundKey(planetId: PlanetId): SectorBackgroundKey {
  return `bg-sector-${planetId}`;
}

export const SECTOR_BACKGROUND_SPECS: readonly ImageAssetEntry[] = ([1, 2, 3, 4, 5, 6] as const).map(
  (planetId) => ({
    key: sectorBackgroundKey(planetId),
    path: `assets/backgrounds/sector-${planetId}.png`,
  })
);

export const UI_ICON_KEYS = [
  'icon-credits',
  'icon-deflector',
  'icon-nova',
  'icon-fleet-vanguardia',
  'icon-fleet-escolta',
  'icon-fleet-enjambre',
  'icon-lock',
  'icon-unlock',
  'icon-pin',
  'icon-boss',
] as const;

export type UiIconKey = (typeof UI_ICON_KEYS)[number];

export function fleetFormationIconKey(formation: FleetFormation): UiIconKey {
  return `icon-fleet-${formation}`;
}

export const UI_ICON_SPECS: readonly ImageAssetEntry[] = UI_ICON_KEYS.map((key) => ({
  key,
  path: `assets/ui/icons/${key}.png`,
}));
