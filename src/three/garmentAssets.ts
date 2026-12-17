import * as THREE from 'three';
import type { Product } from '../types/domain';
import {
  buildProductAssetManifestEntry,
  inferFabricMaterialClass,
  type FabricMaterialClass,
  type HangingGarmentCategory,
} from '../utils/garmentPhysics';
import type { LodLevel } from '../utils/lodSystem';
import { createFabricTrimMaterial, createGarmentMaterial } from './fabricMaterials';

interface TieredGarmentGeos {
  hangerHookGeo: THREE.TubeGeometry;
  hangerShoulderGeo: THREE.BufferGeometry;
  hangerCollarGeo?: THREE.CylinderGeometry;
  hangerTrouserBarGeo: THREE.CylinderGeometry;
  hangerDropArmGeo?: THREE.CylinderGeometry;
  torsoGeos: Map<string, THREE.BufferGeometry>;
  sleeveLongLeft: THREE.BufferGeometry;
  sleeveLongRight: THREE.BufferGeometry;
  sleeveShortLeft: THREE.BufferGeometry;
  sleeveShortRight: THREE.BufferGeometry;
  sleeveHaoriLeft: THREE.BufferGeometry;
  sleeveHaoriRight: THREE.BufferGeometry;
  trouserFoldGeo: THREE.BufferGeometry;
  foldedPieceGeo: THREE.BufferGeometry;
  foldedCollarGeo?: THREE.ExtrudeGeometry;
  beltCoilGeo: THREE.BufferGeometry;
  shoeSoleGeo: THREE.BufferGeometry;
  shoeWeltGeo?: THREE.ExtrudeGeometry;
  shoeVampGeo: THREE.SphereGeometry;
  hoodDrapedGeo: THREE.BufferGeometry;
  kangarooPocketGeo?: THREE.ExtrudeGeometry;
  cargoPocketGeo?: THREE.ExtrudeGeometry;
  lapelGeo?: THREE.ExtrudeGeometry;
}

const cachedGeosByTier = new Map<LodLevel, TieredGarmentGeos>();
const sharedUtilityMaterials = new Map<string, THREE.Material>();

function markSharedGeo<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.sharedResource = true;
  return geo;
}

function getSharedSimpleMat(
  key: string,
  colorHex: string,
  lodTier: LodLevel,
  roughness = 0.7,
  metalness = 0.08,
): THREE.Material {
  const fullKey = `${key}::L${lodTier}::${colorHex}`;
  const existing = sharedUtilityMaterials.get(fullKey);
  if (existing) return existing;

  const mat =
    lodTier === 2
      ? new THREE.MeshLambertMaterial({ color: colorHex })
      : new THREE.MeshStandardMaterial({ color: colorHex, roughness, metalness });
  mat.userData.sharedResource = true;
  sharedUtilityMaterials.set(fullKey, mat);
  return mat;
}

function buildHangingTorsoGeo(
  length: number,
  topWidth: number,
  hemWidth: number,
  depthBase: number,
  foldCount: number,
  foldDepth: number,
  splitFront: boolean,
  tier: LodLevel,
): THREE.BufferGeometry {
  const ySegs = tier === 0 ? 16 : tier === 1 ? 6 : 2;
  const rSegs = tier === 0 ? 32 : tier === 1 ? 14 : 8;
  const startAngle = splitFront ? 0.22 : -Math.PI;
  const sweepAngle = splitFront ? Math.PI * 2 - 0.44 : Math.PI * 2;
  const geo = new THREE.CylinderGeometry(1, 1, length, rSegs, ySegs, true, startAngle, sweepAngle);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i);
    const rawY = pos.getY(i);
    const rawZ = pos.getZ(i);

    const t = Math.max(0, Math.min(1, 0.5 - rawY / length));
    const angle = Math.atan2(rawX, rawZ);

    const shoulderBlend = Math.max(0, Math.min(1, t / 0.14));
    const collarTaper = 0.34 + 0.66 * Math.pow(shoulderBlend, 0.62);
    const widthAtT = (topWidth * (1 - t) + hemWidth * t) * collarTaper;

    const chestBulge = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.018;
    const depthAtT = depthBase * (0.48 + 0.52 * Math.pow(shoulderBlend, 0.7)) + chestBulge;

    const foldEnv = tier === 2 ? 0 : Math.pow(Math.max(0, (t - 0.12) / 0.88), 1.25);
    const foldWave =
      tier === 2
        ? 0
        : Math.sin(angle * foldCount + 0.35) * foldDepth * foldEnv +
          Math.cos(angle * (foldCount - 2)) * (foldDepth * 0.42) * foldEnv;

    const x = rawX * (widthAtT + Math.abs(foldWave) * 0.18);
    const shoulderDrop = t < 0.24 ? -Math.pow(Math.abs(rawX), 1.55) * 0.062 * (1 - t / 0.24) : 0;
    const y = -0.064 - t * length + shoulderDrop;
    const zSign = rawZ >= 0 ? 1 : -1;
    const z = rawZ * depthAtT + zSign * foldWave;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return markSharedGeo(geo);
}

function buildDrapedSleeveGeo(side: -1 | 1, isShort: boolean, tier: LodLevel): THREE.BufferGeometry {
  if (tier === 2) {
    // Contoured 3D angled sleeve cylinder (low poly 3D tube, never a flat plane)
    const len = isShort ? 0.16 : 0.46;
    const geo = new THREE.CylinderGeometry(0.044, 0.036, len, 5, 1);
    geo.scale(1, 1, 0.72);
    geo.rotateZ(side * (isShort ? 0.38 : 0.12));
    geo.translate(
      side * (isShort ? 0.205 : 0.21),
      isShort ? -0.205 : -0.355,
      0.008,
    );
    geo.computeVertexNormals();
    return markSharedGeo(geo);
  }

  const tubularSegs = isShort ? (tier === 0 ? 10 : 5) : tier === 0 ? 14 : 6;
  const radialSegs = tier === 0 ? 12 : 6;

  if (isShort) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.178, -0.132, 0.0),
      new THREE.Vector3(side * 0.214, -0.198, 0.006),
      new THREE.Vector3(side * 0.236, -0.278, 0.01),
    ]);
    const tube = new THREE.TubeGeometry(curve, tubularSegs, 0.052, radialSegs, false);
    const pos = tube.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setZ(i, pos.getZ(i) * 0.68);
    }
    tube.computeVertexNormals();
    return markSharedGeo(tube);
  }

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.18, -0.132, 0.0),
    new THREE.Vector3(side * 0.222, -0.265, 0.008),
    new THREE.Vector3(side * 0.228, -0.45, 0.014),
    new THREE.Vector3(side * 0.22, -0.61, 0.018),
  ]);
  const tube = new THREE.TubeGeometry(curve, tubularSegs, 0.049, radialSegs, false);
  const pos = tube.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setZ(i, pos.getZ(i) * 0.72);
  }
  tube.computeVertexNormals();
  return markSharedGeo(tube);
}

function buildHaoriDropSleeveGeo(side: -1 | 1, tier: LodLevel): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(side * 0.145, -0.04);
  shape.lineTo(side * 0.155, -0.34);
  shape.lineTo(side * 0.02, -0.36);
  shape.lineTo(0, -0.21);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.072,
    bevelEnabled: tier < 2,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: tier === 0 ? 2 : 1,
    curveSegments: tier === 0 ? 6 : 2,
  });
  geo.translate(side * 0.215, -0.128, -0.036);
  return markSharedGeo(geo);
}

function buildFoldedTrousersOverBarGeo(tier: LodLevel): THREE.BufferGeometry {
  const wSegs = tier === 0 ? 6 : tier === 1 ? 3 : 1;
  const hSegs = tier === 0 ? 18 : tier === 1 ? 6 : 2;
  const dSegs = tier === 0 ? 4 : tier === 1 ? 2 : 1;
  const geo = new THREE.BoxGeometry(0.32, 0.62, 0.095, wSegs, hSegs, dSegs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, 0.5 - y / 0.62));
    const centerSplit = tier === 0 ? Math.exp(-(x * x) / 0.0012) * 0.012 : 0;
    const flare = 1 - t * 0.14;
    x *= flare;
    if (t < 0.12) {
      const bend = 1 - t / 0.12;
      z *= 0.62 + bend * 0.25;
      y = -0.155 - t * 0.62 - Math.abs(z) * 0.16;
    } else {
      z *= 0.62 - t * 0.16;
      z += (z >= 0 ? -1 : 1) * centerSplit;
      y = -0.155 - t * 0.62;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return markSharedGeo(geo);
}

function getTieredAssetGeos(tier: LodLevel): TieredGarmentGeos {
  const cached = cachedGeosByTier.get(tier);
  if (cached) return cached;

  const hookCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.029, -0.005, 0),
    new THREE.Vector3(-0.024, 0.028, 0),
    new THREE.Vector3(0.0, 0.034, 0),
    new THREE.Vector3(0.025, 0.025, 0),
    new THREE.Vector3(0.021, -0.008, 0),
    new THREE.Vector3(0.003, -0.04, 0),
    new THREE.Vector3(0.0, -0.095, 0),
  ]);
  const hangerHookGeo = markSharedGeo(
    new THREE.TubeGeometry(
      hookCurve,
      tier === 0 ? 18 : tier === 1 ? 9 : 6,
      0.0046,
      tier === 0 ? 8 : tier === 1 ? 5 : 4,
      false,
    ),
  );

  const shoulderCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.172, -0.178, 0.006),
    new THREE.Vector3(-0.102, -0.14, 0.002),
    new THREE.Vector3(0, -0.098, 0.0),
    new THREE.Vector3(0.102, -0.14, 0.002),
    new THREE.Vector3(0.172, -0.178, 0.006),
  ]);
  const hangerShoulderGeo = markSharedGeo(
    new THREE.TubeGeometry(
      shoulderCurve,
      tier === 0 ? 20 : tier === 1 ? 10 : 5,
      0.008,
      tier === 0 ? 10 : tier === 1 ? 6 : 4,
      false,
    ),
  );

  const hangerCollarGeo =
    tier === 0 ? markSharedGeo(new THREE.CylinderGeometry(0.011, 0.013, 0.016, 10)) : undefined;

  const hangerTrouserBarGeo = markSharedGeo(
    new THREE.CylinderGeometry(0.0075, 0.0075, 0.37, tier === 0 ? 10 : 6),
  );
  hangerTrouserBarGeo.rotateZ(Math.PI / 2);

  const hangerDropArmGeo =
    tier === 0 ? markSharedGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.064, 6)) : undefined;

  // Folded garment profile (3D silhouette preserved across all 3 tiers; bevel/curve reduced by tier)
  const fShape = new THREE.Shape();
  const fw = 0.165;
  const fd = 0.195;
  fShape.moveTo(-fw + 0.03, -fd);
  fShape.lineTo(fw - 0.03, -fd);
  fShape.quadraticCurveTo(fw, -fd, fw, -fd + 0.03);
  fShape.lineTo(fw, fd - 0.03);
  fShape.quadraticCurveTo(fw, fd, fw - 0.03, fd);
  fShape.lineTo(-fw + 0.03, fd);
  fShape.quadraticCurveTo(-fw, fd, -fw, fd - 0.03);
  fShape.lineTo(-fw, -fd + 0.03);
  fShape.quadraticCurveTo(-fw, -fd, -fw + 0.03, -fd);

  const foldedPieceGeo = markSharedGeo(
    new THREE.ExtrudeGeometry(fShape, {
      depth: tier === 2 ? 0.048 : 0.036,
      bevelEnabled: tier < 2,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: tier === 0 ? 3 : 1,
      curveSegments: tier === 0 ? 8 : tier === 1 ? 3 : 2,
    }),
  );
  foldedPieceGeo.rotateX(Math.PI / 2);

  let foldedCollarGeo: THREE.ExtrudeGeometry | undefined;
  if (tier < 2) {
    const cShape = new THREE.Shape();
    cShape.moveTo(-0.075, 0);
    cShape.lineTo(0.075, 0);
    cShape.lineTo(0.045, 0.055);
    cShape.lineTo(0, 0.025);
    cShape.lineTo(-0.045, 0.055);
    cShape.closePath();
    foldedCollarGeo = markSharedGeo(
      new THREE.ExtrudeGeometry(cShape, {
        depth: 0.012,
        bevelEnabled: tier === 0,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2,
      }),
    );
    foldedCollarGeo.rotateX(-Math.PI / 2);
  }

  let beltCoilGeo: THREE.BufferGeometry;
  if (tier === 2) {
    const tGeo = new THREE.TorusGeometry(0.095, 0.016, 5, 10);
    tGeo.rotateX(Math.PI / 2);
    tGeo.scale(1, 2.2, 1);
    tGeo.translate(0, 0.025, 0);
    beltCoilGeo = markSharedGeo(tGeo);
  } else {
    const coilPts: THREE.Vector3[] = [];
    const turns = 2.15;
    const steps = tier === 0 ? 64 : 26;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const ang = u * Math.PI * 2 * turns;
      const rad = 0.058 + u * 0.056;
      coilPts.push(new THREE.Vector3(Math.cos(ang) * rad, 0.02, Math.sin(ang) * rad));
    }
    beltCoilGeo = markSharedGeo(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(coilPts),
        tier === 0 ? 56 : 22,
        0.0065,
        tier === 0 ? 8 : 5,
        false,
      ),
    );
    beltCoilGeo.scale(1, 2.75, 1);
  }

  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.044, -0.092);
  soleShape.quadraticCurveTo(-0.052, -0.02, -0.046, 0.042);
  soleShape.quadraticCurveTo(-0.056, 0.102, -0.042, 0.15);
  soleShape.quadraticCurveTo(0, 0.18, 0.042, 0.15);
  soleShape.quadraticCurveTo(0.056, 0.102, 0.046, 0.042);
  soleShape.quadraticCurveTo(0.052, -0.02, 0.044, -0.092);
  soleShape.quadraticCurveTo(0, -0.114, -0.044, -0.092);

  const shoeSoleGeo = markSharedGeo(
    new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.022,
      bevelEnabled: tier < 2,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: tier === 0 ? 2 : 1,
      curveSegments: tier === 0 ? 12 : tier === 1 ? 5 : 3,
    }),
  );
  shoeSoleGeo.rotateX(Math.PI / 2);

  let shoeWeltGeo: THREE.ExtrudeGeometry | undefined;
  if (tier === 0) {
    shoeWeltGeo = markSharedGeo(
      new THREE.ExtrudeGeometry(soleShape, {
        depth: 0.006,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.007,
        bevelSegments: 2,
        curveSegments: 12,
      }),
    );
    shoeWeltGeo.rotateX(Math.PI / 2);
  }

  const shoeVampGeo = markSharedGeo(
    new THREE.SphereGeometry(
      0.056,
      tier === 0 ? 16 : tier === 1 ? 9 : 6,
      tier === 0 ? 12 : tier === 1 ? 6 : 4,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.58,
    ),
  );
  shoeVampGeo.scale(0.95, 0.85, 1.98);

  const hoodPts = [
    new THREE.Vector2(0.072, 0.0),
    new THREE.Vector2(0.118, 0.04),
    new THREE.Vector2(0.108, 0.095),
    new THREE.Vector2(0.068, 0.125),
  ];
  const hoodDrapedGeo = markSharedGeo(
    new THREE.LatheGeometry(
      hoodPts,
      tier === 0 ? 16 : tier === 1 ? 8 : 5,
      Math.PI * 0.35,
      Math.PI * 1.3,
    ),
  );

  let kangarooPocketGeo: THREE.ExtrudeGeometry | undefined;
  let cargoPocketGeo: THREE.ExtrudeGeometry | undefined;
  let lapelGeo: THREE.ExtrudeGeometry | undefined;

  if (tier < 2) {
    const kShape = new THREE.Shape();
    kShape.moveTo(-0.115, 0);
    kShape.lineTo(0.115, 0);
    kShape.lineTo(0.098, 0.125);
    kShape.lineTo(0.06, 0.148);
    kShape.lineTo(-0.06, 0.148);
    kShape.lineTo(-0.098, 0.125);
    kShape.closePath();
    kangarooPocketGeo = markSharedGeo(
      new THREE.ExtrudeGeometry(kShape, {
        depth: 0.018,
        bevelEnabled: tier === 0,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2,
      }),
    );

    const pShape = new THREE.Shape();
    pShape.moveTo(-0.048, -0.072);
    pShape.lineTo(0.048, -0.072);
    pShape.lineTo(0.048, 0.068);
    pShape.lineTo(-0.048, 0.068);
    pShape.closePath();
    cargoPocketGeo = markSharedGeo(
      new THREE.ExtrudeGeometry(pShape, {
        depth: 0.018,
        bevelEnabled: tier === 0,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );

    const lShape = new THREE.Shape();
    lShape.moveTo(0, 0);
    lShape.lineTo(0.056, 0.015);
    lShape.lineTo(0.044, 0.44);
    lShape.lineTo(0.006, 0.46);
    lShape.closePath();
    lapelGeo = markSharedGeo(
      new THREE.ExtrudeGeometry(lShape, {
        depth: 0.012,
        bevelEnabled: tier === 0,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
      }),
    );
  }

  const builtTier: TieredGarmentGeos = {
    hangerHookGeo,
    hangerShoulderGeo,
    hangerCollarGeo,
    hangerTrouserBarGeo,
    hangerDropArmGeo,
    torsoGeos: new Map(),
    sleeveLongLeft: buildDrapedSleeveGeo(-1, false, tier),
    sleeveLongRight: buildDrapedSleeveGeo(1, false, tier),
    sleeveShortLeft: buildDrapedSleeveGeo(-1, true, tier),
    sleeveShortRight: buildDrapedSleeveGeo(1, true, tier),
    sleeveHaoriLeft: buildHaoriDropSleeveGeo(-1, tier),
    sleeveHaoriRight: buildHaoriDropSleeveGeo(1, tier),
    trouserFoldGeo: buildFoldedTrousersOverBarGeo(tier),
    foldedPieceGeo,
    foldedCollarGeo,
    beltCoilGeo,
    shoeSoleGeo,
    shoeWeltGeo,
    shoeVampGeo,
    hoodDrapedGeo,
    kangarooPocketGeo,
    cargoPocketGeo,
    lapelGeo,
  };
  cachedGeosByTier.set(tier, builtTier);
  return builtTier;
}

function getTorsoGeoForCategory(cat: HangingGarmentCategory, tier: LodLevel): THREE.BufferGeometry {
  const geos = getTieredAssetGeos(tier);
  const existing = geos.torsoGeos.get(cat);
  if (existing) return existing;

  let built: THREE.BufferGeometry;
  switch (cat) {
    case 'coat':
      built = buildHangingTorsoGeo(0.92, 0.215, 0.258, 0.068, 6, 0.015, true, tier);
      break;
    case 'haori':
      built = buildHangingTorsoGeo(0.84, 0.228, 0.278, 0.07, 7, 0.017, true, tier);
      break;
    case 'jacket':
      built = buildHangingTorsoGeo(0.68, 0.212, 0.225, 0.066, 6, 0.013, true, tier);
      break;
    case 'hoodie':
      built = buildHangingTorsoGeo(0.7, 0.222, 0.232, 0.072, 8, 0.016, false, tier);
      break;
    case 'oversized_tshirt':
      built = buildHangingTorsoGeo(0.69, 0.226, 0.244, 0.062, 9, 0.016, false, tier);
      break;
    case 'tshirt':
    case 'polo':
      built = buildHangingTorsoGeo(0.65, 0.205, 0.216, 0.056, 9, 0.014, false, tier);
      break;
    case 'knitwear':
      built = buildHangingTorsoGeo(0.67, 0.208, 0.22, 0.064, 8, 0.014, false, tier);
      break;
    case 'shirt':
    default:
      built = buildHangingTorsoGeo(0.7, 0.206, 0.222, 0.055, 8, 0.013, false, tier);
      break;
  }

  geos.torsoGeos.set(cat, built);
  return built;
}

/**
 * Creates a multi-part 3D clothes hanger whose curved bronze hook wraps flush around
 * a cylindrical rail centered at `(0, 0, 0)`. Supports LOD 0 / 1 / 2.
 */
export function createRealisticHanger(
  variant: 'walnut_bronze' | 'matte_bronze' | 'walnut_trouser_bar',
  bronzeMat: THREE.Material,
  walnutMat: THREE.Material,
  matteSteelMat: THREE.Material,
  lodTier: LodLevel = 0,
): THREE.Group {
  const geos = getTieredAssetGeos(lodTier);
  const grp = new THREE.Group();

  const hook = new THREE.Mesh(geos.hangerHookGeo, bronzeMat);
  grp.add(hook);

  if (lodTier === 0 && geos.hangerCollarGeo) {
    const collar = new THREE.Mesh(geos.hangerCollarGeo, bronzeMat);
    collar.position.set(0, -0.078, 0);
    grp.add(collar);
  }

  const shoulderMat = variant === 'matte_bronze' ? matteSteelMat : walnutMat;
  const shoulders = new THREE.Mesh(geos.hangerShoulderGeo, shoulderMat);
  grp.add(shoulders);

  if (variant === 'walnut_trouser_bar') {
    if (lodTier === 0 && geos.hangerDropArmGeo) {
      ([-0.18, 0.18] as const).forEach((dx) => {
        const drop = new THREE.Mesh(geos.hangerDropArmGeo!, bronzeMat);
        drop.position.set(dx, -0.152, 0.012);
        grp.add(drop);
      });
    }
    const bar = new THREE.Mesh(geos.hangerTrouserBarGeo, walnutMat);
    bar.position.set(0, -0.175, 0.012);
    grp.add(bar);
  }

  return grp;
}

export interface HangingGarmentResult {
  group: THREE.Group;
  swayStiffness: number;
  swayDamping: number;
}

/**
 * Builds a category-specific 3D hanging garment physically mounted on a 3D hanger
 * with pivot at `(0, 0, 0)` (rack rail center height). Always preserves 3D silhouette across LOD 0 / 1 / 2.
 */
export function createHangingGarmentMesh(
  product: Product,
  options: {
    colorHex?: string;
    isSoftwareGl?: boolean;
    bronzeMat?: THREE.Material;
    walnutMat?: THREE.Material;
    matteSteelMat?: THREE.Material;
    omitHook?: boolean;
    lodTier?: LodLevel;
  } = {},
): HangingGarmentResult {
  const lodTier: LodLevel = options.lodTier ?? 0;
  const geos = getTieredAssetGeos(lodTier);
  const isSw = Boolean(options.isSoftwareGl);
  const colorHex = options.colorHex || product.garment3d.baseColorHex;
  const manifest = buildProductAssetManifestEntry(product);
  const cat = manifest.hangingCategory;

  const bronzeMat =
    options.bronzeMat || getSharedSimpleMat('bronze', '#B58E58', lodTier, 0.28, 0.78);
  const walnutMat =
    options.walnutMat || getSharedSimpleMat('walnut', '#4B3221', lodTier, 0.52, 0.06);
  const matteSteelMat =
    options.matteSteelMat || getSharedSimpleMat('matteSteel', '#1B1C20', lodTier, 0.42, 0.55);

  const root = new THREE.Group();
  root.userData.productId = product.id;
  root.userData.colorHex = colorHex;

  if (!options.omitHook) {
    const hanger = createRealisticHanger(
      manifest.hangerType,
      bronzeMat,
      walnutMat,
      matteSteelMat,
      lodTier,
    );
    root.add(hanger);
  }

  const isBottom = cat === 'trousers' || cat === 'cargo' || cat === 'jeans';
  const bodyPrintMat = createGarmentMaterial(product, {
    colorHex,
    useFabricPrint: true,
    side: THREE.DoubleSide,
    isSoftwareGl: isSw,
    lodTier,
  });
  const solidClothMat = createFabricTrimMaterial(
    colorHex,
    manifest.fabricClass,
    isSw,
    THREE.DoubleSide,
    lodTier,
  );
  const accentHex = product.garment3d.secondaryColorHex || '#B91C1C';
  const trimMat = createFabricTrimMaterial(
    accentHex,
    manifest.fabricClass,
    isSw,
    THREE.FrontSide,
    lodTier,
  );
  const innerDarkMat = getSharedSimpleMat('innerDark', '#101114', lodTier, 0.92, 0.02);
  const castShadows = lodTier === 0 && !isSw;

  if (isBottom) {
    const drapedTrouser = new THREE.Mesh(geos.trouserFoldGeo, bodyPrintMat);
    drapedTrouser.position.z = 0.012;
    drapedTrouser.castShadow = castShadows;
    root.add(drapedTrouser);

    if (lodTier < 2) {
      if (cat === 'cargo' && geos.cargoPocketGeo) {
        ([-0.082, 0.082] as const).forEach((px) => {
          const pocket = new THREE.Mesh(geos.cargoPocketGeo!, solidClothMat);
          pocket.position.set(px, -0.44, 0.036);
          root.add(pocket);
        });
      } else if (cat === 'jeans' && lodTier === 0) {
        const topRivet = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 8), bronzeMat);
        topRivet.rotation.x = Math.PI / 2;
        topRivet.position.set(0.06, -0.21, 0.044);
        root.add(topRivet);
      }
    }

    return {
      group: root,
      swayStiffness: manifest.swayStiffness,
      swayDamping: manifest.swayDamping,
    };
  }

  // Sculpted 3D Torso Shell draped naturally from hanger shoulders (never a flat quad at any tier)
  const torsoMesh = new THREE.Mesh(getTorsoGeoForCategory(cat, lodTier), bodyPrintMat);
  torsoMesh.castShadow = castShadows;
  root.add(torsoMesh);

  if (lodTier === 0) {
    const neckHollow = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.064, 0.025, 16), innerDarkMat);
    neckHollow.scale.set(1.0, 1.0, 0.56);
    neckHollow.position.set(0, -0.072, 0);
    root.add(neckHollow);
  }

  // 3D Sleeves matching garment cut across all 3 LOD levels
  const isShortSleeve = cat === 'tshirt' || cat === 'oversized_tshirt' || cat === 'polo';
  if (cat === 'haori') {
    const leftHaori = new THREE.Mesh(geos.sleeveHaoriLeft, solidClothMat);
    const rightHaori = new THREE.Mesh(geos.sleeveHaoriRight, solidClothMat);
    leftHaori.castShadow = castShadows;
    rightHaori.castShadow = castShadows;
    root.add(leftHaori, rightHaori);

    if (lodTier === 0) {
      ([-1, 1] as const).forEach((s) => {
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.082), trimMat);
        cuff.position.set(s * 0.352, -0.315, 0);
        root.add(cuff);
      });
    }
  } else {
    const sLeft = new THREE.Mesh(isShortSleeve ? geos.sleeveShortLeft : geos.sleeveLongLeft, solidClothMat);
    const sRight = new THREE.Mesh(isShortSleeve ? geos.sleeveShortRight : geos.sleeveLongRight, solidClothMat);
    sLeft.castShadow = castShadows;
    sRight.castShadow = castShadows;
    root.add(sLeft, sRight);

    if (lodTier === 0 && !isShortSleeve && (cat === 'hoodie' || cat === 'knitwear' || cat === 'jacket')) {
      ([-1, 1] as const).forEach((s) => {
        const ribCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.048, 12), solidClothMat);
        ribCuff.scale.set(1, 1, 0.78);
        ribCuff.position.set(s * 0.232, -0.618, 0.02);
        root.add(ribCuff);
      });
    }
  }

  // Category silhouette landmarks (LOD 0 = full trim+buttons; LOD 1 = primary collars/hoods/lapels; LOD 2 = hood+haori trim)
  if (lodTier === 0 && (cat === 'tshirt' || cat === 'oversized_tshirt')) {
    const ribCrew = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.011, 8, 20), solidClothMat);
    ribCrew.scale.set(1.0, 0.56, 1.0);
    ribCrew.rotation.x = Math.PI / 2 + 0.16;
    ribCrew.position.set(0, -0.076, 0.004);
    root.add(ribCrew);
  } else if (lodTier < 2 && (cat === 'polo' || cat === 'shirt')) {
    const collarBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.082, 0.04, lodTier === 0 ? 16 : 8, 1, true),
      solidClothMat,
    );
    collarBand.scale.set(1.02, 1, 0.62);
    collarBand.position.set(0, -0.068, 0.002);
    root.add(collarBand);

    if (lodTier === 0) {
      ([-1, 1] as const).forEach((s) => {
        const point = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.044, 0.01), solidClothMat);
        point.position.set(s * 0.042, -0.095, 0.046);
        point.rotation.set(0.18, s * 0.28, s * -0.45);
        root.add(point);
      });

      if (cat === 'shirt') {
        const pearlMat = getSharedSimpleMat('pearl', '#F5EFE4', lodTier, 0.2, 0.12);
        for (let b = 0; b < 5; b++) {
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), pearlMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(0, -0.14 - b * 0.1, 0.068);
          root.add(btn);
        }
      }
    }
  } else if (cat === 'hoodie') {
    const hood = new THREE.Mesh(geos.hoodDrapedGeo, solidClothMat);
    hood.position.set(0, -0.078, -0.024);
    root.add(hood);

    if (lodTier === 0 && geos.kangarooPocketGeo) {
      const kPocket = new THREE.Mesh(geos.kangarooPocketGeo, solidClothMat);
      kPocket.position.set(0, -0.58, 0.066);
      root.add(kPocket);
    }
  } else if (lodTier < 2 && cat === 'knitwear') {
    const turtleNeck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.082, 0.072, lodTier === 0 ? 18 : 8),
      solidClothMat,
    );
    turtleNeck.scale.set(1.0, 1, 0.64);
    turtleNeck.position.set(0, -0.052, 0);
    root.add(turtleNeck);
  } else if (cat === 'coat' || cat === 'haori' || (cat === 'jacket' && product.garment3d.style === 'blazer')) {
    const isLongCoat = cat === 'coat' || cat === 'haori';
    const lapelMat = cat === 'haori' ? trimMat : solidClothMat;
    if (lodTier < 2 && geos.lapelGeo) {
      ([-1, 1] as const).forEach((s) => {
        const lapel = new THREE.Mesh(geos.lapelGeo!, lapelMat);
        lapel.scale.set(s > 0 ? 0.72 : -0.72, isLongCoat ? 1.15 : 0.85, 0.85);
        lapel.position.set(s * 0.044, isLongCoat ? -0.59 : -0.45, 0.058);
        lapel.rotation.set(-0.04, s * -0.18, s * -0.05);
        root.add(lapel);
      });
    } else if (cat === 'haori') {
      // Compact 3D lapel band at LOD 2 preserves crimson-on-charcoal recognition from across the hall
      const lapelStrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.56, 0.032), lapelMat);
      lapelStrip.position.set(0, -0.44, 0.058);
      root.add(lapelStrip);
    }
    if (lodTier === 0) {
      if (cat === 'haori') {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.012), trimMat);
        tie.position.set(0, -0.34, 0.072);
        root.add(tie);
      } else {
        for (let b = 0; b < 3; b++) {
          const hornBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10), bronzeMat);
          hornBtn.rotation.x = Math.PI / 2;
          hornBtn.position.set(0.036, -0.36 - b * 0.11, 0.074);
          root.add(hornBtn);
        }
      }
    }
  } else if (lodTier < 2 && cat === 'jacket') {
    const standCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078, 0.084, 0.048, lodTier === 0 ? 16 : 8, 1, true),
      solidClothMat,
    );
    standCollar.scale.set(1.02, 1, 0.64);
    standCollar.position.set(0, -0.056, 0.002);
    root.add(standCollar);

    if (lodTier === 0) {
      const zipTrack = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.56, 0.012), bronzeMat);
      zipTrack.position.set(0, -0.38, 0.072);
      root.add(zipTrack);
    }
  }

  return {
    group: root,
    swayStiffness: manifest.swayStiffness,
    swayDamping: manifest.swayDamping,
  };
}

/**
 * Creates a multi-layer folded clothing stack across LOD 0 / 1 / 2.
 */
export function createFoldedGarmentStackMesh(
  products: Product[],
  options: {
    stackCount?: number;
    isSoftwareGl?: boolean;
    overrideColors?: string[];
    lodTier?: LodLevel;
  } = {},
): THREE.Group {
  const lodTier: LodLevel = options.lodTier ?? 0;
  const geos = getTieredAssetGeos(lodTier);
  const stackGroup = new THREE.Group();
  const count = Math.max(1, Math.min(4, options.stackCount ?? 3));
  const isSw = Boolean(options.isSoftwareGl);
  const labelMat = lodTier === 0 ? getSharedSimpleMat('wovenLabel', '#141518', 0, 0.7, 0.05) : null;

  for (let i = 0; i < count; i++) {
    const prod = products[i % Math.max(1, products.length)];
    if (!prod) continue;
    const colHex =
      options.overrideColors?.[i] ||
      prod.colors[i % Math.max(1, prod.colors.length)]?.hex ||
      prod.garment3d.baseColorHex;
    const fabricClass: FabricMaterialClass = inferFabricMaterialClass(prod);

    const pieceMat = createGarmentMaterial(prod, {
      colorHex: colHex,
      useFabricPrint: lodTier < 2 && i === count - 1,
      isSoftwareGl: isSw,
      lodTier,
    });
    const trimMat = createFabricTrimMaterial(colHex, fabricClass, isSw, THREE.FrontSide, lodTier);

    const itemGrp = new THREE.Group();
    itemGrp.userData.productId = prod.id;
    itemGrp.userData.colorHex = colHex;

    const body = new THREE.Mesh(geos.foldedPieceGeo, pieceMat);
    body.position.y = 0.048;
    body.castShadow = lodTier === 0 && !isSw;
    body.receiveShadow = lodTier === 0 && !isSw;
    itemGrp.add(body);

    if (lodTier < 2 && geos.foldedCollarGeo) {
      const collar = new THREE.Mesh(geos.foldedCollarGeo, trimMat);
      collar.position.set(0, 0.06, -0.145);
      itemGrp.add(collar);
    }

    if (lodTier === 0 && labelMat) {
      const labelMesh = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.004, 0.02), labelMat);
      labelMesh.position.set(0, 0.063, -0.115);
      itemGrp.add(labelMesh);
    }

    itemGrp.position.set(
      (i % 2 === 0 ? 1 : -1) * 0.006 * i,
      i * 0.058,
      i === 1 ? -0.005 : 0.004,
    );
    itemGrp.rotation.y = (i - 1) * 0.048;
    stackGroup.add(itemGrp);
  }

  return stackGroup;
}

/**
 * Builds a sculpted pair of Chelsea boots or luxury sneakers across LOD 0 / 1 / 2.
 */
export function createVitrineShoePairMesh(
  product: Product,
  options: {
    colorHex?: string;
    isSoftwareGl?: boolean;
    includeRiser?: boolean;
    lodTier?: LodLevel;
  } = {},
): THREE.Group {
  const lodTier: LodLevel = options.lodTier ?? 0;
  const geos = getTieredAssetGeos(lodTier);
  const isSw = Boolean(options.isSoftwareGl);
  const colorHex = options.colorHex || product.garment3d.baseColorHex;
  const fabricClass = inferFabricMaterialClass(product);
  const isBoot = product.id === 'prod-chelsea-boots' || product.garment3d.style === 'boots';

  const group = new THREE.Group();
  group.userData.productId = product.id;
  group.userData.colorHex = colorHex;

  const leatherMat = createFabricTrimMaterial(colorHex, fabricClass, isSw, THREE.FrontSide, lodTier);
  const soleMat = getSharedSimpleMat('shoeSole', '#1E1815', lodTier, 0.72, 0.06);
  const gussetMat = getSharedSimpleMat('shoeGusset', '#121316', lodTier, 0.92, 0.02);
  const weltMat = getSharedSimpleMat('shoeWelt', '#4A3423', lodTier, 0.6, 0.04);
  const bronzeMat = getSharedSimpleMat('bronze', '#B58E58', lodTier, 0.3, 0.78);
  const riserMat = getSharedSimpleMat('riser', '#141519', lodTier, 0.36, 0.18);

  let baseY = 0;
  if (options.includeRiser) {
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.048, 0.36), riserMat);
    riser.position.y = 0.024;
    group.add(riser);
    if (lodTier < 2) {
      const riserTrim = new THREE.Mesh(new THREE.BoxGeometry(0.428, 0.008, 0.368), bronzeMat);
      riserTrim.position.y = 0.049;
      group.add(riserTrim);
    }
    baseY = 0.052;
  }

  const radialSegs = lodTier === 0 ? 18 : lodTier === 1 ? 10 : 6;
  const heelSegs = lodTier === 0 ? 14 : 6;

  ([-0.095, 0.095] as const).forEach((sx, idx) => {
    const shoe = new THREE.Group();

    const sole = new THREE.Mesh(geos.shoeSoleGeo, soleMat);
    sole.position.set(0, 0.024, 0.032);
    shoe.add(sole);

    if (lodTier < 2) {
      const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.04, 0.024, heelSegs), soleMat);
      heel.scale.set(0.95, 1, 1.12);
      heel.position.set(0, 0.012, -0.052);
      shoe.add(heel);
    }

    if (lodTier === 0 && geos.shoeWeltGeo) {
      const welt = new THREE.Mesh(geos.shoeWeltGeo, weltMat);
      welt.position.set(0, 0.03, 0.032);
      shoe.add(welt);
    }

    const vamp = new THREE.Mesh(geos.shoeVampGeo, leatherMat);
    vamp.position.set(0, 0.032, 0.066);
    vamp.castShadow = lodTier === 0 && !isSw;
    shoe.add(vamp);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(isBoot ? 0.054 : 0.05, 0.056, isBoot ? 0.145 : 0.085, radialSegs),
      leatherMat,
    );
    shaft.scale.set(0.92, 1, 1.16);
    shaft.position.set(0, isBoot ? 0.098 : 0.068, -0.008);
    shaft.castShadow = lodTier === 0 && !isSw;
    shoe.add(shaft);

    if (isBoot && lodTier === 0) {
      const gusset = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.057, 0.078, 12), gussetMat);
      gusset.scale.set(0.96, 1, 0.65);
      gusset.position.set(0, 0.106, -0.01);
      shoe.add(gusset);

      const pullTab = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.008), bronzeMat);
      pullTab.position.set(0, 0.175, -0.066);
      shoe.add(pullTab);
    }

    shoe.position.set(sx, baseY, idx === 0 ? 0.025 : -0.022);
    shoe.rotation.y = idx === 0 ? 0.22 : -0.24;
    group.add(shoe);
  });

  return group;
}

/**
 * Builds a coiled full-grain leather belt with stitched edge & cast brushed-bronze buckle across LOD 0 / 1 / 2.
 */
export function createVitrineBeltDisplayMesh(
  product: Product,
  options: {
    colorHex?: string;
    isSoftwareGl?: boolean;
    lodTier?: LodLevel;
  } = {},
): THREE.Group {
  const lodTier: LodLevel = options.lodTier ?? 0;
  const geos = getTieredAssetGeos(lodTier);
  const isSw = Boolean(options.isSoftwareGl);
  const strapColor = options.colorHex || product.colors[0]?.hex || '#3A261E';

  const group = new THREE.Group();
  group.userData.productId = product.id;
  group.userData.colorHex = strapColor;

  const leatherMat = createFabricTrimMaterial(strapColor, 'leather', isSw, THREE.FrontSide, lodTier);
  const bronzeMat = getSharedSimpleMat('bronze', '#B58E58', lodTier, 0.25, 0.85);
  const padMat = getSharedSimpleMat('valetPad', '#141519', lodTier, 0.85, 0.04);

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.022, 0.32), padMat);
  pad.position.y = 0.011;
  group.add(pad);

  const strap = new THREE.Mesh(geos.beltCoilGeo, leatherMat);
  strap.position.set(-0.01, 0.018, 0);
  strap.castShadow = lodTier === 0 && !isSw;
  group.add(strap);

  const buckleGrp = new THREE.Group();
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.008), bronzeMat);
  buckleGrp.add(topBar);
  if (lodTier === 0) {
    const holeCutout = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.011), leatherMat);
    const prong = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.038, 6), bronzeMat);
    prong.rotation.z = Math.PI / 2;
    prong.position.set(-0.005, 0, 0.005);
    buckleGrp.add(holeCutout, prong);
  }
  buckleGrp.position.set(0.092, 0.042, 0.088);
  buckleGrp.rotation.y = 0.62;
  group.add(buckleGrp);

  return group;
}

/**
 * Selects the appropriate 3D display object (boots pair, coiled belt, or folded stack)
 * for vitrines, shelves, tables, and counters across LOD 0 / 1 / 2.
 */
export function createVitrineOrDisplayProductMesh(
  product: Product,
  options: {
    colorHex?: string;
    isSoftwareGl?: boolean;
    includeRiser?: boolean;
    lodTier?: LodLevel;
  } = {},
): THREE.Group {
  const manifest = buildProductAssetManifestEntry(product);
  if (manifest.vitrinePresentation === 'footwear_pair') {
    return createVitrineShoePairMesh(product, options);
  }
  if (manifest.vitrinePresentation === 'coiled_belt' || manifest.vitrinePresentation === 'accessory_valet') {
    return createVitrineBeltDisplayMesh(product, options);
  }
  return createFoldedGarmentStackMesh([product], {
    stackCount: 2,
    isSoftwareGl: options.isSoftwareGl,
    lodTier: options.lodTier,
    overrideColors: options.colorHex ? [options.colorHex, product.colors[1]?.hex || options.colorHex] : undefined,
  });
}

/**
 * Creates a standalone, always-LOD-0 studio-inspectable 3D product asset for interactive Isolation Inspection.
 */
export function createIsolatedInspectProductMesh(
  product: Product,
  colorHex: string,
  isSoftwareGl: boolean,
): THREE.Group {
  const slot = product.garment3d.slot;
  const stage = new THREE.Group();

  if (slot === 'footwear') {
    const shoes = createVitrineShoePairMesh(product, {
      colorHex,
      isSoftwareGl,
      includeRiser: true,
      lodTier: 0,
    });
    shoes.scale.setScalar(2.15);
    shoes.position.y = -0.14;
    stage.add(shoes);
    return stage;
  }

  if (slot === 'accessory') {
    const belt = createVitrineBeltDisplayMesh(product, {
      colorHex,
      isSoftwareGl,
      lodTier: 0,
    });
    belt.scale.setScalar(2.25);
    belt.rotation.x = 0.42;
    belt.position.y = -0.04;
    stage.add(belt);
    return stage;
  }

  const hanging = createHangingGarmentMesh(product, {
    colorHex,
    isSoftwareGl,
    omitHook: false,
    lodTier: 0,
  });
  hanging.group.position.set(0, 0.36, 0);
  stage.add(hanging.group);
  return stage;
}

/**
 * Explicitly disposes shared cached garment geometries and utility materials across all LOD tiers.
 */
export function disposeGarmentAssetsCache(): void {
  for (const geos of cachedGeosByTier.values()) {
    geos.hangerHookGeo.dispose();
    geos.hangerShoulderGeo.dispose();
    geos.hangerCollarGeo?.dispose();
    geos.hangerTrouserBarGeo.dispose();
    geos.hangerDropArmGeo?.dispose();
    for (const tGeo of geos.torsoGeos.values()) {
      tGeo.dispose();
    }
    geos.torsoGeos.clear();
    geos.sleeveLongLeft.dispose();
    geos.sleeveLongRight.dispose();
    geos.sleeveShortLeft.dispose();
    geos.sleeveShortRight.dispose();
    geos.sleeveHaoriLeft.dispose();
    geos.sleeveHaoriRight.dispose();
    geos.trouserFoldGeo.dispose();
    geos.foldedPieceGeo.dispose();
    geos.foldedCollarGeo?.dispose();
    geos.beltCoilGeo.dispose();
    geos.shoeSoleGeo.dispose();
    geos.shoeWeltGeo?.dispose();
    geos.shoeVampGeo.dispose();
    geos.hoodDrapedGeo.dispose();
    geos.kangarooPocketGeo?.dispose();
    geos.cargoPocketGeo?.dispose();
    geos.lapelGeo?.dispose();
  }
  cachedGeosByTier.clear();

  for (const mat of sharedUtilityMaterials.values()) {
    mat.dispose();
  }
  sharedUtilityMaterials.clear();
}
