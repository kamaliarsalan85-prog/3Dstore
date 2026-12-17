import type { StoreSceneObject } from '../types/domain';
import type { ColliderBox } from './collision3d';

export interface OccluderSegmentCheck {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  colliders: ColliderBox[];
  ignoreObjectId?: string;
}

/**
 * 3D slab ray-AABB segment test to prevent clicking or interacting with products/mirrors through walls,
 * solid columns, or tall partitions.
 */
export function hasLineOfSight({
  ax,
  ay,
  az,
  bx,
  by,
  bz,
  colliders,
  ignoreObjectId,
}: OccluderSegmentCheck): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const distSq = dx * dx + dy * dy + dz * dz;
  if (distSq < 0.04) return true;

  for (const box of colliders) {
    if (ignoreObjectId && box.id === ignoreObjectId) continue;

    // Low plinths / islands / tables (< 1.35m tall) should not block line of sight to objects atop or beside them
    const minY = box.minY ?? -0.5;
    const maxY = box.maxY ?? 3.6;
    if (maxY - minY < 1.45 && maxY < Math.max(ay, by)) continue;

    // Slab test against AABB [x - halfW, x + halfW] x [minY, maxY] x [z - halfD, z + halfD]
    let tmin = 0.02;
    let tmax = 0.96;

    const minX = box.x - box.halfW;
    const maxX = box.x + box.halfW;
    const minZ = box.z - box.halfD;
    const maxZ = box.z + box.halfD;

    const axes: Array<[number, number, number, number]> = [
      [ax, dx, minX, maxX],
      [ay, dy, minY, maxY],
      [az, dz, minZ, maxZ],
    ];

    let missed = false;
    for (const [origin, dir, slabMin, slabMax] of axes) {
      if (Math.abs(dir) < 1e-6) {
        if (origin < slabMin || origin > slabMax) {
          missed = true;
          break;
        }
      } else {
        const inv = 1 / dir;
        let t1 = (slabMin - origin) * inv;
        let t2 = (slabMax - origin) * inv;
        if (t1 > t2) {
          const tmp = t1;
          t1 = t2;
          t2 = tmp;
        }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) {
          missed = true;
          break;
        }
      }
    }

    if (!missed && tmin <= tmax) {
      return false;
    }
  }

  return true;
}

export interface ContextTargetResult {
  object: StoreSceneObject;
  kind: 'product' | 'mirror';
  distance: number;
}

/**
 * Finds the best nearby interactive object (product display OR fitting mirror) respecting:
 * - Same floor elevation band (|dy| <= 2.2m)
 * - Max interaction radius (product <= 4.1m, mirror <= 3.6m)
 * - Line-of-sight wall/column occlusion
 * - View direction alignment bonus when multiple targets are within reach
 */
export function findContextualInteractable(input: {
  playerX: number;
  playerY: number;
  playerZ: number;
  yaw: number;
  objects: StoreSceneObject[];
  colliders: ColliderBox[];
  maxProductDist?: number;
  maxMirrorDist?: number;
}): ContextTargetResult | null {
  const {
    playerX,
    playerY,
    playerZ,
    yaw,
    objects,
    colliders,
    maxProductDist = 4.1,
    maxMirrorDist = 3.6,
  } = input;

  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);

  let bestScore = Number.POSITIVE_INFINITY;
  let bestResult: ContextTargetResult | null = null;

  for (const obj of objects) {
    const isMirror = obj.type === 'mirror' && obj.mirrorConfig?.enabled !== false;
    const isProduct = obj.productIds.length > 0;
    if (!isMirror && !isProduct) continue;

    const dy = Math.abs(obj.y - playerY);
    if (dy > 2.2) continue;

    const vx = obj.x - playerX;
    const vz = obj.z - playerZ;
    const dist = Math.hypot(vx, vz);
    const limit = isMirror ? maxMirrorDist : maxProductDist;
    if (dist > limit) continue;

    // Check line-of-sight at chest/eye level so walls & closed booths block prompts
    const losOk = hasLineOfSight({
      ax: playerX,
      ay: playerY + 1.45,
      az: playerZ,
      bx: obj.x,
      by: obj.y + 1.25,
      bz: obj.z,
      colliders,
      ignoreObjectId: obj.id,
    });
    if (!losOk) continue;

    const dirX = dist > 0.01 ? vx / dist : fx;
    const dirZ = dist > 0.01 ? vz / dist : fz;
    const facingDot = dirX * fx + dirZ * fz; // [-1, 1]

    // Prefer objects directly in front of shopper & slightly closer
    const score = dist - facingDot * 1.15;
    if (score < bestScore) {
      bestScore = score;
      bestResult = {
        object: obj,
        kind: isMirror ? 'mirror' : 'product',
        distance: dist,
      };
    }
  }

  return bestResult;
}
