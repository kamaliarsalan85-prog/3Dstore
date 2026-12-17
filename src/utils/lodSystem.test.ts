import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEffectiveLodDistance,
  getLodThresholdsConfig,
  resolveTargetLodLevel,
  selectLod0EvictionIds,
  selectStreamingUpgradeIds,
} from './lodSystem';

test('getLodThresholdsConfig adapts ranges and streaming budgets across desktop high and mobile low', () => {
  const desktopHigh = getLodThresholdsConfig({
    quality: 'high',
    deviceCategory: 'desktop',
    isSoftwareGl: false,
    category: 'garment',
  });
  const mobileLow = getLodThresholdsConfig({
    quality: 'low',
    deviceCategory: 'mobile',
    isSoftwareGl: false,
    category: 'garment',
  });

  assert.ok(desktopHigh.lod1Enter > mobileLow.lod1Enter);
  assert.ok(desktopHigh.lod2Enter > mobileLow.lod2Enter);
  assert.ok(desktopHigh.maxStreamsPerFrame >= mobileLow.maxStreamsPerFrame);
  assert.ok(desktopHigh.lod1Enter > desktopHigh.lod1Exit);
  assert.ok(desktopHigh.lod2Enter > desktopHigh.lod2Exit);
});

test('resolveTargetLodLevel applies hysteresis cleanly without flickering on threshold boundaries', () => {
  const thresholds = getLodThresholdsConfig({
    quality: 'medium',
    deviceCategory: 'desktop',
    isSoftwareGl: false,
  });

  const boundaryDist = (thresholds.lod1Exit + thresholds.lod1Enter) / 2;
  // Staying at LOD 0 around exact boundary stays 0
  assert.equal(
    resolveTargetLodLevel({ currentLevel: 0, distance: boundaryDist, thresholds }),
    0,
  );
  // Staying at LOD 1 around exact boundary stays 1
  assert.equal(
    resolveTargetLodLevel({ currentLevel: 1, distance: boundaryDist, thresholds }),
    1,
  );

  // Moving firmly past lod1Enter drops to LOD 1, and only returns below lod1Exit
  assert.equal(
    resolveTargetLodLevel({ currentLevel: 0, distance: thresholds.lod1Enter + 0.1, thresholds }),
    1,
  );
  assert.equal(
    resolveTargetLodLevel({ currentLevel: 1, distance: thresholds.lod1Exit - 0.1, thresholds }),
    0,
  );
});

test('resolveTargetLodLevel pins selected, contextual target, and interaction area objects to LOD 0', () => {
  const thresholds = getLodThresholdsConfig({
    quality: 'low',
    deviceCategory: 'mobile',
    isSoftwareGl: true,
  });

  assert.equal(
    resolveTargetLodLevel({
      currentLevel: 2,
      distance: 18,
      thresholds,
      isSelected: true,
    }),
    0,
  );
  assert.equal(
    resolveTargetLodLevel({
      currentLevel: 2,
      distance: 14,
      thresholds,
      isContextualTarget: true,
    }),
    0,
  );
  assert.equal(
    resolveTargetLodLevel({
      currentLevel: 1,
      distance: 10,
      thresholds,
      inInteractionArea: true,
    }),
    0,
  );
});

test('computeEffectiveLodDistance penalizes objects on a different story floor', () => {
  const sameFloor = computeEffectiveLodDistance({
    camX: 0,
    camY: 1.6,
    camZ: 0,
    objX: 0,
    objY: 0,
    objZ: 5,
    floorPenaltyMeters: 4.2,
  });
  const otherFloor = computeEffectiveLodDistance({
    camX: 0,
    camY: 1.6,
    camZ: 0,
    objX: 0,
    objY: 4.35,
    objZ: 5,
    floorPenaltyMeters: 4.2,
  });
  assert.ok(otherFloor - sameFloor > 4.0);
});

test('selectStreamingUpgradeIds caps per-frame builds and prioritizes pinned & visible nearest items', () => {
  const picked = selectStreamingUpgradeIds(
    [
      { id: 'far-hidden', desiredLevel: 0, builtLevel0: false, builtLevel1: true, inFrustum: false, isPriority: false, distance: 4.0 },
      { id: 'near-vis', desiredLevel: 0, builtLevel0: false, builtLevel1: true, inFrustum: true, isPriority: false, distance: 3.1 },
      { id: 'pinned', desiredLevel: 0, builtLevel0: false, builtLevel1: false, inFrustum: true, isPriority: true, distance: 5.5 },
      { id: 'already', desiredLevel: 0, builtLevel0: true, builtLevel1: true, inFrustum: true, isPriority: false, distance: 1.0 },
    ],
    2,
  );
  assert.deepEqual(picked, ['pinned', 'near-vis']);
});

test('selectLod0EvictionIds safely evicts only cold faraway non-priority assets above cache limit', () => {
  const evict = selectLod0EvictionIds(
    [
      { id: 'active-0', currentLevel: 0, hasBuiltLod0: true, isPriority: false, lastUsedAtMs: 1000 },
      { id: 'pinned-2', currentLevel: 2, hasBuiltLod0: true, isPriority: true, lastUsedAtMs: 1000 },
      { id: 'fresh-2', currentLevel: 2, hasBuiltLod0: true, isPriority: false, lastUsedAtMs: 25000 },
      { id: 'cold-old', currentLevel: 2, hasBuiltLod0: true, isPriority: false, lastUsedAtMs: 2000 },
    ],
    30000,
    3,
    15000,
  );
  assert.deepEqual(evict, ['cold-old']);
});
