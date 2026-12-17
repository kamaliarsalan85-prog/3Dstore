import type { AvatarAnimState } from '../types/domain';
import {
  NEO_TOKYO_STAIRS,
  NEO_TOKYO_UPPER_ZONES,
  resolvePlayerMovement3D,
  type ColliderBox,
  type RoomBounds,
  type StairRamp,
  type WalkableZone,
} from './collision3d';

export interface PlayerLocomotionState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  speed: number;
  /** Camera look yaw (radians) */
  yaw: number;
  /** Pitch angle (radians) */
  pitch: number;
  /** Character body facing yaw (radians); smoothed toward travel direction in 3rd-person */
  avatarYaw: number;
  animState: AvatarAnimState;
  stateTimer: number;
  stepPhase: number;
  lastStepHalfCycle: number;
  waveTimer: number;
  turnGraceTimer: number;
}

export interface LocomotionStepInput {
  state: PlayerLocomotionState;
  moveForward: number;
  moveStrafe: number;
  isRunning: boolean;
  yawDelta: number;
  cameraMode: 'first_person' | 'third_person';
  dt: number;
  bounds: RoomBounds;
  colliders: ColliderBox[];
  stairs?: StairRamp[];
  upperZones?: WalkableZone[];
  extraDx?: number;
  extraDz?: number;
  inspecting?: boolean;
}

export interface LocomotionStepResult {
  state: PlayerLocomotionState;
  collided: boolean;
  didStep: boolean;
  isMoving: boolean;
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * Math.max(0, Math.min(1, alpha)));
}

export function toNetworkAnimState(anim: AvatarAnimState): 'idle' | 'walk' | 'run' | 'inspect' {
  if (anim === 'run' || anim === 'start_run') return 'run';
  if (anim === 'walk' || anim === 'start_walk' || anim === 'turn' || anim === 'stop') return 'walk';
  if (anim === 'inspect' || anim === 'wave') return 'inspect';
  return 'idle';
}

export function createInitialLocomotionState(x: number, y: number, z: number, yaw: number): PlayerLocomotionState {
  return {
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    speed: 0,
    yaw,
    pitch: 0.06,
    avatarYaw: yaw,
    animState: 'idle',
    stateTimer: 0,
    stepPhase: 0,
    lastStepHalfCycle: 0,
    waveTimer: 0,
    turnGraceTimer: 0,
  };
}

/**
 * Pure frame-rate-independent human locomotion & animation state solver.
 * Handles acceleration, inertia braking, smooth 3rd-person velocity-aligned turning,
 * start/walk/run/turn/stop/wave transitions, and step cadence events for audio.
 */
export function stepPlayerLocomotion(input: LocomotionStepInput): LocomotionStepResult {
  const {
    state,
    moveForward,
    moveStrafe,
    isRunning,
    yawDelta,
    cameraMode,
    dt,
    bounds,
    colliders,
    stairs = NEO_TOKYO_STAIRS,
    upperZones = NEO_TOKYO_UPPER_ZONES,
    extraDx = 0,
    extraDz = 0,
    inspecting = false,
  } = input;

  const safeDt = Math.min(0.08, Math.max(0.001, dt));
  const next: PlayerLocomotionState = { ...state };
  next.yaw = normalizeAngle(next.yaw + yawDelta);

  const forwardX = -Math.sin(next.yaw);
  const forwardZ = -Math.cos(next.yaw);
  const rightX = Math.cos(next.yaw);
  const rightZ = -Math.sin(next.yaw);

  const mag = Math.hypot(moveForward, moveStrafe);
  const hasMoveInput = mag > 0.02;
  const maxSpeed = isRunning ? 6.55 : 4.05;

  let targetVx = 0;
  let targetVz = 0;
  if (hasMoveInput) {
    const normF = moveForward / Math.max(1, mag);
    const normS = moveStrafe / Math.max(1, mag);
    const clampedMag = Math.min(1, mag);
    targetVx = (forwardX * normF + rightX * normS) * maxSpeed * clampedMag;
    targetVz = (forwardZ * normF + rightZ * normS) * maxSpeed * clampedMag;
  }

  // Smooth exponential acceleration & human braking deceleration
  const accelRate = hasMoveInput ? 14.5 : 12.0;
  const velBlend = 1 - Math.exp(-accelRate * safeDt);
  next.vx = state.vx + (targetVx - state.vx) * velBlend;
  next.vz = state.vz + (targetVz - state.vz) * velBlend;

  if (!hasMoveInput && Math.hypot(next.vx, next.vz) < 0.04) {
    next.vx = 0;
    next.vz = 0;
  }

  next.speed = Math.hypot(next.vx, next.vz);

  const dx = next.vx * safeDt + extraDx;
  const dz = next.vz * safeDt + extraDz;

  let collided = false;
  if (Math.abs(dx) > 1e-6 || Math.abs(dz) > 1e-6) {
    const resolved = resolvePlayerMovement3D({
      x: state.x,
      y: state.y,
      z: state.z,
      dx,
      dz,
      playerRadius: 0.45,
      bounds,
      colliders,
      stairs,
      upperZones,
    });
    next.x = resolved.x;
    next.y = resolved.y;
    next.z = resolved.z;
    collided = resolved.collided;

    // Damp velocity along blocked axis when pressed into walls/racks
    if (collided) {
      const actualVx = (resolved.x - state.x - extraDx) / safeDt;
      const actualVz = (resolved.z - state.z - extraDz) / safeDt;
      next.vx = next.vx * 0.4 + actualVx * 0.6;
      next.vz = next.vz * 0.4 + actualVz * 0.6;
      next.speed = Math.hypot(next.vx, next.vz);
    }
  }

  // Smooth character body facing:
  // - In first-person, align body smoothly with camera yaw so mirror reflections face where you look
  // - In third-person, align smoothly with movement vector when moving, or allow gentle look-turn
  const turnBlend = 1 - Math.exp(-10.5 * safeDt);
  if (cameraMode === 'first_person') {
    next.avatarYaw = lerpAngle(state.avatarYaw, next.yaw, 1 - Math.exp(-16 * safeDt));
  } else if (next.speed > 0.35) {
    // Player forward convention: forwardVec = (-sin(yaw), 0, -cos(yaw)) => yaw = atan2(-vx, -vz)
    const moveYaw = Math.atan2(-next.vx, -next.vz);
    next.avatarYaw = lerpAngle(state.avatarYaw, moveYaw, turnBlend);
  } else if (Math.abs(yawDelta) > 0.002) {
    next.avatarYaw = lerpAngle(state.avatarYaw, next.yaw, turnBlend);
  }

  // Timers & animation state machine
  next.waveTimer = Math.max(0, state.waveTimer - safeDt);
  const yawDiff = Math.abs(normalizeAngle(next.yaw - state.avatarYaw));
  if (Math.abs(yawDelta) > 0.004 || yawDiff > 0.14) {
    next.turnGraceTimer = 0.18;
  } else {
    next.turnGraceTimer = Math.max(0, state.turnGraceTimer - safeDt);
  }

  const prevAnim = state.animState;
  let nextAnim: AvatarAnimState = 'idle';

  if (next.waveTimer > 0 && next.speed < 0.6) {
    nextAnim = 'wave';
  } else if (next.speed > 4.6) {
    nextAnim = prevAnim === 'walk' || prevAnim === 'start_walk' || prevAnim === 'idle' ? 'start_run' : 'run';
    if (prevAnim === 'start_run' && state.stateTimer > 0.16) {
      nextAnim = 'run';
    }
  } else if (next.speed > 0.25) {
    if (prevAnim === 'idle' || prevAnim === 'stop' || prevAnim === 'turn' || prevAnim === 'inspect') {
      nextAnim = 'start_walk';
    } else if (prevAnim === 'start_walk' && state.stateTimer < 0.18) {
      nextAnim = 'start_walk';
    } else {
      nextAnim = 'walk';
    }
  } else if (prevAnim === 'walk' || prevAnim === 'run' || prevAnim === 'start_walk' || prevAnim === 'start_run') {
    nextAnim = 'stop';
  } else if (prevAnim === 'stop' && state.stateTimer < 0.22) {
    nextAnim = 'stop';
  } else if (inspecting) {
    nextAnim = 'inspect';
  } else if (next.turnGraceTimer > 0) {
    nextAnim = 'turn';
  } else {
    nextAnim = 'idle';
  }

  next.animState = nextAnim;
  next.stateTimer = nextAnim === prevAnim ? state.stateTimer + safeDt : 0;

  // Step cadence tracking for realistic footsteps synced to gait speed
  let didStep = false;
  if (next.speed > 0.45 && (nextAnim === 'walk' || nextAnim === 'run' || nextAnim === 'start_walk' || nextAnim === 'start_run')) {
    const strideFreq = next.speed > 4.6 ? 10.5 : 6.4;
    next.stepPhase = state.stepPhase + safeDt * strideFreq;
    const halfCycle = Math.floor(next.stepPhase / Math.PI);
    if (halfCycle > state.lastStepHalfCycle) {
      didStep = true;
      next.lastStepHalfCycle = halfCycle;
    }
  }

  return {
    state: next,
    collided,
    didStep,
    isMoving: next.speed > 0.2,
  };
}

export interface ThirdPersonCameraInput {
  playerX: number;
  playerY: number;
  playerZ: number;
  yaw: number;
  pitch: number;
  desiredDistance?: number;
  bounds: RoomBounds;
  colliders: ColliderBox[];
}

/**
 * Computes an occlusion-safe 3rd-person camera world position so the camera
 * glides inward instead of clipping inside walls, columns, racks, or stairs.
 */
export function resolveThirdPersonCameraPosition(input: ThirdPersonCameraInput): {
  x: number;
  y: number;
  z: number;
} {
  const {
    playerX,
    playerY,
    playerZ,
    yaw,
    pitch,
    desiredDistance = 3.15,
    bounds,
    colliders,
  } = input;

  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const pivotY = playerY + 1.48;
  const targetCamY = playerY + 2.15 - pitch * 1.15;

  const steps = 12;
  let safeT = 1.0;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const d = desiredDistance * t;
    const sx = playerX - forwardX * d;
    const sz = playerZ - forwardZ * d;
    const sy = pivotY + (targetCamY - pivotY) * t;

    // Room wall margin check
    if (
      sx < bounds.minX + 0.35 ||
      sx > bounds.maxX - 0.35 ||
      sz < bounds.minZ + 0.35 ||
      sz > bounds.maxZ - 0.35
    ) {
      safeT = Math.max(0.28, (i - 1) / steps);
      break;
    }

    // Solid interior collider check (with 0.25m camera sphere radius)
    let hitCollider = false;
    for (const box of colliders) {
      const minY = box.minY ?? -1;
      const maxY = box.maxY ?? 3.6;
      if (sy < minY || sy > maxY + 0.3) continue;
      // Ignore small low objects (like floor planters) that camera easily floats over
      if (maxY < pivotY - 0.15) continue;
      const camPad = 0.26;
      if (
        sx >= box.x - box.halfW - camPad &&
        sx <= box.x + box.halfW + camPad &&
        sz >= box.z - box.halfD - camPad &&
        sz <= box.z + box.halfD + camPad
      ) {
        hitCollider = true;
        break;
      }
    }
    if (hitCollider) {
      safeT = Math.max(0.28, (i - 1) / steps);
      break;
    }
  }

  const finalDist = desiredDistance * safeT;
  return {
    x: Math.max(bounds.minX + 0.32, Math.min(bounds.maxX - 0.32, playerX - forwardX * finalDist)),
    y: Math.max(playerY + 0.85, pivotY + (targetCamY - pivotY) * safeT),
    z: Math.max(bounds.minZ + 0.32, Math.min(bounds.maxZ - 0.32, playerZ - forwardZ * finalDist)),
  };
}
