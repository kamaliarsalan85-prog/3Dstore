import type { GraphicsQuality } from '../types/domain';
import type { DeviceCategory } from './deviceDetection';

export type LodLevel = 0 | 1 | 2;

export type LodAssetCategory =
  | 'garment'
  | 'mannequin'
  | 'footwear'
  | 'accessory'
  | 'furniture';

export interface LodThresholdsConfig {
  /** Distance above which LOD 0 drops to LOD 1 */
  lod1Enter: number;
  /** Distance below which LOD 1 promotes back to LOD 0 (hysteresis prevents flicker) */
  lod1Exit: number;
  /** Distance above which LOD 1 drops to LOD 2 */
  lod2Enter: number;
  /** Distance below which LOD 2 promotes back to LOD 1 */
  lod2Exit: number;
  /** Effective distance penalty (meters) when object is on a different building story */
  floorPenaltyMeters: number;
  /** Max number of high-detail LOD 0 object builds streamed in a single frame */
  maxStreamsPerFrame: number;
  /** Max cached LOD 0 instances retained simultaneously before evicting oldest faraway objects */
  maxLod0Cache: number;
}

export interface AdaptiveLodProfileInput {
  quality: GraphicsQuality;
  deviceCategory: DeviceCategory;
  isSoftwareGl: boolean;
  category?: LodAssetCategory;
}

/**
 * Computes distance thresholds, hysteresis bands, and streaming budgets calibrated
 * to the 31m x 31m Neo-Tokyo two-story store scale and current device capability.
 */
export function getLodThresholdsConfig(input: AdaptiveLodProfileInput): LodThresholdsConfig {
  const { quality, deviceCategory, isSoftwareGl, category = 'garment' } = input;

  let lod1Base = 5.4;
  let lod2Base = 11.4;
  let hysteresis = 0.9;
  let maxStreamsPerFrame = 2;
  let maxLod0Cache = 18;

  if (deviceCategory === 'mobile' || quality === 'low') {
    lod1Base = 3.8;
    lod2Base = 8.4;
    hysteresis = 0.75;
    maxStreamsPerFrame = 1;
    maxLod0Cache = 12;
  } else if (deviceCategory === 'tablet') {
    lod1Base = 4.6;
    lod2Base = 10.0;
    hysteresis = 0.8;
    maxStreamsPerFrame = 1;
    maxLod0Cache = 14;
  } else if (quality === 'high' && !isSoftwareGl) {
    lod1Base = 6.6;
    lod2Base = 13.8;
    hysteresis = 0.95;
    maxStreamsPerFrame = 3;
    maxLod0Cache = 26;
  } else if (isSoftwareGl) {
    // Keep desktop distances readable on software WebGL while capping per-frame build bursts
    lod1Base = quality === 'high' ? 6.0 : 5.0;
    lod2Base = quality === 'high' ? 12.6 : 10.8;
    maxStreamsPerFrame = 2;
    maxLod0Cache = 18;
  }

  let catScale = 1.0;
  if (category === 'footwear' || category === 'accessory') {
    catScale = 0.86;
  } else if (category === 'furniture') {
    catScale = 1.12;
  } else if (category === 'mannequin') {
    catScale = 1.05;
  }

  const l1 = lod1Base * catScale;
  const l2 = lod2Base * catScale;
  const halfHys = Math.min(0.65, (hysteresis * catScale) * 0.5);

  return {
    lod1Enter: Number((l1 + halfHys).toFixed(2)),
    lod1Exit: Number(Math.max(1.2, l1 - halfHys).toFixed(2)),
    lod2Enter: Number((l2 + halfHys).toFixed(2)),
    lod2Exit: Number(Math.max(l1 + 0.6, l2 - halfHys).toFixed(2)),
    floorPenaltyMeters: 4.2,
    maxStreamsPerFrame,
    maxLod0Cache,
  };
}

/**
 * Computes effective view distance factoring in two-story floor isolation (y = 0 vs y = 4.35m).
 */
export function computeEffectiveLodDistance(params: {
  camX: number;
  camY: number;
  camZ: number;
  objX: number;
  objY: number;
  objZ: number;
  floorPenaltyMeters: number;
}): number {
  const dx = params.camX - params.objX;
  const dy = params.camY - params.objY;
  const dz = params.camZ - params.objZ;
  const baseDist = Math.hypot(dx, dy, dz);
  const differentFloor = Math.abs(dy) > 2.45;
  return differentFloor ? baseDist + params.floorPenaltyMeters : baseDist;
}

/**
 * Resolves the target LOD level using hysteresis so objects near boundaries do not flicker,
 * while prioritizing actively inspected, hovered/contextual, or interaction-area objects at LOD 0.
 */
export function resolveTargetLodLevel(params: {
  currentLevel: LodLevel;
  distance: number;
  thresholds: LodThresholdsConfig;
  isSelected?: boolean;
  isContextualTarget?: boolean;
  inInteractionArea?: boolean;
  forceHighDetail?: boolean;
}): LodLevel {
  if (
    params.forceHighDetail ||
    params.isSelected ||
    params.isContextualTarget ||
    params.inInteractionArea
  ) {
    return 0;
  }

  const { currentLevel, distance, thresholds } = params;

  if (currentLevel === 0) {
    if (distance >= thresholds.lod2Enter) return 2;
    if (distance >= thresholds.lod1Enter) return 1;
    return 0;
  }

  if (currentLevel === 1) {
    if (distance <= thresholds.lod1Exit) return 0;
    if (distance >= thresholds.lod2Enter) return 2;
    return 1;
  }

  // currentLevel === 2
  if (distance <= thresholds.lod1Exit) return 0;
  if (distance <= thresholds.lod2Exit) return 1;
  return 2;
}

export interface LodStreamingCandidate {
  id: string;
  desiredLevel: LodLevel;
  builtLevel0: boolean;
  builtLevel1: boolean;
  inFrustum: boolean;
  isPriority: boolean;
  distance: number;
}

/**
 * Selects up to `maxPerFrame` assets needing lazy LOD 0 / LOD 1 construction,
 * prioritizing interactive/selected assets and nearest visible objects first.
 */
export function selectStreamingUpgradeIds(
  candidates: LodStreamingCandidate[],
  maxPerFrame: number,
): string[] {
  if (maxPerFrame <= 0) return [];
  const pending = candidates.filter(
    (c) =>
      (c.desiredLevel === 0 && !c.builtLevel0) ||
      (c.desiredLevel === 1 && !c.builtLevel1),
  );
  if (pending.length === 0) return [];

  pending.sort((a, b) => {
    if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
    if (a.inFrustum !== b.inFrustum) return a.inFrustum ? -1 : 1;
    if (a.desiredLevel !== b.desiredLevel) return a.desiredLevel - b.desiredLevel;
    return a.distance - b.distance;
  });

  return pending.slice(0, maxPerFrame).map((c) => c.id);
}

export interface LodCacheEntryInfo {
  id: string;
  currentLevel: LodLevel;
  hasBuiltLod0: boolean;
  isPriority: boolean;
  lastUsedAtMs: number;
}

/**
 * Selects cold faraway LOD 0 trees eligible for safe GPU disposal once cache exceeds capacity.
 */
export function selectLod0EvictionIds(
  entries: LodCacheEntryInfo[],
  nowMs: number,
  maxCacheCount: number,
  minIdleMs = 15000,
): string[] {
  const built = entries.filter((e) => e.hasBuiltLod0);
  if (built.length <= maxCacheCount) return [];

  const evictable = built
    .filter(
      (e) =>
        !e.isPriority &&
        e.currentLevel === 2 &&
        nowMs - e.lastUsedAtMs >= minIdleMs,
    )
    .sort((a, b) => a.lastUsedAtMs - b.lastUsedAtMs);

  const excess = built.length - maxCacheCount;
  return evictable.slice(0, excess).map((e) => e.id);
}
