export interface ColliderBox {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  /** Optional vertical span so upper-floor racks do not block ground-floor shoppers */
  minY?: number;
  maxY?: number;
}

export interface RoomBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WalkableZone {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
}

export interface StairRamp {
  id: string;
  minX: number;
  maxX: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
}

export const UPPER_FLOOR_Y = 4.35;

export const NEO_TOKYO_STAIRS: StairRamp[] = [
  {
    id: 'stair-main-left',
    minX: -13.0,
    maxX: -12.0,
    startZ: -1.5,
    endZ: -9.5,
    startY: 0,
    endY: UPPER_FLOOR_Y,
  },
  {
    id: 'escalator-main-right',
    minX: 12.0,
    maxX: 13.0,
    startZ: -1.5,
    endZ: -9.5,
    startY: 0,
    endY: UPPER_FLOOR_Y,
  },
];

export const NEO_TOKYO_UPPER_ZONES: WalkableZone[] = [
  {
    id: 'upper-left-front-wing',
    minX: -14.15,
    maxX: -9.6,
    minZ: -0.75,
    maxZ: 10.45,
    y: UPPER_FLOOR_Y,
  },
  {
    id: 'upper-left-inner-corridor',
    minX: -10.9,
    maxX: -9.6,
    minZ: -10.05,
    maxZ: -0.7,
    y: UPPER_FLOOR_Y,
  },
  {
    id: 'upper-stair-landing',
    minX: -13.0,
    maxX: -12.0,
    minZ: -10.05,
    maxZ: -9.35,
    y: UPPER_FLOOR_Y,
  },
  {
    id: 'upper-right-front-wing',
    minX: 9.6,
    maxX: 14.15,
    minZ: -0.75,
    maxZ: 10.45,
    y: UPPER_FLOOR_Y,
  },
  {
    id: 'upper-right-inner-corridor',
    minX: 9.6,
    maxX: 10.9,
    minZ: -10.05,
    maxZ: -0.7,
    y: UPPER_FLOOR_Y,
  },
  {
    id: 'upper-escalator-landing',
    minX: 12.0,
    maxX: 13.0,
    minZ: -10.05,
    maxZ: -9.35,
    y: UPPER_FLOOR_Y,
  },
  {
    id: 'upper-rear-bridge',
    minX: -14.15,
    maxX: 14.15,
    minZ: -14.15,
    maxZ: -9.95,
    y: UPPER_FLOOR_Y,
  },
];

export interface MovementInput {
  x: number;
  z: number;
  dx: number;
  dz: number;
  playerRadius: number;
  bounds: RoomBounds;
  colliders: ColliderBox[];
}

export interface Movement3DInput extends MovementInput {
  y: number;
  stairs?: StairRamp[];
  upperZones?: WalkableZone[];
}

function collidesAt(
  x: number,
  z: number,
  y: number,
  radius: number,
  colliders: ColliderBox[],
): boolean {
  for (const box of colliders) {
    const minY = box.minY ?? -1;
    const maxY = box.maxY ?? 3.6;
    if (y + 0.35 < minY || y > maxY) {
      continue;
    }
    const closestX = Math.max(box.x - box.halfW, Math.min(x, box.x + box.halfW));
    const closestZ = Math.max(box.z - box.halfD, Math.min(z, box.z + box.halfD));
    const distX = x - closestX;
    const distZ = z - closestZ;
    if (distX * distX + distZ * distZ < radius * radius) {
      return true;
    }
  }
  return false;
}

function isInZone(x: number, z: number, zone: WalkableZone): boolean {
  return x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ;
}

function getStairHeightAt(x: number, z: number, stair: StairRamp): number | null {
  if (x < stair.minX || x > stair.maxX) return null;
  const minZ = Math.min(stair.startZ, stair.endZ);
  const maxZ = Math.max(stair.startZ, stair.endZ);
  if (z < minZ - 0.35 || z > maxZ + 0.35) return null;
  const span = stair.endZ - stair.startZ;
  if (Math.abs(span) < 0.001) return stair.startY;
  const t = Math.max(0, Math.min(1, (z - stair.startZ) / span));
  return stair.startY + t * (stair.endY - stair.startY);
}

/**
 * Resolves vertical ground height at (x, z) given the player's current elevation,
 * returning null if the move would walk off an upper balcony railing or stair side guardrail.
 */
export function resolveGroundElevation(
  x: number,
  z: number,
  currentY: number,
  _radius: number,
  stairs: StairRamp[],
  upperZones: WalkableZone[],
): number | null {
  // Check stairs only when near current elevation (physical balustrades also block sideways entry)
  for (const stair of stairs) {
    const stairH = getStairHeightAt(x, z, stair);
    if (stairH !== null && Math.abs(stairH - currentY) <= 0.95) {
      return stairH;
    }
  }

  // Once elevated on stairs (>0.35m) or upper mezzanine, prevent stepping sideways off the stair rail or balcony
  if (currentY > 0.35) {
    for (const zone of upperZones) {
      if (isInZone(x, z, zone)) {
        return zone.y;
      }
    }
    return null;
  }

  return 0;
}

export function resolvePlayerMovement(input: MovementInput): { x: number; z: number; collided: boolean } {
  const { playerRadius, bounds, colliders } = input;
  const clampX = (v: number) => Math.max(bounds.minX + playerRadius, Math.min(bounds.maxX - playerRadius, v));
  const clampZ = (v: number) => Math.max(bounds.minZ + playerRadius, Math.min(bounds.maxZ - playerRadius, v));

  const nextX = clampX(input.x + input.dx);
  const nextZ = clampZ(input.z + input.dz);

  if (!collidesAt(nextX, nextZ, 0, playerRadius, colliders)) {
    return { x: nextX, z: nextZ, collided: false };
  }

  // Slide along X axis only
  const tryX = clampX(input.x + input.dx);
  if (!collidesAt(tryX, input.z, 0, playerRadius, colliders)) {
    return { x: tryX, z: input.z, collided: true };
  }

  // Slide along Z axis only
  const tryZ = clampZ(input.z + input.dz);
  if (!collidesAt(input.x, tryZ, 0, playerRadius, colliders)) {
    return { x: input.x, z: tryZ, collided: true };
  }

  return { x: input.x, z: input.z, collided: true };
}

export function resolvePlayerMovement3D(
  input: Movement3DInput,
): { x: number; y: number; z: number; collided: boolean } {
  const {
    playerRadius,
    bounds,
    colliders,
    stairs = NEO_TOKYO_STAIRS,
    upperZones = NEO_TOKYO_UPPER_ZONES,
  } = input;
  const clampX = (v: number) => Math.max(bounds.minX + playerRadius, Math.min(bounds.maxX - playerRadius, v));
  const clampZ = (v: number) => Math.max(bounds.minZ + playerRadius, Math.min(bounds.maxZ - playerRadius, v));

  const tryPos = (cx: number, cz: number): { ok: boolean; y: number } => {
    const nextY = resolveGroundElevation(cx, cz, input.y, playerRadius, stairs, upperZones);
    if (nextY === null) return { ok: false, y: input.y };
    if (collidesAt(cx, cz, nextY, playerRadius, colliders)) {
      return { ok: false, y: input.y };
    }
    return { ok: true, y: nextY };
  };

  const nextX = clampX(input.x + input.dx);
  const nextZ = clampZ(input.z + input.dz);
  const full = tryPos(nextX, nextZ);
  if (full.ok) {
    return { x: nextX, y: full.y, z: nextZ, collided: false };
  }

  const slideX = tryPos(nextX, input.z);
  if (slideX.ok) {
    return { x: nextX, y: slideX.y, z: input.z, collided: true };
  }

  const slideZ = tryPos(input.x, nextZ);
  if (slideZ.ok) {
    return { x: input.x, y: slideZ.y, z: nextZ, collided: true };
  }

  return { x: input.x, y: input.y, z: input.z, collided: true };
}

export interface InteractablePoint {
  id: string;
  x: number;
  y?: number;
  z: number;
  productId?: string;
}

export function findNearestInteractable<T extends InteractablePoint>(
  playerX: number,
  playerZ: number,
  items: T[],
  maxDistance: number,
  playerY = 0,
): T | null {
  let best: T | null = null;
  let bestDistSq = maxDistance * maxDistance;

  for (const item of items) {
    const dy = Math.abs((item.y ?? 0) - playerY);
    if (dy > 2.4) continue;
    const dx = item.x - playerX;
    const dz = item.z - playerZ;
    const d2 = dx * dx + dz * dz;
    if (d2 <= bestDistSq) {
      bestDistSq = d2;
      best = item;
    }
  }
  return best;
}
