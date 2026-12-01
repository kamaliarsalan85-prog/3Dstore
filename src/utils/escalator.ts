import { UPPER_FLOOR_Y } from './collision3d';

export type EscalatorDirection = 'idle' | 'up' | 'down';

export interface EscalatorConfig {
  id: string;
  minX: number;
  maxX: number;
  /** Ground-floor entry Z (closer to front atrium, y = startY) */
  startZ: number;
  /** Upper-floor exit Z (closer to rear bridge, y = endY) */
  endZ: number;
  startY: number;
  endY: number;
  /** Ground-floor proximity sensor zone in front of escalator entrance */
  groundSensor: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  /** Upper-floor proximity sensor zone in front of escalator top entrance */
  upperSensor: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  rideSpeedMetersPerSec: number;
}

export interface EscalatorStatus {
  active: boolean;
  direction: EscalatorDirection;
  sensorFloor: 'ground' | 'upper' | null;
  onRamp: boolean;
  progress: number;
}

export const DEFAULT_NEO_TOKYO_ESCALATOR: EscalatorConfig = {
  id: 'escalator-main-right',
  minX: 11.4,
  maxX: 13.6,
  startZ: -1.5,
  endZ: -9.5,
  startY: 0,
  endY: UPPER_FLOOR_Y,
  groundSensor: {
    minX: 10.9,
    maxX: 14.1,
    minZ: -1.14,
    maxZ: 1.35,
  },
  upperSensor: {
    minX: 10.9,
    maxX: 14.1,
    minZ: -11.9,
    maxZ: -9.86,
  },
  rideSpeedMetersPerSec: 2.35,
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function getEscalatorRampProgress(z: number, config: EscalatorConfig): number {
  const span = config.endZ - config.startZ;
  if (Math.abs(span) < 0.001) return 0;
  return clamp01((z - config.startZ) / span);
}

export function getEscalatorHeightAt(z: number, config: EscalatorConfig): number {
  const t = getEscalatorRampProgress(z, config);
  return config.startY + t * (config.endY - config.startY);
}

/**
 * Evaluates whether a shopper is standing in front of the escalator (ground or upper entrance)
 * or currently riding its inclined tread ramp, activating the escalator automatically on proximity.
 */
export function evaluateEscalatorProximity(
  pos: { x: number; y: number; z: number },
  config: EscalatorConfig = DEFAULT_NEO_TOKYO_ESCALATOR,
  prevDirection: EscalatorDirection = 'idle',
): EscalatorStatus {
  const minZ = Math.min(config.startZ, config.endZ);
  const maxZ = Math.max(config.startZ, config.endZ);

  const withinRampX = pos.x >= config.minX - 0.15 && pos.x <= config.maxX + 0.15;
  const nearRampElevation = Math.abs(pos.y - getEscalatorHeightAt(pos.z, config)) <= 1.25;

  // Prevent immediate re-entry bounce: stepping ON engages at the comb plate (+-0.35m outside), riding OFF exits cleanly onto flat landing
  const withinActiveRampZ =
    prevDirection === 'up'
      ? pos.z >= minZ - 0.25 && pos.z <= maxZ + 0.36
      : prevDirection === 'down'
        ? pos.z >= minZ - 0.36 && pos.z <= maxZ + 0.25
        : pos.z >= minZ + 0.12 && pos.z <= maxZ - 0.12;

  if (withinRampX && withinActiveRampZ && nearRampElevation) {
    const progress = getEscalatorRampProgress(pos.z, config);
    const direction: EscalatorDirection =
      prevDirection === 'up' || prevDirection === 'down'
        ? prevDirection
        : progress < 0.5
          ? 'up'
          : 'down';
    return {
      active: true,
      direction,
      sensorFloor: direction === 'up' ? 'ground' : 'upper',
      onRamp: true,
      progress,
    };
  }

  const inGroundSensor =
    pos.y < 1.35 &&
    pos.x >= config.groundSensor.minX &&
    pos.x <= config.groundSensor.maxX &&
    pos.z >= config.groundSensor.minZ &&
    pos.z <= config.groundSensor.maxZ;

  if (inGroundSensor) {
    return {
      active: true,
      direction: 'up',
      sensorFloor: 'ground',
      onRamp: false,
      progress: 0,
    };
  }

  const inUpperSensor =
    pos.y >= config.endY - 1.35 &&
    pos.x >= config.upperSensor.minX &&
    pos.x <= config.upperSensor.maxX &&
    pos.z >= config.upperSensor.minZ &&
    pos.z <= config.upperSensor.maxZ;

  if (inUpperSensor) {
    return {
      active: true,
      direction: 'down',
      sensorFloor: 'upper',
      onRamp: false,
      progress: 1,
    };
  }

  return {
    active: false,
    direction: 'idle',
    sensorFloor: null,
    onRamp: false,
    progress: pos.y > config.endY * 0.5 ? 1 : 0,
  };
}

/**
 * Computes automatic conveyor delta movement when riding the active escalator ramp.
 * Pushing past the top/bottom comb exits cleanly onto the flat mezzanine/ground landing.
 */
export function computeEscalatorRideDelta(
  status: EscalatorStatus,
  dt: number,
  config: EscalatorConfig = DEFAULT_NEO_TOKYO_ESCALATOR,
): { dx: number; dz: number } {
  if (!status.active || !status.onRamp || status.direction === 'idle') {
    return { dx: 0, dz: 0 };
  }
  const travelSign = Math.sign(config.endZ - config.startZ); // -1 (northbound up)
  const dirFactor = status.direction === 'up' ? travelSign : -travelSign;
  return {
    dx: 0,
    dz: dirFactor * config.rideSpeedMetersPerSec * dt,
  };
}
