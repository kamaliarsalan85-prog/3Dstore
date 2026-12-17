import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoreSceneObject } from '../types/domain';
import { findContextualInteractable, hasLineOfSight } from './interaction3d';

test('hasLineOfSight blocks rays passing through tall walls/pillars but ignores low plinths', () => {
  const colliders = [
    { id: 'tall-pillar', x: 0, z: 5, halfW: 0.8, halfD: 0.8, minY: 0, maxY: 4.5 },
    { id: 'low-table', x: -5, z: 5, halfW: 0.8, halfD: 0.8, minY: 0, maxY: 0.8 },
  ];

  // Blocked by tall pillar
  assert.equal(
    hasLineOfSight({ ax: 0, ay: 1.5, az: 8, bx: 0, by: 1.3, bz: 2, colliders }),
    false,
  );

  // Unblocked over low display table
  assert.equal(
    hasLineOfSight({ ax: -5, ay: 1.5, az: 8, bx: -5, by: 1.3, bz: 2, colliders }),
    true,
  );
});

test('findContextualInteractable selects visible nearby product or mirror and ignores occluded ones', () => {
  const objects: StoreSceneObject[] = [
    {
      id: 'obj-mirror-front',
      type: 'mirror',
      labelFa: 'آینه قدی',
      zoneId: 'zone-fitting-room',
      x: 0,
      y: 0,
      z: 3,
      rotationY: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      collidable: false,
      productIds: [],
      mirrorConfig: { enabled: true },
    },
    {
      id: 'obj-rack-occluded',
      type: 'rack',
      labelFa: 'رگال پشت دیوار',
      zoneId: 'zone-casual',
      x: 0,
      y: 0,
      z: 9,
      rotationY: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      collidable: true,
      productIds: ['prod-1'],
    },
  ];

  const colliders = [
    { id: 'wall-divider', x: 0, z: 7, halfW: 2.0, halfD: 0.3, minY: 0, maxY: 4.0 },
  ];

  // Player at (0, 0, 5.2) looking toward -Z (yaw=0): sees mirror at z=3, occluded from rack at z=9 by wall at z=7
  const hitMirror = findContextualInteractable({
    playerX: 0,
    playerY: 0,
    playerZ: 5.2,
    yaw: 0,
    objects,
    colliders,
  });
  assert.equal(hitMirror?.object.id, 'obj-mirror-front');
  assert.equal(hitMirror?.kind, 'mirror');

  // Even turning toward +Z (yaw=PI), rack at z=9 is blocked by wall-divider at z=7
  const blockedRack = findContextualInteractable({
    playerX: 0,
    playerY: 0,
    playerZ: 5.2,
    yaw: Math.PI,
    objects: [objects[1]],
    colliders,
  });
  assert.equal(blockedRack, null);
});
