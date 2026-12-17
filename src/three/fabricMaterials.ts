import * as THREE from 'three';
import type { Product } from '../types/domain';
import {
  inferFabricMaterialClass,
  type FabricMaterialClass,
} from '../utils/garmentPhysics';
import type { LodLevel } from '../utils/lodSystem';
import { getGarmentFabricTexture } from './garmentTextures';

interface FabricMapSet {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  normalScale: number;
  baseRoughness: number;
  metalness: number;
  sheen: number;
  sheenRoughness: number;
}

const mapSetCache = new Map<FabricMaterialClass, FabricMapSet>();
const garmentMaterialPool = new Map<string, THREE.Material>();

function deterministicNoise(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

function buildHeightfieldMaps(
  size: number,
  heightFn: (x: number, y: number) => number,
  roughFn: (x: number, y: number, h: number) => number,
  repeat: number,
  strength: number,
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const heights = new Float32Array(size * size);
  const normalData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightFn(x, y);
    }
  }

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const idx = y * size + x;
      const hL = heights[y * size + xm];
      const hR = heights[y * size + xp];
      const hD = heights[ym * size + x];
      const hU = heights[yp * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const nx = (dx / len) * 0.5 + 0.5;
      const ny = (dy / len) * 0.5 + 0.5;
      const nz = (dz / len) * 0.5 + 0.5;

      const p4 = idx * 4;
      normalData[p4] = Math.round(nx * 255);
      normalData[p4 + 1] = Math.round(ny * 255);
      normalData[p4 + 2] = Math.round(nz * 255);
      normalData[p4 + 3] = 255;

      const rByte = Math.max(40, Math.min(255, Math.round(roughFn(x, y, heights[idx]) * 255)));
      roughData[p4] = rByte;
      roughData[p4 + 1] = rByte;
      roughData[p4 + 2] = rByte;
      roughData[p4 + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.generateMipmaps = true;
  normalMap.repeat.set(repeat, repeat);
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.generateMipmaps = true;
  roughnessMap.repeat.set(repeat, repeat);
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Generates and caches procedural tiled normal + roughness maps for each textile class.
 */
export function getFabricMapSet(fabricClass: FabricMaterialClass): FabricMapSet {
  const cached = mapSetCache.get(fabricClass);
  if (cached) return cached;

  const size = 128;
  let normalScale = 0.24;
  let baseRoughness = 0.82;
  let metalness = 0.02;
  let sheen = 0.35;
  let sheenRoughness = 0.65;
  let repeat = 5;
  let strength = 1.4;

  let heightFn: (x: number, y: number) => number;
  let roughFn: (x: number, y: number, h: number) => number;

  switch (fabricClass) {
    case 'wool':
      baseRoughness = 0.84;
      sheen = 0.55;
      sheenRoughness = 0.72;
      normalScale = 0.26;
      repeat = 5;
      strength = 1.4;
      heightFn = (x, y) => {
        const diag = Math.sin(((x + y * 0.5) / 6) * Math.PI * 2) * 0.36;
        const n = (deterministicNoise(x, y, 11) - 0.5) * 0.16;
        return 0.5 + diag * 0.32 + n;
      };
      roughFn = (_x, _y, h) => 0.84 + (0.5 - h) * 0.14;
      break;

    case 'cotton':
      baseRoughness = 0.72;
      sheen = 0.28;
      sheenRoughness = 0.58;
      normalScale = 0.18;
      repeat = 6;
      strength = 1.1;
      heightFn = (x, y) => {
        const warp = Math.sin((x / 4) * Math.PI * 2);
        const weft = Math.sin((y / 4) * Math.PI * 2);
        return 0.5 + warp * weft * 0.2 + (deterministicNoise(x, y, 21) - 0.5) * 0.06;
      };
      roughFn = (_x, _y, h) => 0.78 + (0.5 - h) * 0.12;
      break;

    case 'jersey':
      baseRoughness = 0.86;
      sheen = 0.38;
      sheenRoughness = 0.7;
      normalScale = 0.2;
      repeat = 6;
      strength = 1.2;
      heightFn = (x, y) => {
        const col = (x % 5) - 2.0;
        const rib = Math.cos((y / 5) * Math.PI * 2) * Math.exp(-(col * col) * 0.45);
        return 0.5 + rib * 0.24 + (deterministicNoise(x, y, 31) - 0.5) * 0.06;
      };
      roughFn = (_x, _y, h) => 0.86 + (0.5 - h) * 0.1;
      break;

    case 'fleece':
      baseRoughness = 0.92;
      sheen = 0.48;
      sheenRoughness = 0.82;
      normalScale = 0.25;
      repeat = 5;
      strength = 1.35;
      heightFn = (x, y) => {
        const coarse = deterministicNoise(Math.floor(x / 3), Math.floor(y / 3), 41);
        const fine = deterministicNoise(x, y, 43);
        return 0.35 + coarse * 0.38 + fine * 0.14;
      };
      roughFn = (_x, _y, h) => 0.88 + (0.5 - h) * 0.12;
      break;

    case 'knitwear':
      baseRoughness = 0.88;
      sheen = 0.58;
      sheenRoughness = 0.76;
      normalScale = 0.34;
      repeat = 4;
      strength = 1.75;
      heightFn = (x, y) => {
        const ribV = Math.sin((x / 8) * Math.PI * 2) * 0.34;
        const chevron = Math.sin(((y + Math.abs((x % 8) - 4)) / 6) * Math.PI * 2) * 0.22;
        return 0.5 + ribV + chevron * 0.45 + (deterministicNoise(x, y, 51) - 0.5) * 0.06;
      };
      roughFn = (_x, _y, h) => 0.86 + (0.5 - h) * 0.14;
      break;

    case 'denim':
      baseRoughness = 0.82;
      sheen = 0.26;
      sheenRoughness = 0.62;
      normalScale = 0.28;
      repeat = 6;
      strength = 1.5;
      heightFn = (x, y) => {
        const twill = Math.sin(((x + y) / 5) * Math.PI * 2) * 0.34;
        const cross = Math.sin((y / 3) * Math.PI * 2) * 0.1;
        return 0.5 + twill + cross + (deterministicNoise(x, y, 61) - 0.5) * 0.08;
      };
      roughFn = (_x, _y, h) => 0.82 + (0.5 - h) * 0.14;
      break;

    case 'leather':
      baseRoughness = 0.42;
      metalness = 0.08;
      sheen = 0.14;
      sheenRoughness = 0.35;
      normalScale = 0.32;
      repeat = 5;
      strength = 1.6;
      heightFn = (x, y) => {
        const cellX = Math.floor(x / 4);
        const cellY = Math.floor(y / 4);
        const gx = (x % 4) - 1.5;
        const gy = (y % 4) - 1.5;
        const jitter = deterministicNoise(cellX, cellY, 71) * 0.28;
        const dome = Math.max(0, 1 - (gx * gx + gy * gy) * 0.28);
        return 0.38 + dome * (0.4 + jitter);
      };
      roughFn = (_x, _y, h) => 0.44 + (0.6 - h) * 0.18;
      break;

    case 'suede':
      baseRoughness = 0.78;
      metalness = 0.02;
      sheen = 0.68;
      sheenRoughness = 0.64;
      normalScale = 0.24;
      repeat = 5;
      strength = 1.2;
      heightFn = (x, y) => {
        const streak = deterministicNoise(x, Math.floor(y * 0.5), 81) * 0.35;
        const nap = deterministicNoise(x, y, 83) * 0.22;
        return 0.32 + streak + nap;
      };
      roughFn = (_x, _y, h) => 0.78 + (0.5 - h) * 0.14;
      break;

    case 'silk_jacquard':
      baseRoughness = 0.48;
      metalness = 0.1;
      sheen = 0.72;
      sheenRoughness = 0.38;
      normalScale = 0.22;
      repeat = 5;
      strength = 1.25;
      heightFn = (x, y) => {
        const arc = Math.sin(Math.hypot((x % 16) - 8, (y % 16) - 8) * 1.1) * 0.24;
        const satin = Math.sin((y / 3) * Math.PI * 2) * 0.1;
        return 0.5 + arc + satin;
      };
      roughFn = (_x, _y, h) => 0.48 + (0.5 - h) * 0.16;
      break;
  }

  const maps = buildHeightfieldMaps(size, heightFn, roughFn, repeat, strength);
  const result: FabricMapSet = {
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    normalScale,
    baseRoughness,
    metalness,
    sheen,
    sheenRoughness,
  };
  mapSetCache.set(fabricClass, result);
  return result;
}

export interface GarmentMaterialOptions {
  colorHex?: string;
  useFabricPrint?: boolean;
  side?: THREE.Side;
  isSoftwareGl?: boolean;
  maxAnisotropy?: number;
  lodTier?: LodLevel;
}

/**
 * Creates or retrieves a pooled fabric material calibrated to the product's textile class and LOD tier:
 * - LOD 0: MeshPhysicalMaterial (HW) / MeshStandardMaterial (SW) with procedural normal/roughness maps & sheen
 * - LOD 1: MeshStandardMaterial with diffuse print texture and calibrated roughness/metalness (no normal/roughness/sheen)
 * - LOD 2: Lightweight MeshLambertMaterial preserving diffuse garment color for distant 3D silhouettes
 */
export function createGarmentMaterial(
  product: Product,
  options: GarmentMaterialOptions = {},
): THREE.Material {
  const colorHex = options.colorHex || product.garment3d.baseColorHex;
  const usePrint = options.useFabricPrint !== false;
  const side = options.side ?? THREE.FrontSide;
  const isSw = Boolean(options.isSoftwareGl);
  const lodTier: LodLevel = options.lodTier ?? 0;
  const fabricClass = inferFabricMaterialClass(product);
  const key = `${product.id}::L${lodTier}::${fabricClass}::${colorHex}::${usePrint ? 'P' : 'S'}::${side}::${isSw ? 'SW' : 'HW'}`;

  const existing = garmentMaterialPool.get(key);
  if (existing) return existing;

  const maps = getFabricMapSet(fabricClass);
  const roughness = Math.min(0.95, Math.max(0.32, (product.garment3d.roughness + maps.baseRoughness) * 0.5));
  const metalness = fabricClass === 'leather' ? 0.09 : Math.min(0.14, product.garment3d.metalness);

  let mat: THREE.Material;
  if (lodTier === 2) {
    mat = new THREE.MeshLambertMaterial({
      color: colorHex,
      side,
    });
  } else if (lodTier === 1) {
    const map = usePrint
      ? getGarmentFabricTexture(product, colorHex, options.maxAnisotropy ?? 1)
      : null;
    mat = new THREE.MeshStandardMaterial({
      color: usePrint ? '#FFFFFF' : colorHex,
      map,
      roughness,
      metalness,
      side,
    });
  } else if (!isSw) {
    const map = usePrint
      ? getGarmentFabricTexture(product, colorHex, options.maxAnisotropy ?? 1)
      : null;
    mat = new THREE.MeshPhysicalMaterial({
      color: usePrint ? '#FFFFFF' : colorHex,
      map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(maps.normalScale, maps.normalScale),
      roughnessMap: maps.roughnessMap,
      roughness,
      metalness,
      sheen: maps.sheen,
      sheenRoughness: maps.sheenRoughness,
      sheenColor: new THREE.Color(usePrint ? '#EAE4DA' : colorHex).lerp(new THREE.Color('#FFFFFF'), 0.45),
      side,
    });
  } else {
    const map = usePrint
      ? getGarmentFabricTexture(product, colorHex, options.maxAnisotropy ?? 1)
      : null;
    mat = new THREE.MeshStandardMaterial({
      color: usePrint ? '#FFFFFF' : colorHex,
      map,
      normalMap: maps.normalMap,
      normalScale: new THREE.Vector2(maps.normalScale, maps.normalScale),
      roughnessMap: maps.roughnessMap,
      roughness,
      metalness,
      side,
    });
  }

  mat.userData.sharedResource = true;
  garmentMaterialPool.set(key, mat);
  return mat;
}

/**
 * Pooled solid fabric material for collars, cuffs, pockets, folds, and trims across LOD 0/1/2.
 */
export function createFabricTrimMaterial(
  colorHex: string,
  fabricClass: FabricMaterialClass,
  isSoftwareGl = false,
  side: THREE.Side = THREE.FrontSide,
  lodTier: LodLevel = 0,
): THREE.Material {
  const key = `trim::L${lodTier}::${fabricClass}::${colorHex}::${side}::${isSoftwareGl ? 'SW' : 'HW'}`;
  const existing = garmentMaterialPool.get(key);
  if (existing) return existing;

  let mat: THREE.Material;
  if (lodTier === 2) {
    mat = new THREE.MeshLambertMaterial({
      color: colorHex,
      side,
    });
  } else {
    const maps = getFabricMapSet(fabricClass);
    if (lodTier === 1) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: maps.baseRoughness,
        metalness: maps.metalness,
        side,
      });
    } else if (isSoftwareGl) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(maps.normalScale, maps.normalScale),
        roughnessMap: maps.roughnessMap,
        roughness: maps.baseRoughness,
        metalness: maps.metalness,
        side,
      });
    } else {
      mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        normalMap: maps.normalMap,
        normalScale: new THREE.Vector2(maps.normalScale, maps.normalScale),
        roughnessMap: maps.roughnessMap,
        roughness: maps.baseRoughness,
        metalness: maps.metalness,
        sheen: maps.sheen * 0.85,
        sheenRoughness: maps.sheenRoughness,
        sheenColor: new THREE.Color(colorHex).lerp(new THREE.Color('#FFFFFF'), 0.35),
        side,
      });
    }
  }

  mat.userData.sharedResource = true;
  garmentMaterialPool.set(key, mat);
  return mat;
}

/**
 * Explicitly disposes pooled fabric normal/roughness maps and PBR materials.
 */
export function disposeFabricMaterialsCache(): void {
  for (const mat of garmentMaterialPool.values()) {
    mat.dispose();
  }
  garmentMaterialPool.clear();

  for (const set of mapSetCache.values()) {
    set.normalMap.dispose();
    set.roughnessMap.dispose();
  }
  mapSetCache.clear();
}
