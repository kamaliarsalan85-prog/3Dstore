import * as THREE from 'three';
import type { GraphicsQuality, Product, StoreSceneObject } from '../types/domain';
import type { DeviceCategory } from '../utils/deviceDetection';
import { solveRackGarmentSway, type RackGarmentSwayState } from '../utils/garmentPhysics';
import {
  computeEffectiveLodDistance,
  getLodThresholdsConfig,
  resolveTargetLodLevel,
  selectLod0EvictionIds,
  selectStreamingUpgradeIds,
  type LodAssetCategory,
  type LodLevel,
  type LodThresholdsConfig,
} from '../utils/lodSystem';
import {
  createStoreObjectLodTierMesh,
  type RackGarmentRuntimeHandle,
} from './boutiqueModels';
import type { MirrorSystemManager } from './mirrorSystem';
import type { createDarkMarbleTexture } from './proceduralTextures';

export interface LodMetricsSnapshot {
  total: number;
  lod0: number;
  lod1: number;
  lod2: number;
  culled: number;
  builtLod0: number;
  streamsTotal: number;
  evictionsTotal: number;
}

export interface BoutiqueLodEntry {
  id: string;
  object: StoreSceneObject;
  category: LodAssetCategory;
  thresholds: LodThresholdsConfig;
  lodRoot: THREE.LOD;
  worldCenter: THREE.Vector3;
  worldSphere: THREE.Sphere;
  currentLevel: LodLevel;
  desiredLevel: LodLevel;
  inFrustum: boolean;
  culled: boolean;
  distance: number;
  isPriority: boolean;
  lastUsedAtMs: number;
  tierGroups: {
    0: THREE.Group | null;
    1: THREE.Group | null;
    2: THREE.Group | null;
  };
  mountedGroup: THREE.Group | null;
  rackHandles: RackGarmentRuntimeHandle[] | null;
  rackStates: RackGarmentSwayState[] | null;
}

/**
 * Disposes instance-owned BufferGeometries and Materials in an object subtree while preserving
 * pooled/shared resources tagged with `userData.sharedResource = true`.
 */
export function disposeInstanceSubtree(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.sharedResource) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !m.userData?.sharedResource) {
          m.dispose();
        }
      }
    } else if (mat && !mat.userData?.sharedResource) {
      mat.dispose();
    }
  });
}

export function classifyStoreObjectLodCategory(obj: StoreSceneObject): LodAssetCategory {
  if (obj.type === 'mannequin') return 'mannequin';
  if (obj.type === 'vitrine' || obj.type === 'showcase') {
    const joined = `${obj.id} ${obj.productIds.join(' ')}`.toLowerCase();
    if (joined.includes('boot') || joined.includes('shoe') || joined.includes('sneaker')) {
      return 'footwear';
    }
    if (joined.includes('belt') || joined.includes('accessory')) {
      return 'accessory';
    }
    return 'garment';
  }
  if (obj.type === 'counter') return 'accessory';
  if (obj.type === 'rack' || obj.type === 'shelf' || obj.type === 'table') return 'garment';
  return 'furniture';
}

function estimateBoundingSphere(obj: StoreSceneObject): { center: THREE.Vector3; radius: number } {
  const sx = Math.max(obj.scaleX, obj.scaleZ);
  let yOff = 1.0;
  let radius = 1.5;

  switch (obj.type) {
    case 'island':
      yOff = 0.8;
      radius = 4.2;
      break;
    case 'mannequin':
      yOff = 1.0;
      radius = 1.45;
      break;
    case 'rack':
      yOff = 0.95;
      radius = 1.65;
      break;
    case 'shelf':
      yOff = 1.35;
      radius = 2.05;
      break;
    case 'vitrine':
    case 'showcase':
      yOff = 0.68;
      radius = 1.55;
      break;
    case 'counter':
      yOff = 0.72;
      radius = 2.25;
      break;
    case 'table':
      yOff = 0.65;
      radius = 1.4;
      break;
    case 'mirror':
      yOff = 1.25;
      radius = 1.85;
      break;
    case 'bonsai':
    case 'plant':
      yOff = 0.75;
      radius = 1.1;
      break;
    default:
      yOff = 2.0;
      radius = 2.5;
      break;
  }

  return {
    center: new THREE.Vector3(obj.x, obj.y + yOff * obj.scaleY, obj.z),
    radius: radius * sx,
  };
}

export interface BoutiqueLodManagerOptions {
  container: THREE.Group;
  quality: GraphicsQuality;
  deviceCategory: DeviceCategory;
  isSoftwareGl: boolean;
  walnutTex: THREE.CanvasTexture;
  darkMarbleTex: ReturnType<typeof createDarkMarbleTexture>;
  mirrorManager: MirrorSystemManager;
  forceAllLod0?: boolean;
}

/**
 * Centralized adaptive 3-level LOD, frustum culling, priority pinning, lazy asset streaming,
 * and LRU GPU cache eviction manager for the two-story Neo-Tokyo 3D boutique.
 */
export class BoutiqueLodManager {
  private readonly container: THREE.Group;
  private readonly quality: GraphicsQuality;
  private deviceCategory: DeviceCategory;
  private readonly isSoftwareGl: boolean;
  private readonly walnutTex: THREE.CanvasTexture;
  private readonly darkMarbleTex: ReturnType<typeof createDarkMarbleTexture>;
  private readonly mirrorManager: MirrorSystemManager;
  private readonly forceAllLod0: boolean;

  private readonly entries = new Map<string, BoutiqueLodEntry>();
  private productsById: Record<string, Product> = {};
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly scratchVec = new THREE.Vector3();

  private streamsTotal = 0;
  private evictionsTotal = 0;
  private lastEvictCheckMs = 0;

  constructor(options: BoutiqueLodManagerOptions) {
    this.container = options.container;
    this.quality = options.quality;
    this.deviceCategory = options.deviceCategory;
    this.isSoftwareGl = options.isSoftwareGl;
    this.walnutTex = options.walnutTex;
    this.darkMarbleTex = options.darkMarbleTex;
    this.mirrorManager = options.mirrorManager;
    this.forceAllLod0 = Boolean(options.forceAllLod0);
  }

  public setDeviceCategory(category: DeviceCategory): void {
    if (this.deviceCategory === category) return;
    this.deviceCategory = category;
    for (const entry of this.entries.values()) {
      entry.thresholds = getLodThresholdsConfig({
        quality: this.quality,
        deviceCategory: category,
        isSoftwareGl: this.isSoftwareGl,
        category: entry.category,
      });
    }
  }

  /**
   * Registers scene objects cleanly without building every high-detail LOD 0 model at startup
   * (unless `forceAllLod0` is enabled for benchmarking). Only lightweight 3D LOD 2 models mount first,
   * then LOD 0 / LOD 1 stream nearest-first without blank popping.
   */
  public registerObjects(
    objects: StoreSceneObject[],
    productsById: Record<string, Product>,
    initialCamPos: THREE.Vector3,
    nowMs: number,
  ): { interactableRoots: THREE.Object3D[] } {
    this.disposeAll();
    this.productsById = productsById;
    const interactableRoots: THREE.Object3D[] = [];

    for (const obj of objects) {
      const category = classifyStoreObjectLodCategory(obj);
      const thresholds = getLodThresholdsConfig({
        quality: this.quality,
        deviceCategory: this.deviceCategory,
        isSoftwareGl: this.isSoftwareGl,
        category,
      });

      const lodRoot = new THREE.LOD();
      lodRoot.autoUpdate = false;
      lodRoot.position.set(obj.x, obj.y, obj.z);
      lodRoot.rotation.y = obj.rotationY;
      lodRoot.scale.set(obj.scaleX, obj.scaleY, obj.scaleZ);
      lodRoot.userData.sceneObject = obj;

      const { center, radius } = estimateBoundingSphere(obj);
      const dist = computeEffectiveLodDistance({
        camX: initialCamPos.x,
        camY: initialCamPos.y,
        camZ: initialCamPos.z,
        objX: obj.x,
        objY: obj.y,
        objZ: obj.z,
        floorPenaltyMeters: thresholds.floorPenaltyMeters,
      });

      const entry: BoutiqueLodEntry = {
        id: obj.id,
        object: obj,
        category,
        thresholds,
        lodRoot,
        worldCenter: center,
        worldSphere: new THREE.Sphere(center, radius),
        currentLevel: this.forceAllLod0 ? 0 : 2,
        desiredLevel: this.forceAllLod0 ? 0 : 2,
        inFrustum: true,
        culled: false,
        distance: dist,
        isPriority: this.forceAllLod0,
        lastUsedAtMs: nowMs,
        tierGroups: { 0: null, 1: null, 2: null },
        mountedGroup: null,
        rackHandles: null,
        rackStates: null,
      };

      // Mirrors preserve one persistent Reflector mount to never duplicate or dispose WebGLRenderTargets
      if (obj.type === 'mirror') {
        const persistentMirror = createStoreObjectLodTierMesh(
          obj,
          0,
          this.productsById,
          this.walnutTex,
          this.isSoftwareGl,
          this.darkMarbleTex,
          this.mirrorManager,
        );
        entry.tierGroups[0] = persistentMirror;
        entry.tierGroups[1] = persistentMirror;
        entry.tierGroups[2] = persistentMirror;
        entry.currentLevel = 0;
        entry.desiredLevel = 0;
        this.mountTierGroup(entry, persistentMirror, 0);
      } else if (this.forceAllLod0) {
        const highGroup = this.buildTier(entry, 0);
        this.mountTierGroup(entry, highGroup, 0);
      } else {
        // Lightweight 3D LOD 2 at startup guarantees instant readiness with minimal startup GPU upload
        const lowGroup = this.buildTier(entry, 2);
        this.mountTierGroup(entry, lowGroup, 2);
      }

      this.container.add(lodRoot);
      this.entries.set(obj.id, entry);

      if (obj.productIds.length > 0 || (obj.type === 'mirror' && obj.mirrorConfig?.enabled !== false)) {
        interactableRoots.push(lodRoot);
      }
    }

    return { interactableRoots };
  }

  private buildTier(entry: BoutiqueLodEntry, tier: LodLevel): THREE.Group {
    const existing = entry.tierGroups[tier];
    if (existing) return existing;

    const grp = createStoreObjectLodTierMesh(
      entry.object,
      tier,
      this.productsById,
      this.walnutTex,
      this.isSoftwareGl,
      this.darkMarbleTex,
      this.mirrorManager,
    );
    entry.tierGroups[tier] = grp;

    if (tier === 0 && entry.object.type === 'rack' && Array.isArray(grp.userData.rackGarmentItems)) {
      const handles = grp.userData.rackGarmentItems as RackGarmentRuntimeHandle[];
      entry.rackHandles = handles;
      entry.rackStates = handles.map((h) => ({
        angle: 0,
        angularVelocity: 0,
        twist: 0,
        twistVelocity: 0,
        phase: h.phase,
      }));
      entry.lodRoot.userData.rackGarmentItems = handles;
    }

    return grp;
  }

  private mountTierGroup(entry: BoutiqueLodEntry, targetGroup: THREE.Group, tier: LodLevel): void {
    if (entry.mountedGroup === targetGroup) {
      entry.currentLevel = tier;
      return;
    }
    if (entry.mountedGroup) {
      entry.lodRoot.remove(entry.mountedGroup);
    }
    entry.lodRoot.add(targetGroup);
    entry.mountedGroup = targetGroup;
    entry.currentLevel = tier;
  }

  /**
   * Per-frame LOD evaluation: updates frustum, hysteresis tier transitions, priority pinning,
   * progressive nearest-first asset streaming (zero popping), and safe cold-cache eviction.
   */
  public update(params: {
    camera: THREE.PerspectiveCamera;
    playerX: number;
    playerY: number;
    playerZ: number;
    selectedObjectId: string | null;
    contextualObjectId: string | null;
    inspectedProductId?: string | null;
    interactionRadiusMeters?: number;
    nowMs: number;
  }): void {
    const {
      camera,
      playerX,
      playerY,
      playerZ,
      selectedObjectId,
      contextualObjectId,
      inspectedProductId,
      interactionRadiusMeters = 2.75,
      nowMs,
    } = params;

    camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    let budgetMaxStreams = 0;
    let budgetMaxCache = 18;
    const streamingCandidates: Array<{
      id: string;
      desiredLevel: LodLevel;
      builtLevel0: boolean;
      builtLevel1: boolean;
      inFrustum: boolean;
      isPriority: boolean;
      distance: number;
    }> = [];

    for (const entry of this.entries.values()) {
      const distCam = computeEffectiveLodDistance({
        camX: camera.position.x,
        camY: camera.position.y,
        camZ: camera.position.z,
        objX: entry.object.x,
        objY: entry.object.y,
        objZ: entry.object.z,
        floorPenaltyMeters: entry.thresholds.floorPenaltyMeters,
      });
      const distPlayer =
        Math.abs(entry.object.y - playerY) <= 2.3
          ? Math.hypot(entry.object.x - playerX, entry.object.z - playerZ)
          : 999;

      entry.distance = distCam;
      entry.inFrustum = this.frustum.intersectsSphere(entry.worldSphere);

      const isSelected = Boolean(
        (selectedObjectId && entry.id === selectedObjectId) ||
          (inspectedProductId && entry.object.productIds.includes(inspectedProductId)),
      );
      const isContextual = Boolean(contextualObjectId && entry.id === contextualObjectId);
      const inInteractionArea = distPlayer <= interactionRadiusMeters;

      entry.isPriority = this.forceAllLod0 || isSelected || isContextual || inInteractionArea;

      // Frustum culling: keep close behind-camera objects alive (<=14.5m) for real-time planar mirror reflections
      const shouldCull = !this.forceAllLod0 && !entry.inFrustum && distCam > 14.5 && !entry.isPriority;
      entry.culled = shouldCull;
      entry.lodRoot.visible = !shouldCull;

      if (entry.object.type === 'mirror') {
        entry.desiredLevel = 0;
        entry.lastUsedAtMs = nowMs;
        continue;
      }

      if (budgetMaxStreams === 0) {
        budgetMaxStreams = entry.thresholds.maxStreamsPerFrame;
        budgetMaxCache = entry.thresholds.maxLod0Cache;
      }

      let target = resolveTargetLodLevel({
        currentLevel: entry.currentLevel,
        distance: distCam,
        thresholds: entry.thresholds,
        isSelected,
        isContextualTarget: isContextual,
        inInteractionArea,
        forceHighDetail: this.forceAllLod0,
      });

      // Off-screen optimization: non-priority outside-frustum items outside close radius stay on LOD 2
      if (!entry.inFrustum && !entry.isPriority && distCam > entry.thresholds.lod1Enter * 0.8) {
        target = 2;
      }

      entry.desiredLevel = target;
      if (target === 0) {
        entry.lastUsedAtMs = nowMs;
      }

      // Immediate zero-popping switch when desired tier is ALREADY built in cache
      const readyGroup = entry.tierGroups[target];
      if (readyGroup) {
        this.mountTierGroup(entry, readyGroup, target);
      } else {
        // Queue missing higher-detail tier (keeps currently mounted tier visible until built!)
        streamingCandidates.push({
          id: entry.id,
          desiredLevel: target,
          builtLevel0: Boolean(entry.tierGroups[0]),
          builtLevel1: Boolean(entry.tierGroups[1]),
          inFrustum: entry.inFrustum,
          isPriority: entry.isPriority,
          distance: distCam,
        });
      }
    }

    // Stream nearest / priority missing LOD 0 or LOD 1 assets within frame budget
    if (streamingCandidates.length > 0) {
      // Allow priority selected item immediately even if frame budget is tight
      const hasImmediatePriority = streamingCandidates.some((c) => c.isPriority);
      const effectiveBudget = hasImmediatePriority
        ? Math.max(budgetMaxStreams || 2, 2)
        : budgetMaxStreams || 2;
      const toBuildIds = selectStreamingUpgradeIds(streamingCandidates, effectiveBudget);

      for (const id of toBuildIds) {
        const entry = this.entries.get(id);
        if (!entry) continue;
        const target = entry.desiredLevel;
        const built = this.buildTier(entry, target);
        this.mountTierGroup(entry, built, target);
        this.streamsTotal += 1;
      }
    }

    // Periodic safe LRU GPU disposal of faraway idle LOD 0 trees
    if (!this.forceAllLod0 && nowMs - this.lastEvictCheckMs > 3000) {
      this.lastEvictCheckMs = nowMs;
      const cacheEntries = [];
      for (const entry of this.entries.values()) {
        if (entry.object.type === 'mirror') continue;
        cacheEntries.push({
          id: entry.id,
          currentLevel: entry.currentLevel,
          hasBuiltLod0: Boolean(entry.tierGroups[0]),
          isPriority: entry.isPriority,
          lastUsedAtMs: entry.lastUsedAtMs,
        });
      }
      const evictIds = selectLod0EvictionIds(cacheEntries, nowMs, budgetMaxCache, 15000);
      for (const id of evictIds) {
        const entry = this.entries.get(id);
        if (!entry || entry.currentLevel === 0) continue;
        const lod0Grp = entry.tierGroups[0];
        if (!lod0Grp || entry.mountedGroup === lod0Grp) continue;
        disposeInstanceSubtree(lod0Grp);
        entry.tierGroups[0] = null;
        entry.rackHandles = null;
        entry.rackStates = null;
        entry.lodRoot.userData.rackGarmentItems = undefined;
        this.evictionsTotal += 1;
      }
    }
  }

  /**
   * Advances lightweight damped pendulum cloth physics strictly on visible LOD 0 racks within interaction distance.
   */
  public stepClothPhysics(params: {
    dt: number;
    timeSec: number;
    playerX: number;
    playerY: number;
    playerZ: number;
    playerSpeed: number;
    isCinematic: boolean;
  }): void {
    const { dt, timeSec, playerX, playerY, playerZ, playerSpeed, isCinematic } = params;

    for (const entry of this.entries.values()) {
      if (
        entry.object.type !== 'rack' ||
        entry.currentLevel !== 0 ||
        entry.culled ||
        !entry.inFrustum ||
        !entry.rackHandles ||
        !entry.rackStates
      ) {
        continue;
      }

      if (Math.abs(entry.object.y - playerY) > 2.4) continue;
      const rackDist = Math.hypot(entry.object.x - playerX, entry.object.z - playerZ);
      if (rackDist > 6.5) continue;

      const handles = entry.rackHandles;
      const states = entry.rackStates;
      for (let i = 0; i < handles.length; i++) {
        const handle = handles[i];
        let impulse = 0;
        if (!isCinematic && playerSpeed > 0.2 && rackDist < 3.4) {
          handle.swayPivot.getWorldPosition(this.scratchVec);
          const hDist = Math.hypot(this.scratchVec.x - playerX, this.scratchVec.z - playerZ);
          if (hDist < 1.85) {
            const proximity = 1 - hDist / 1.85;
            const sideSign =
              this.scratchVec.x + this.scratchVec.z - (playerX + playerZ) >= 0 ? 1 : -1;
            impulse =
              proximity * Math.min(1.1, playerSpeed / 3.0) * 0.26 * sideSign * dt * 14;
          }
        }
        const nextState = solveRackGarmentSway({
          state: states[i],
          dt,
          timeSec,
          stiffness: handle.stiffness,
          damping: handle.damping,
          impulse,
          ambientBreezeAmp: 0.009,
        });
        states[i] = nextState;
        handle.swayPivot.rotation.x = nextState.angle;
        handle.garmentRoot.rotation.y = handle.baseYaw + nextState.twist;
      }
    }
  }

  /**
   * Finds the runtime rack garment handle for smooth 3D Isolation pull-out inspection.
   */
  public findRackGarmentHandle(
    productId: string,
    playerX: number,
    playerZ: number,
    maxDist = 6.0,
  ): RackGarmentRuntimeHandle | null {
    for (const entry of this.entries.values()) {
      if (entry.object.type !== 'rack' || !entry.rackHandles) continue;
      if (Math.hypot(entry.object.x - playerX, entry.object.z - playerZ) >= maxDist) continue;
      const match = entry.rackHandles.find((h) => h.product.id === productId);
      if (match) return match;
    }
    return null;
  }

  public getMetrics(): LodMetricsSnapshot {
    let lod0 = 0;
    let lod1 = 0;
    let lod2 = 0;
    let culled = 0;
    let builtLod0 = 0;

    for (const entry of this.entries.values()) {
      if (entry.culled) culled += 1;
      if (entry.tierGroups[0]) builtLod0 += 1;
      if (entry.currentLevel === 0) lod0 += 1;
      else if (entry.currentLevel === 1) lod1 += 1;
      else lod2 += 1;
    }

    return {
      total: this.entries.size,
      lod0,
      lod1,
      lod2,
      culled,
      builtLod0,
      streamsTotal: this.streamsTotal,
      evictionsTotal: this.evictionsTotal,
    };
  }

  public disposeAll(): void {
    for (const entry of this.entries.values()) {
      this.container.remove(entry.lodRoot);
      const uniqueGroups = new Set<THREE.Group>();
      if (entry.tierGroups[0]) uniqueGroups.add(entry.tierGroups[0]);
      if (entry.tierGroups[1]) uniqueGroups.add(entry.tierGroups[1]);
      if (entry.tierGroups[2]) uniqueGroups.add(entry.tierGroups[2]);
      for (const grp of uniqueGroups) {
        if (entry.object.type !== 'mirror') {
          disposeInstanceSubtree(grp);
        }
      }
    }
    this.entries.clear();
    this.streamsTotal = 0;
    this.evictionsTotal = 0;
  }
}
