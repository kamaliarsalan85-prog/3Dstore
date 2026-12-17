import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialLocomotionState,
  lerpAngle,
  normalizeAngle,
  resolveThirdPersonCameraPosition,
  stepPlayerLocomotion,
} from './movementController';

const BOUNDS = { minX: -14.6, maxX: 14.6, minZ: -14.6, maxZ: 14.6 };

test('normalizeAngle wraps angles cleanly into [-PI, PI]', () => {
  assert.ok(Math.abs(normalizeAngle(Math.PI * 3) - Math.PI) < 1e-6);
  assert.ok(Math.abs(normalizeAngle(-Math.PI * 3) + Math.PI) < 1e-6);
  assert.ok(Math.abs(lerpAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5) - Math.PI) < 0.05);
});

test('stepPlayerLocomotion accelerates smoothly, detects walk/run/stop & footsteps', () => {
  let state = createInitialLocomotionState(0, 0, 10, 0);

  // Start walking forward (yaw=0 -> forward is -Z)
  let sawStep = false;
  for (let i = 0; i < 20; i++) {
    const res = stepPlayerLocomotion({
      state,
      moveForward: 1,
      moveStrafe: 0,
      isRunning: false,
      yawDelta: 0,
      cameraMode: 'first_person',
      dt: 0.03,
      bounds: BOUNDS,
      colliders: [],
    });
    state = res.state;
    if (res.didStep) sawStep = true;
    if (i === 0) {
      assert.equal(state.animState, 'start_walk');
    }
  }
  assert.equal(state.animState, 'walk');
  assert.ok(state.z < 9.0, 'Should move along -Z');
  assert.ok(state.speed > 3.5 && state.speed <= 4.1);
  assert.ok(sawStep, 'Should emit footstep event during walking');

  // Shift to running
  for (let i = 0; i < 25; i++) {
    state = stepPlayerLocomotion({
      state,
      moveForward: 1,
      moveStrafe: 0,
      isRunning: true,
      yawDelta: 0,
      cameraMode: 'third_person',
      dt: 0.03,
      bounds: BOUNDS,
      colliders: [],
    }).state;
  }
  assert.equal(state.animState, 'run');
  assert.ok(state.speed > 5.5);

  // Release input -> smooth deceleration through stop -> idle
  let sawStop = false;
  for (let i = 0; i < 40; i++) {
    state = stepPlayerLocomotion({
      state,
      moveForward: 0,
      moveStrafe: 0,
      isRunning: false,
      yawDelta: 0,
      cameraMode: 'third_person',
      dt: 0.03,
      bounds: BOUNDS,
      colliders: [],
    }).state;
    if (state.animState === 'stop') sawStop = true;
  }
  assert.ok(sawStop, 'Should transition through stop state when braking');
  assert.equal(state.animState, 'idle');
  assert.equal(state.speed, 0);
});

test('third-person avatarYaw aligns smoothly with strafe movement direction', () => {
  let state = createInitialLocomotionState(0, 0, 8, 0);
  // Strafe right (+X) while camera looks north (yaw=0)
  for (let i = 0; i < 25; i++) {
    state = stepPlayerLocomotion({
      state,
      moveForward: 0,
      moveStrafe: 1,
      isRunning: false,
      yawDelta: 0,
      cameraMode: 'third_person',
      dt: 0.03,
      bounds: BOUNDS,
      colliders: [],
    }).state;
  }
  // Forward convention (-sin(yaw), -cos(yaw)): facing +X corresponds to yaw = -PI/2
  assert.ok(
    Math.abs(normalizeAngle(state.avatarYaw - -Math.PI / 2)) < 0.25,
    `Expected avatarYaw near -PI/2, got ${state.avatarYaw}`,
  );
});

test('resolveThirdPersonCameraPosition pulls forward when obstructed by column or wall', () => {
  // Player at (0, 0, 13.5) facing -Z (yaw=0), so 3.15m behind would be z=16.65 (outside maxZ=14.6)
  const nearBackWall = resolveThirdPersonCameraPosition({
    playerX: 0,
    playerY: 0,
    playerZ: 13.5,
    yaw: 0,
    pitch: 0,
    bounds: BOUNDS,
    colliders: [],
  });
  assert.ok(nearBackWall.z <= BOUNDS.maxZ - 0.3, `Camera z ${nearBackWall.z} must stay inside wall`);

  // Solid pillar right behind player at (0, z=2.0) when player is at (0, z=0.4) looking -Z (yaw=0)
  const nearColumn = resolveThirdPersonCameraPosition({
    playerX: 0,
    playerY: 0,
    playerZ: 0.4,
    yaw: 0,
    pitch: 0,
    bounds: BOUNDS,
    colliders: [{ id: 'col', x: 0, z: 2.0, halfW: 0.6, halfD: 0.6, minY: 0, maxY: 6 }],
  });
  assert.ok(nearColumn.z < 1.6, `Camera should stop in front of column (got z=${nearColumn.z})`);
});
