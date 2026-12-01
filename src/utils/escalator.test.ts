import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NEO_TOKYO_ESCALATOR,
  computeEscalatorRideDelta,
  evaluateEscalatorProximity,
} from './escalator';
import {
  NEO_TOKYO_STAIRS,
  NEO_TOKYO_UPPER_ZONES,
  UPPER_FLOOR_Y,
  resolvePlayerMovement3D,
} from './collision3d';

test('escalator remains idle when shopper is far away', () => {
  const farGround = evaluateEscalatorProximity({ x: 0, y: 0, z: 10 });
  assert.equal(farGround.active, false);
  assert.equal(farGround.direction, 'idle');
  assert.equal(farGround.onRamp, false);

  const farUpper = evaluateEscalatorProximity({ x: -12, y: UPPER_FLOOR_Y, z: 4 });
  assert.equal(farUpper.active, false);
  assert.equal(farUpper.direction, 'idle');
});

test('escalator activates UP mode when shopper approaches ground-floor entrance', () => {
  const status = evaluateEscalatorProximity({ x: 12.5, y: 0, z: 0.4 });
  assert.equal(status.active, true);
  assert.equal(status.direction, 'up');
  assert.equal(status.sensorFloor, 'ground');
  assert.equal(status.onRamp, false);
});

test('escalator activates DOWN mode when shopper approaches 2nd-floor entrance', () => {
  const status = evaluateEscalatorProximity({ x: 12.5, y: UPPER_FLOOR_Y, z: -10.4 });
  assert.equal(status.active, true);
  assert.equal(status.direction, 'down');
  assert.equal(status.sensorFloor, 'upper');
  assert.equal(status.onRamp, false);
});

test('escalator conveys shopper smoothly from ground floor to 2nd floor and back down', () => {
  const bounds = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };
  let pos = { x: 12.5, y: 0, z: -1.7 };
  let direction: 'idle' | 'up' | 'down' = 'up';

  // Simulate standing still on escalator while riding up for 4 seconds at 60ms steps
  for (let i = 0; i < 75; i++) {
    const status = evaluateEscalatorProximity(pos, DEFAULT_NEO_TOKYO_ESCALATOR, direction);
    direction = status.direction;
    if (!status.onRamp) break;
    const { dx, dz } = computeEscalatorRideDelta(status, 0.06, DEFAULT_NEO_TOKYO_ESCALATOR);
    const next = resolvePlayerMovement3D({
      ...pos,
      dx,
      dz,
      playerRadius: 0.45,
      bounds,
      colliders: [],
      stairs: NEO_TOKYO_STAIRS,
      upperZones: NEO_TOKYO_UPPER_ZONES,
    });
    pos = { x: next.x, y: next.y, z: next.z };
  }

  assert.equal(pos.y, UPPER_FLOOR_Y);
  assert.ok(pos.z <= -9.5);

  // Standing still at the top landing after arrival must NOT bounce back onto the downward ramp
  const postArrival = evaluateEscalatorProximity(pos, DEFAULT_NEO_TOKYO_ESCALATOR, direction);
  assert.equal(postArrival.onRamp, false);
  const nextTickStill = evaluateEscalatorProximity(pos, DEFAULT_NEO_TOKYO_ESCALATOR, postArrival.direction);
  assert.equal(nextTickStill.onRamp, false);

  // Now ride back down from upper landing
  pos = { x: 12.5, y: UPPER_FLOOR_Y, z: -9.3 };
  direction = 'down';
  for (let i = 0; i < 75; i++) {
    const status = evaluateEscalatorProximity(pos, DEFAULT_NEO_TOKYO_ESCALATOR, direction);
    direction = status.direction;
    if (!status.onRamp) break;
    const { dx, dz } = computeEscalatorRideDelta(status, 0.06, DEFAULT_NEO_TOKYO_ESCALATOR);
    const next = resolvePlayerMovement3D({
      ...pos,
      dx,
      dz,
      playerRadius: 0.45,
      bounds,
      colliders: [],
      stairs: NEO_TOKYO_STAIRS,
      upperZones: NEO_TOKYO_UPPER_ZONES,
    });
    pos = { x: next.x, y: next.y, z: next.z };
  }

  assert.equal(pos.y, 0);
  assert.ok(pos.z >= -1.5);
});
