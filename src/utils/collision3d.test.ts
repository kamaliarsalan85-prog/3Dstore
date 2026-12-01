import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEO_TOKYO_STAIRS,
  NEO_TOKYO_UPPER_ZONES,
  UPPER_FLOOR_Y,
  findNearestInteractable,
  resolvePlayerMovement,
  resolvePlayerMovement3D,
} from './collision3d';

test('resolvePlayerMovement blocks penetrating a rack and slides along free axis', () => {
  const bounds = { minX: -12, maxX: 12, minZ: -12, maxZ: 12 };
  const colliders = [{ id: 'rack-1', x: 0, z: -2, halfW: 1, halfD: 0.5 }];

  const res = resolvePlayerMovement({
    x: 0.2,
    z: -1.02,
    dx: 0.2,
    dz: -0.3,
    playerRadius: 0.45,
    bounds,
    colliders,
  });

  assert.equal(res.collided, true);
  assert.equal(res.z, -1.02);
  assert.ok(res.x > 0.2);
});

test('resolvePlayerMovement clamps to room boundaries', () => {
  const res = resolvePlayerMovement({
    x: 11.4,
    z: 0,
    dx: 1.0,
    dz: 0,
    playerRadius: 0.5,
    bounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 },
    colliders: [],
  });
  assert.equal(res.x, 11.5);
});

test('resolvePlayerMovement3D climbs staircase from ground to upper mezzanine and blocks balcony drop-off', () => {
  const bounds = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };

  // Step onto mid-staircase from ground
  const step1 = resolvePlayerMovement3D({
    x: -12.5,
    y: 0,
    z: -1.6,
    dx: 0,
    dz: -1.0,
    playerRadius: 0.45,
    bounds,
    colliders: [],
    stairs: NEO_TOKYO_STAIRS,
    upperZones: NEO_TOKYO_UPPER_ZONES,
  });
  assert.equal(step1.collided, false);
  assert.ok(step1.y > 0.4 && step1.y < UPPER_FLOOR_Y);

  // Near top of stairs lands onto upper floor Y = 4.35
  const stepTop = resolvePlayerMovement3D({
    x: -12.5,
    y: 3.9,
    z: -9.0,
    dx: 0,
    dz: -0.7,
    playerRadius: 0.45,
    bounds,
    colliders: [],
    stairs: NEO_TOKYO_STAIRS,
    upperZones: NEO_TOKYO_UPPER_ZONES,
  });
  assert.equal(stepTop.collided, false);
  assert.equal(stepTop.y, UPPER_FLOOR_Y);

  // Trying to walk off the upper balcony inner edge into open atrium is blocked by balcony guardrail
  const balconyEdge = resolvePlayerMovement3D({
    x: -9.6,
    y: UPPER_FLOOR_Y,
    z: 2.0,
    dx: 0.8,
    dz: 0,
    playerRadius: 0.45,
    bounds,
    colliders: [],
    stairs: NEO_TOKYO_STAIRS,
    upperZones: NEO_TOKYO_UPPER_ZONES,
  });
  assert.equal(balconyEdge.collided, true);
  assert.equal(balconyEdge.x, -9.6);
  assert.equal(balconyEdge.y, UPPER_FLOOR_Y);
});

test('resolvePlayerMovement3D isolates ground colliders from upper-floor colliders', () => {
  const bounds = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };
  const colliders = [
    { id: 'ground-rack', x: -12, z: 4, halfW: 1, halfD: 0.5, minY: 0, maxY: 2.5 },
    { id: 'upper-rack', x: -12, z: -11, halfW: 1, halfD: 0.5, minY: UPPER_FLOOR_Y, maxY: UPPER_FLOOR_Y + 2.5 },
  ];

  // Walking directly over ground-rack position while on upper mezzanine (y=4.35) does not collide
  const upperWalk = resolvePlayerMovement3D({
    x: -12,
    y: UPPER_FLOOR_Y,
    z: 3.0,
    dx: 0,
    dz: 1.0,
    playerRadius: 0.45,
    bounds,
    colliders,
  });
  assert.equal(upperWalk.collided, false);
  assert.equal(upperWalk.z, 4.0);
});

test('findNearestInteractable selects closest object within interaction radius on matching floor', () => {
  const items = [
    { id: 'a', x: 2, y: 0, z: 2, productId: 'p1' },
    { id: 'b', x: 0.5, y: 0, z: 0.5, productId: 'p2' },
    { id: 'upper', x: 0, y: UPPER_FLOOR_Y, z: 0, productId: 'p3' },
  ];
  assert.equal(findNearestInteractable(0, 0, items, 2.5, 0)?.id, 'b');
  assert.equal(findNearestInteractable(0, 0, items, 2.5, UPPER_FLOOR_Y)?.id, 'upper');
  assert.equal(findNearestInteractable(10, 10, items, 2.0, 0), null);
});

test('resolvePlayerMovement3D supports right escalator ascent and right mezzanine cutout guardrails', () => {
  const bounds = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };

  // Mid-escalator on right wing rises smoothly
  const onEscalator = resolvePlayerMovement3D({
    x: 12.5,
    y: 0,
    z: -1.6,
    dx: 0,
    dz: -1.2,
    playerRadius: 0.45,
    bounds,
    colliders: [],
    stairs: NEO_TOKYO_STAIRS,
    upperZones: NEO_TOKYO_UPPER_ZONES,
  });
  assert.equal(onEscalator.collided, false);
  assert.ok(onEscalator.y > 0.5 && onEscalator.y < UPPER_FLOOR_Y);

  // Walking off the right inner corridor into the escalator shaft is blocked by the guardrail
  const cutoutGuard = resolvePlayerMovement3D({
    x: 10.6,
    y: UPPER_FLOOR_Y,
    z: -5.0,
    dx: 1.0,
    dz: 0,
    playerRadius: 0.45,
    bounds,
    colliders: [],
    stairs: NEO_TOKYO_STAIRS,
    upperZones: NEO_TOKYO_UPPER_ZONES,
  });
  assert.equal(cutoutGuard.collided, true);
  assert.equal(cutoutGuard.x, 10.6);

  // Walking along the upper right VIP wing (z > -1.15) works freely at y = 4.35
  const rightVipWalk = resolvePlayerMovement3D({
    x: 12.0,
    y: UPPER_FLOOR_Y,
    z: 3.0,
    dx: 0,
    dz: 1.5,
    playerRadius: 0.45,
    bounds,
    colliders: [],
    stairs: NEO_TOKYO_STAIRS,
    upperZones: NEO_TOKYO_UPPER_ZONES,
  });
  assert.equal(rightVipWalk.collided, false);
  assert.equal(rightVipWalk.y, UPPER_FLOOR_Y);
  assert.equal(rightVipWalk.z, 4.5);
});

test('resolvePlayerMovement3D walks smoothly all the way up left stairs and right escalator with under-stair colliders present', () => {
  const bounds = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };
  const colliders = [
    { id: 'under-stair-recess', x: -12.5, z: -8.1, halfW: 1.15, halfD: 1.6, minY: 0, maxY: 1.45 },
    { id: 'under-escalator-recess', x: 12.5, z: -8.1, halfW: 1.15, halfD: 1.6, minY: 0, maxY: 1.45 },
  ];

  // Walk full staircase from z = -1.0 (ground) all the way to z = -11.5 (upper gallery)
  let x = -12.5;
  let y = 0;
  let z = -1.0;
  for (let i = 0; i < 42; i++) {
    const res = resolvePlayerMovement3D({
      x,
      y,
      z,
      dx: 0,
      dz: -0.25,
      playerRadius: 0.45,
      bounds,
      colliders,
      stairs: NEO_TOKYO_STAIRS,
      upperZones: NEO_TOKYO_UPPER_ZONES,
    });
    assert.equal(res.collided, false, `Unexpected stair block at z=${z}, y=${y}`);
    x = res.x;
    y = res.y;
    z = res.z;
  }
  assert.equal(z, -11.5);
  assert.equal(y, UPPER_FLOOR_Y);

  // Walk full escalator ramp from z = -1.0 to z = -11.5
  x = 12.5;
  y = 0;
  z = -1.0;
  for (let i = 0; i < 42; i++) {
    const res = resolvePlayerMovement3D({
      x,
      y,
      z,
      dx: 0,
      dz: -0.25,
      playerRadius: 0.45,
      bounds,
      colliders,
      stairs: NEO_TOKYO_STAIRS,
      upperZones: NEO_TOKYO_UPPER_ZONES,
    });
    assert.equal(res.collided, false, `Unexpected escalator block at z=${z}, y=${y}`);
    x = res.x;
    y = res.y;
    z = res.z;
  }
  assert.equal(z, -11.5);
  assert.equal(y, UPPER_FLOOR_Y);
});

test('2nd-floor corners and every balcony/stairwell/escalator guardrail edge stay strictly bounded on solid slabs', () => {
  const bounds = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };
  const rampSideColliders = [-13.52, -11.46, 11.46, 13.54].map((rx, idx) => ({
    id: `ramp-balustrade-${idx}`,
    x: rx,
    z: -5.5,
    halfW: 0.06,
    halfD: 4.0,
    minY: 0,
    maxY: UPPER_FLOOR_Y + 1.2,
  }));

  // 1. Both rear 2nd-floor corners (-13.5, -12.0) and (+13.5, -12.0) are walkable on the extended rear slab
  for (const cx of [-13.5, 13.5]) {
    const cornerWalk = resolvePlayerMovement3D({
      x: cx,
      y: UPPER_FLOOR_Y,
      z: -12.0,
      dx: 0,
      dz: -0.5,
      playerRadius: 0.45,
      bounds,
      colliders: rampSideColliders,
    });
    assert.equal(cornerWalk.collided, false);
    assert.equal(cornerWalk.y, UPPER_FLOOR_Y);
  }

  // 2. Every open edge / guardrail on the 2nd floor blocks walking past the railing into empty space
  const blockedMoves: Array<{ label: string; x: number; z: number; dx: number; dz: number }> = [
    { label: 'rear-bridge-center-atrium', x: 0, z: -9.95, dx: 0, dz: 0.6 },
    { label: 'rear-left-outer-stair-edge', x: -14.0, z: -9.95, dx: 0, dz: 0.6 },
    { label: 'rear-right-outer-escalator-edge', x: 14.0, z: -9.95, dx: 0, dz: 0.6 },
    { label: 'front-left-balcony-edge', x: -12.0, z: 10.45, dx: 0, dz: 0.6 },
    { label: 'front-right-balcony-edge', x: 12.0, z: 10.45, dx: 0, dz: 0.6 },
    { label: 'front-left-stairwell-cutout', x: -12.5, z: -0.75, dx: 0, dz: -0.6 },
    { label: 'front-left-outer-pocket', x: -14.0, z: -0.75, dx: 0, dz: -0.6 },
    { label: 'front-right-escalator-cutout', x: 12.5, z: -0.75, dx: 0, dz: -0.6 },
    { label: 'front-right-outer-pocket', x: 14.0, z: -0.75, dx: 0, dz: -0.6 },
    { label: 'left-corridor-into-stairwell', x: -10.9, z: -5.0, dx: -0.6, dz: 0 },
    { label: 'right-corridor-into-escalator', x: 10.9, z: -5.0, dx: 0.6, dz: 0 },
    { label: 'right-corridor-into-atrium', x: 9.6, z: -5.0, dx: -0.6, dz: 0 },
  ];

  for (const m of blockedMoves) {
    const res = resolvePlayerMovement3D({
      x: m.x,
      y: UPPER_FLOOR_Y,
      z: m.z,
      dx: m.dx,
      dz: m.dz,
      playerRadius: 0.45,
      bounds,
      colliders: rampSideColliders,
    });
    assert.equal(res.collided, true, `Expected guardrail block at ${m.label}`);
    assert.equal(res.y, UPPER_FLOOR_Y);
  }

  // 3. Ground shopper cannot clip sideways through stair glass balustrade mid-flight
  const sidewaysStairHop = resolvePlayerMovement3D({
    x: -14.02,
    y: 0,
    z: -5.0,
    dx: 0.6,
    dz: 0,
    playerRadius: 0.45,
    bounds,
    colliders: rampSideColliders,
  });
  assert.equal(sidewaysStairHop.collided, true);
  assert.equal(sidewaysStairHop.y, 0);
});
