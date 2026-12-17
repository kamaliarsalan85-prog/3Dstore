import * as THREE from 'three';
import type { AvatarAnimState, AvatarProfile, Product, StoreSceneObject } from '../types/domain';
import { buildProductAssetManifestEntry, inferFabricMaterialClass } from '../utils/garmentPhysics';
import type { LodLevel } from '../utils/lodSystem';
import { createFabricTrimMaterial, createGarmentMaterial } from './fabricMaterials';
import {
  createFoldedGarmentStackMesh,
  createHangingGarmentMesh,
  createVitrineBeltDisplayMesh,
  createVitrineOrDisplayProductMesh,
} from './garmentAssets';
import type { MirrorSystemManager } from './mirrorSystem';
import { createDarkMarbleTexture } from './proceduralTextures';

export interface RackGarmentRuntimeHandle {
  swayPivot: THREE.Group;
  garmentRoot: THREE.Group;
  product: Product;
  colorHex: string;
  stiffness: number;
  damping: number;
  phase: number;
  baseYaw: number;
}

export interface AvatarRigRefs {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  torsoBaseY: number;
}

// ---------------------------------------------------------------------------
// Shared Reusable Sculptural Anatomical Geometries (Lazy Cached Once)
// ---------------------------------------------------------------------------
interface SharedAnatomicalGeos {
  torsoTailored: THREE.LatheGeometry;
  torsoStreet: THREE.LatheGeometry;
  coatShort: THREE.LatheGeometry;
  coatLong: THREE.LatheGeometry;
  pelvis: THREE.LatheGeometry;
  trouserLegTailored: THREE.LatheGeometry;
  trouserLegCargo: THREE.LatheGeometry;
  armUpperTailored: THREE.LatheGeometry;
  armUpperHaori: THREE.LatheGeometry;
  forearmTailored: THREE.LatheGeometry;
  forearmBare: THREE.LatheGeometry;
  forearmHaori: THREE.LatheGeometry;
  shoeSole: THREE.ExtrudeGeometry;
  shoeVamp: THREE.SphereGeometry;
  lapelGeo: THREE.ExtrudeGeometry;
  pocketGeo: THREE.ExtrudeGeometry;
  kangarooPocketGeo: THREE.ExtrudeGeometry;
  mannequinHead: THREE.LatheGeometry;
  hoodDraped: THREE.LatheGeometry;
}

const cachedAnatomicalByTier = new Map<LodLevel, SharedAnatomicalGeos>();
const sharedBoutiqueMats = new Map<string, THREE.Material>();

function markSharedGeo<T extends THREE.BufferGeometry>(geo: T): T {
  geo.userData.sharedResource = true;
  return geo;
}

function getSharedBoutiqueSimpleMat(
  key: string,
  colorHex: string,
  lodTier: LodLevel,
  roughness = 0.65,
  metalness = 0.08,
  emissive?: string,
  emissiveIntensity = 1.0,
): THREE.Material {
  const fullKey = `${key}::L${lodTier}::${colorHex}::${emissive || ''}`;
  const existing = sharedBoutiqueMats.get(fullKey);
  if (existing) return existing;

  let mat: THREE.Material;
  if (lodTier === 2 && !emissive) {
    mat = new THREE.MeshLambertMaterial({ color: colorHex });
  } else {
    mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness,
      metalness,
      ...(emissive ? { emissive, emissiveIntensity } : {}),
    });
  }
  mat.userData.sharedResource = true;
  sharedBoutiqueMats.set(fullKey, mat);
  return mat;
}

function buildSculptedMannequinHead(tier: LodLevel): THREE.LatheGeometry {
  // Anatomical neck + jawline + cheekbones + cranium profile (y = 0 at clavicle base -> 0.34 at crown)
  const headPts = [
    new THREE.Vector2(0.068, 0.0),   // clavicle base flare
    new THREE.Vector2(0.052, 0.042), // lower neck
    new THREE.Vector2(0.048, 0.088), // upper neck taper
    new THREE.Vector2(0.072, 0.122), // jawline / submental curve
    new THREE.Vector2(0.088, 0.172), // cheekbone / jaw angle
    new THREE.Vector2(0.091, 0.228), // brow / temple line
    new THREE.Vector2(0.082, 0.282), // upper forehead / parietal
    new THREE.Vector2(0.052, 0.322), // crown curve
    new THREE.Vector2(0.001, 0.336), // apex
  ];
  const radialSegs = tier === 0 ? 28 : tier === 1 ? 12 : 8;
  const geo = new THREE.LatheGeometry(headPts, radialSegs, -Math.PI, Math.PI * 2);

  if (tier < 2) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);

      x *= 0.85;
      const frontFactor = Math.max(0, z / 0.095);
      const centerMask = Math.exp(-(x * x) / 0.0014);

      if (y > 0.115 && y < 0.155 && z > 0) {
        z += 0.016 * frontFactor * Math.exp(-((y - 0.132) * (y - 0.132)) / 0.00045);
      }
      if (y > 0.155 && y < 0.215 && z > 0) {
        z += 0.017 * frontFactor * centerMask * Math.sin(((y - 0.155) / 0.06) * Math.PI);
      }
      if (y > 0.21 && y < 0.245 && z > 0) {
        z += 0.01 * frontFactor;
      }
      if (y > 0.15 && y < 0.28 && z < 0) {
        z -= 0.012 * Math.sin(((y - 0.15) / 0.13) * Math.PI) * Math.max(0, -z / 0.09);
      }

      pos.setXYZ(i, x, y, z);
    }
  }
  geo.computeVertexNormals();
  return markSharedGeo(geo);
}

function getSharedAnatomicalGeos(tier: LodLevel = 0): SharedAnatomicalGeos {
  const existing = cachedAnatomicalByTier.get(tier);
  if (existing) return existing;

  const torsoSegs = tier === 0 ? 28 : tier === 1 ? 12 : 8;
  const legSegs = tier === 0 ? 20 : tier === 1 ? 10 : 8;
  const armSegs = tier === 0 ? 18 : tier === 1 ? 9 : 6;
  const forearmSegs = tier === 0 ? 16 : tier === 1 ? 8 : 6;

  // Tailored torso profile (Y from 0 = waist/hip hem to 0.58 = neck base).
  const tailoredPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.162, 0.01),
    new THREE.Vector2(0.156, 0.09),
    new THREE.Vector2(0.144, 0.2),
    new THREE.Vector2(0.168, 0.34),
    new THREE.Vector2(0.192, 0.45),
    new THREE.Vector2(0.184, 0.51),
    new THREE.Vector2(0.112, 0.555),
    new THREE.Vector2(0.058, 0.58),
  ];
  const torsoTailored = markSharedGeo(
    new THREE.LatheGeometry(tailoredPts, torsoSegs, -Math.PI, Math.PI * 2),
  );

  // Relaxed luxury streetwear silhouette (broader chest & natural drape)
  const streetPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.184, 0.01),
    new THREE.Vector2(0.186, 0.14),
    new THREE.Vector2(0.194, 0.32),
    new THREE.Vector2(0.208, 0.45),
    new THREE.Vector2(0.196, 0.52),
    new THREE.Vector2(0.118, 0.56),
    new THREE.Vector2(0.062, 0.585),
  ];
  const torsoStreet = markSharedGeo(
    new THREE.LatheGeometry(streetPts, torsoSegs, -Math.PI, Math.PI * 2),
  );

  // Open-front tailored jacket/blazer shell: phi in [0.28, 2*PI - 0.28] leaves gap centered on +Z!
  const shortCoatPts = [
    new THREE.Vector2(0.198, -0.06),
    new THREE.Vector2(0.19, 0.08),
    new THREE.Vector2(0.175, 0.22),
    new THREE.Vector2(0.196, 0.38),
    new THREE.Vector2(0.214, 0.48),
    new THREE.Vector2(0.196, 0.545),
    new THREE.Vector2(0.095, 0.585),
  ];
  const coatShort = markSharedGeo(
    new THREE.LatheGeometry(shortCoatPts, torsoSegs, 0.28, Math.PI * 2 - 0.56),
  );

  // Long Haori / Overcoat flowing drape shell (hem reaches mid-calf/knee)
  const longCoatPts = [
    new THREE.Vector2(0.236, -0.34),
    new THREE.Vector2(0.224, -0.14),
    new THREE.Vector2(0.208, 0.05),
    new THREE.Vector2(0.198, 0.24),
    new THREE.Vector2(0.214, 0.42),
    new THREE.Vector2(0.222, 0.51),
    new THREE.Vector2(0.198, 0.555),
    new THREE.Vector2(0.092, 0.59),
  ];
  const coatLong = markSharedGeo(
    new THREE.LatheGeometry(longCoatPts, torsoSegs, 0.26, Math.PI * 2 - 0.52),
  );

  // Anatomical pelvis/hip bridge connecting upper trouser thighs
  const pelvisPts = [
    new THREE.Vector2(0.01, -0.06),
    new THREE.Vector2(0.145, -0.02),
    new THREE.Vector2(0.172, 0.06),
    new THREE.Vector2(0.165, 0.14),
    new THREE.Vector2(0.01, 0.15),
  ];
  const pelvis = markSharedGeo(
    new THREE.LatheGeometry(pelvisPts, tier === 0 ? 24 : tier === 1 ? 12 : 8, -Math.PI, Math.PI * 2),
  );

  // Continuous sculpted trouser legs (ankle y=0.07 -> knee y=0.43 -> upper thigh y=0.86)
  const trouserLegTailored = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.056, 0.07),
        new THREE.Vector2(0.061, 0.13),
        new THREE.Vector2(0.069, 0.27),
        new THREE.Vector2(0.066, 0.42),
        new THREE.Vector2(0.077, 0.56),
        new THREE.Vector2(0.092, 0.73),
        new THREE.Vector2(0.096, 0.86),
      ],
      legSegs,
      -Math.PI,
      Math.PI * 2,
    ),
  );

  const trouserLegCargo = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.066, 0.07),
        new THREE.Vector2(0.076, 0.15),
        new THREE.Vector2(0.084, 0.29),
        new THREE.Vector2(0.081, 0.43),
        new THREE.Vector2(0.094, 0.58),
        new THREE.Vector2(0.106, 0.74),
        new THREE.Vector2(0.108, 0.86),
      ],
      legSegs,
      -Math.PI,
      Math.PI * 2,
    ),
  );

  // Anatomical sculpted upper arm & forearm profiles (origin at joint pivot, extending downward)
  const armUpperTailored = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.047, -0.255),
        new THREE.Vector2(0.053, -0.18),
        new THREE.Vector2(0.059, -0.09),
        new THREE.Vector2(0.062, -0.02),
        new THREE.Vector2(0.044, 0.03),
        new THREE.Vector2(0.001, 0.042),
      ],
      armSegs,
    ),
  );

  const armUpperHaori = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.078, -0.255),
        new THREE.Vector2(0.08, -0.14),
        new THREE.Vector2(0.082, -0.03),
        new THREE.Vector2(0.056, 0.03),
        new THREE.Vector2(0.001, 0.044),
      ],
      armSegs,
    ),
  );

  const forearmTailored = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.035, -0.235),
        new THREE.Vector2(0.041, -0.16),
        new THREE.Vector2(0.049, -0.06),
        new THREE.Vector2(0.048, 0.0),
        new THREE.Vector2(0.03, 0.024),
      ],
      forearmSegs,
    ),
  );

  const forearmBare = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.028, -0.235),
        new THREE.Vector2(0.034, -0.16),
        new THREE.Vector2(0.043, -0.06),
        new THREE.Vector2(0.041, 0.0),
        new THREE.Vector2(0.024, 0.02),
      ],
      forearmSegs,
    ),
  );

  const forearmHaori = markSharedGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.088, -0.235),
        new THREE.Vector2(0.085, -0.12),
        new THREE.Vector2(0.081, 0.0),
        new THREE.Vector2(0.05, 0.02),
      ],
      forearmSegs,
    ),
  );

  // Contoured anatomical shoe sole (XZ plane -> extruded along Y)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.044, -0.09);
  soleShape.quadraticCurveTo(-0.052, -0.02, -0.046, 0.04);
  soleShape.quadraticCurveTo(-0.056, 0.1, -0.042, 0.148);
  soleShape.quadraticCurveTo(0, 0.178, 0.042, 0.148);
  soleShape.quadraticCurveTo(0.056, 0.1, 0.046, 0.04);
  soleShape.quadraticCurveTo(0.052, -0.02, 0.044, -0.09);
  soleShape.quadraticCurveTo(0, -0.112, -0.044, -0.09);

  const shoeSole = markSharedGeo(
    new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.024,
      bevelEnabled: tier < 2,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: tier === 0 ? 2 : 1,
      curveSegments: tier === 0 ? 12 : tier === 1 ? 5 : 3,
    }),
  );
  shoeSole.rotateX(Math.PI / 2);

  const shoeVamp = markSharedGeo(
    new THREE.SphereGeometry(
      0.056,
      tier === 0 ? 14 : tier === 1 ? 8 : 6,
      tier === 0 ? 12 : tier === 1 ? 6 : 4,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.58,
    ),
  );
  shoeVamp.scale(0.95, 0.85, 1.95);

  // Beveled lapel band
  const lapelShape = new THREE.Shape();
  lapelShape.moveTo(0, 0);
  lapelShape.lineTo(0.058, 0.015);
  lapelShape.lineTo(0.042, 0.42);
  lapelShape.lineTo(0.005, 0.44);
  lapelShape.closePath();
  const lapelGeo = markSharedGeo(
    new THREE.ExtrudeGeometry(lapelShape, {
      depth: 0.014,
      bevelEnabled: tier === 0,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: tier === 0 ? 2 : 1,
    }),
  );

  // Beveled 3D cargo pocket
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-0.055, -0.08);
  pocketShape.lineTo(0.055, -0.08);
  pocketShape.lineTo(0.055, 0.07);
  pocketShape.lineTo(0.045, 0.085);
  pocketShape.lineTo(-0.045, 0.085);
  pocketShape.lineTo(-0.055, 0.07);
  pocketShape.closePath();
  const pocketGeo = markSharedGeo(
    new THREE.ExtrudeGeometry(pocketShape, {
      depth: 0.026,
      bevelEnabled: tier === 0,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    }),
  );

  // Hoodie kangaroo pocket
  const kShape = new THREE.Shape();
  kShape.moveTo(-0.11, 0);
  kShape.lineTo(0.11, 0);
  kShape.lineTo(0.095, 0.12);
  kShape.lineTo(0.058, 0.145);
  kShape.lineTo(-0.058, 0.145);
  kShape.lineTo(-0.095, 0.12);
  kShape.closePath();
  const kangarooPocketGeo = markSharedGeo(
    new THREE.ExtrudeGeometry(kShape, {
      depth: 0.024,
      bevelEnabled: tier === 0,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    }),
  );

  const mannequinHead = buildSculptedMannequinHead(tier);

  // Draped hoodie hood collar behind neck
  const hoodPts = [
    new THREE.Vector2(0.105, 0.0),
    new THREE.Vector2(0.145, 0.045),
    new THREE.Vector2(0.135, 0.105),
    new THREE.Vector2(0.095, 0.135),
  ];
  const hoodDraped = markSharedGeo(
    new THREE.LatheGeometry(hoodPts, tier === 0 ? 18 : tier === 1 ? 8 : 6, Math.PI * 0.35, Math.PI * 1.3),
  );

  const builtTier: SharedAnatomicalGeos = {
    torsoTailored,
    torsoStreet,
    coatShort,
    coatLong,
    pelvis,
    trouserLegTailored,
    trouserLegCargo,
    armUpperTailored,
    armUpperHaori,
    forearmTailored,
    forearmBare,
    forearmHaori,
    shoeSole,
    shoeVamp,
    lapelGeo,
    pocketGeo,
    kangarooPocketGeo,
    mannequinHead,
    hoodDraped,
  };
  cachedAnatomicalByTier.set(tier, builtTier);
  return builtTier;
}

function createSculptedFootMesh(
  shoeMat: THREE.Material,
  soleMat: THREE.Material,
  accentMat: THREE.Material,
  isBoot: boolean,
  lodTier: LodLevel = 0,
): THREE.Group {
  const geos = getSharedAnatomicalGeos(lodTier);
  const shoeGrp = new THREE.Group();
  const castShadows = lodTier === 0;

  const sole = new THREE.Mesh(geos.shoeSole, soleMat);
  sole.position.set(0, 0.025, 0.032);
  shoeGrp.add(sole);

  if (lodTier === 0) {
    const welt = new THREE.Mesh(
      geos.shoeSole,
      getSharedBoutiqueSimpleMat('shoeWelt', '#4A3423', lodTier, 0.58, 0.04),
    );
    welt.scale.set(1.03, 0.35, 1.03);
    welt.position.set(0, 0.028, 0.032);
    shoeGrp.add(welt);
  }

  const vamp = new THREE.Mesh(geos.shoeVamp, shoeMat);
  vamp.position.set(0, 0.032, 0.068);
  vamp.castShadow = castShadows;
  shoeGrp.add(vamp);

  const collarSegs = lodTier === 0 ? 16 : lodTier === 1 ? 8 : 6;
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(isBoot ? 0.056 : 0.052, 0.056, isBoot ? 0.145 : 0.085, collarSegs),
    shoeMat,
  );
  collar.scale.set(0.92, 1, 1.15);
  collar.position.set(0, isBoot ? 0.095 : 0.068, -0.008);
  collar.castShadow = castShadows;
  shoeGrp.add(collar);

  if (lodTier === 0) {
    if (isBoot) {
      const gusset = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.075, 12),
        getSharedBoutiqueSimpleMat('bootGusset', '#111214', lodTier, 0.92, 0.02),
      );
      gusset.scale.set(0.95, 1, 0.65);
      gusset.position.set(0, 0.105, -0.01);
      shoeGrp.add(gusset);

      const pullTab = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.024, 0.008),
        getSharedBoutiqueSimpleMat('bootPullBronze', '#B58E58', lodTier, 0.32, 0.72),
      );
      pullTab.position.set(0, 0.168, -0.064);
      shoeGrp.add(pullTab);
    } else {
      const tongue = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.044, 0.075, 10), shoeMat);
      tongue.scale.set(1, 1, 0.55);
      tongue.position.set(0, 0.085, 0.048);
      tongue.rotation.x = -0.38;
      shoeGrp.add(tongue);

      const accentBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.057, 0.024, 16, 1, true),
        accentMat,
      );
      accentBand.scale.set(0.95, 1, 1.18);
      accentBand.position.set(0, 0.054, 0.01);
      shoeGrp.add(accentBand);
    }
  }

  return shoeGrp;
}

function createSculptedHandMesh(
  handMat: THREE.Material,
  side: -1 | 1,
  lodTier: LodLevel = 0,
): THREE.Group {
  const handGrp = new THREE.Group();
  if (lodTier === 2) {
    const mitt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.016, 0.125, 6), handMat);
    mitt.scale.set(0.55, 1, 1.0);
    mitt.position.set(0, -0.058, 0.005);
    handGrp.add(mitt);
    return handGrp;
  }

  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.025, lodTier === 0 ? 10 : 6, 6), handMat);
  wrist.scale.set(0.76, 0.9, 1.0);
  handGrp.add(wrist);

  const palmSegs = lodTier === 0 ? 12 : 6;
  const palm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.072, palmSegs), handMat);
  palm.scale.set(0.54, 1, 1.08);
  palm.position.set(0, -0.036, 0.004);
  handGrp.add(palm);

  const fingers = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.014, 0.076, palmSegs), handMat);
  fingers.scale.set(0.5, 1, 0.98);
  fingers.position.set(side * -0.005, -0.098, 0.008);
  fingers.rotation.z = side * 0.09;
  handGrp.add(fingers);

  if (lodTier === 0) {
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.008, 0.046, 8), handMat);
    thumb.position.set(side * -0.011, -0.042, 0.028);
    thumb.rotation.set(0.42, 0, side * -0.28);
    handGrp.add(thumb);
  }

  return handGrp;
}

function createContactShadow(radius = 0.42): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x070709,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.016;
  return mesh;
}

export function createHighlightRingMesh(): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.06, 36),
    new THREE.MeshBasicMaterial({
      color: '#E5B96E',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  return ring;
}

/**
 * Builds an articulated, sculpted anatomical human avatar that visibly wears
 * any equipped catalog garments (`outerwear`, `top`, `bottom`, `footwear`).
 */
export function createAvatarRig(
  profile: AvatarProfile,
  equippedProducts: Product[] = [],
  isSoftwareGl = false,
): AvatarRigRefs {
  const geos = getSharedAnatomicalGeos();
  const root = new THREE.Group();
  const hScale = profile.heightScale;
  const wScale = profile.shoulderWidth;

  const outerwear = equippedProducts.find((p) => p.garment3d.slot === 'outerwear');
  const top = equippedProducts.find((p) => p.garment3d.slot === 'top');
  const bottom = equippedProducts.find((p) => p.garment3d.slot === 'bottom');
  const footwear = equippedProducts.find((p) => p.garment3d.slot === 'footwear');

  const skinMat = new THREE.MeshStandardMaterial({ color: profile.skinHex, roughness: 0.58, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: profile.hairHex, roughness: 0.84, metalness: 0.05 });

  // Bottom garment PBR material
  const trouserMat = bottom
    ? createGarmentMaterial(bottom, { isSoftwareGl })
    : createFabricTrimMaterial(profile.trouserHex, 'wool', isSoftwareGl);
  const isCargo = bottom?.garment3d.style === 'cargo';

  // Footwear PBR materials
  const isChelseaBoot = footwear?.id === 'prod-chelsea-boots';
  const shoeMat = footwear
    ? createFabricTrimMaterial(
        footwear.garment3d.baseColorHex,
        inferFabricMaterialClass(footwear),
        isSoftwareGl,
      )
    : createFabricTrimMaterial('#16171B', 'leather', isSoftwareGl);
  const soleMat = new THREE.MeshStandardMaterial({
    color: isChelseaBoot || !footwear ? '#1E1B18' : '#EFECE6',
    roughness: 0.72,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: footwear?.garment3d.secondaryColorHex || profile.accentHex,
    roughness: 0.48,
  });

  // Top garment PBR material
  const topFabricClass = top ? inferFabricMaterialClass(top) : 'wool';
  const topSolidMat = createFabricTrimMaterial(
    top?.garment3d.baseColorHex || (outerwear ? '#ECE8E0' : profile.jacketHex),
    topFabricClass,
    isSoftwareGl,
  );
  const topBodyMat = top
    ? createGarmentMaterial(top, { isSoftwareGl })
    : topSolidMat;

  // Outerwear garment PBR material
  const outerFabricClass = outerwear ? inferFabricMaterialClass(outerwear) : 'wool';
  const outerBodyMat = outerwear
    ? createGarmentMaterial(outerwear, { side: THREE.DoubleSide, isSoftwareGl })
    : null;
  const outerSolidMat = outerwear
    ? createFabricTrimMaterial(outerwear.garment3d.baseColorHex, outerFabricClass, isSoftwareGl)
    : null;
  const outerTrimMat = outerwear
    ? createFabricTrimMaterial(
        outerwear.garment3d.secondaryColorHex || '#B91C1C',
        outerFabricClass,
        isSoftwareGl,
      )
    : null;

  root.add(createContactShadow(0.42));

  // Pelvis / Hip block anchored to torso base so leg swing never creates a hip gap
  const torsoBaseY = 0.88 * hScale;

  const legGeo = isCargo ? geos.trouserLegCargo : geos.trouserLegTailored;
  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.105 * wScale, 0.86 * hScale, 0);

    // Sculpted LatheGeometry continuous trouser leg matching mannequin realism
    const legMesh = new THREE.Mesh(legGeo, trouserMat);
    legMesh.scale.set(1.0, hScale, 1.0);
    legMesh.position.y = -0.86 * hScale;
    legMesh.castShadow = !isSoftwareGl;
    legPivot.add(legMesh);

    if (isCargo) {
      const pocket = new THREE.Mesh(geos.pocketGeo, trouserMat);
      pocket.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      pocket.position.set(side * 0.085, -0.28 * hScale, 0.01);
      legPivot.add(pocket);
    }

    const foot = createSculptedFootMesh(shoeMat, soleMat, shoeAccentMat, isChelseaBoot || !footwear);
    foot.position.set(0, -0.86 * hScale, 0);
    foot.rotation.y = side * 0.05;
    legPivot.add(foot);

    return legPivot;
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, torsoBaseY, 0);

  // Sculpted pelvis hip bridge
  const pelvisMesh = new THREE.Mesh(geos.pelvis, trouserMat);
  pelvisMesh.scale.set(1.16 * wScale, hScale, 0.78);
  pelvisMesh.position.y = -0.04 * hScale;
  torsoGroup.add(pelvisMesh);

  // Inner anatomical shirt/tee/hoodie torso
  const isStreetTop = top?.garment3d.style === 'hoodie' || top?.garment3d.style === 'tshirt';
  const torsoMesh = new THREE.Mesh(
    isStreetTop ? geos.torsoStreet : geos.torsoTailored,
    topBodyMat,
  );
  torsoMesh.scale.set(1.18 * wScale, hScale, 0.74);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  // Subtle belt
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.168 * wScale, 0.168 * wScale, 0.04, 18),
    new THREE.MeshStandardMaterial({ color: '#16171B', roughness: 0.4, metalness: 0.25 }),
  );
  belt.scale.set(1.15, 1, 0.76);
  belt.position.y = 0.015 * hScale;
  torsoGroup.add(belt);

  if (!outerwear && top?.garment3d.style === 'hoodie') {
    const hood = new THREE.Mesh(geos.hoodDraped, topSolidMat);
    hood.position.set(0, 0.52 * hScale, -0.02);
    torsoGroup.add(hood);

    const kPocket = new THREE.Mesh(geos.kangarooPocketGeo, topSolidMat);
    kPocket.position.set(0, 0.08 * hScale, 0.138);
    torsoGroup.add(kPocket);
  }

  // Outerwear layer on avatar torso
  if (outerwear && outerBodyMat && outerSolidMat && outerTrimMat) {
    const isLong = outerwear.garment3d.style === 'overcoat' || outerwear.garment3d.style === 'haori';
    const isHaoriStyle = outerwear.garment3d.style === 'haori';
    const coatShell = new THREE.Mesh(isLong ? geos.coatLong : geos.coatShort, outerBodyMat);
    coatShell.scale.set(1.22 * wScale, hScale, 0.79);
    coatShell.castShadow = true;
    torsoGroup.add(coatShell);

    const lapelMat = isHaoriStyle ? outerTrimMat : outerSolidMat;
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(geos.lapelGeo, lapelMat);
      lapel.scale.set(side > 0 ? 0.88 : -0.88, isLong ? 1.05 : 0.78, 0.9);
      lapel.position.set(side * 0.068 * wScale, (isLong ? 0.08 : 0.18) * hScale, 0.142);
      lapel.rotation.set(-0.07, side * -0.26, side * -0.06);
      torsoGroup.add(lapel);
    });
  } else if (!top) {
    // Default tailored shirt lapels + minimal placket flush with the chest when no catalog top is worn
    const lapelAccentMat = createFabricTrimMaterial(profile.accentHex, 'cotton', isSoftwareGl);
    [-1, 1].forEach((side) => {
      const lapel = new THREE.Mesh(geos.lapelGeo, lapelAccentMat);
      lapel.scale.set(side > 0 ? 0.68 : -0.68, 0.68, 0.55);
      lapel.position.set(side * 0.052 * wScale, 0.34 * hScale, 0.104);
      lapel.rotation.set(-0.08, side * -0.24, side * -0.05);
      torsoGroup.add(lapel);
    });
  }

  // Natural articulated arms with sculpted LatheGeometry bicep/elbow/forearm profiles & seamless shoulder blend
  const hasOuterwear = Boolean(outerwear);
  const isTshirtOnly = !hasOuterwear && top?.garment3d.style === 'tshirt';
  const isHaori = outerwear?.garment3d.style === 'haori';
  const sleeveMat = outerSolidMat || (top ? topSolidMat : topBodyMat);
  const upperArmGeo = isHaori ? geos.armUpperHaori : geos.armUpperTailored;
  const forearmGeo = isHaori
    ? geos.forearmHaori
    : isTshirtOnly
      ? geos.forearmBare
      : geos.forearmTailored;

  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.204 * wScale, 0.505 * hScale, 0);
    armPivot.rotation.z = side * 0.09;

    const upperArm = new THREE.Mesh(upperArmGeo, sleeveMat);
    upperArm.scale.set(1, hScale, 1);
    upperArm.castShadow = !isSoftwareGl;
    armPivot.add(upperArm);

    // Forearm group angled naturally forward at the elbow
    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(0, -0.245 * hScale, 0);
    forearmGroup.rotation.x = -0.18;
    forearmGroup.rotation.z = side * -0.06;

    if (!isHaori) {
      const elbowBlend = new THREE.Mesh(
        new THREE.SphereGeometry(isTshirtOnly ? 0.042 : 0.048, 12, 10),
        isTshirtOnly ? skinMat : sleeveMat,
      );
      forearmGroup.add(elbowBlend);
    }

    const forearmMat = isTshirtOnly ? skinMat : sleeveMat;
    const forearm = new THREE.Mesh(forearmGeo, forearmMat);
    forearm.scale.set(1, hScale, 1);
    forearm.castShadow = !isSoftwareGl;
    forearmGroup.add(forearm);

    if (isHaori && outerTrimMat) {
      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.086, 0.091, 0.085 * hScale, 14),
        outerTrimMat,
      );
      cuff.position.y = -0.185 * hScale;
      forearmGroup.add(cuff);
    }

    const hand = createSculptedHandMesh(skinMat, side);
    hand.position.y = -0.228 * hScale;
    forearmGroup.add(hand);

    armPivot.add(forearmGroup);
    return armPivot;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  torsoGroup.add(leftArm, rightArm);

  // Head & sculpted neck
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.58 * hScale, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.1, 12), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 16), skinMat);
  head.scale.set(0.9, 1.08, 0.96);
  head.position.y = 0.165;
  head.castShadow = true;
  headGroup.add(head);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.116, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hairCap.position.set(0, 0.18, -0.01);
  hairCap.rotation.x = -0.22;
  headGroup.add(hairCap);

  // Subtle stylized facial landmarks so front-vs-back orientation is crisp inside live mirrors
  const featureMat = new THREE.MeshStandardMaterial({ color: '#1F1A18', roughness: 0.55 });
  const noseBridge = new THREE.Mesh(
    new THREE.BoxGeometry(0.016, 0.036, 0.022),
    skinMat,
  );
  noseBridge.position.set(0, 0.16, 0.098);
  headGroup.add(noseBridge);

  [-0.034, 0.034].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), featureMat);
    eye.scale.set(1.1, 0.78, 0.65);
    eye.position.set(ex, 0.175, 0.092);
    headGroup.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.007, 0.01), hairMat);
    brow.position.set(ex, 0.194, 0.094);
    brow.rotation.z = ex < 0 ? 0.08 : -0.08;
    headGroup.add(brow);
  });

  if (profile.gender === 'female') {
    const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.082, 0.22, 12), hairMat);
    hairBack.position.set(0, 0.085, -0.06);
    headGroup.add(hairBack);
  }

  torsoGroup.add(headGroup);
  root.add(torsoGroup);

  return { root, leftArm, rightArm, leftLeg, rightLeg, headGroup, torsoGroup, torsoBaseY };
}

export function animateAvatarRig(
  rig: AvatarRigRefs,
  animState: AvatarAnimState,
  time: number,
  dt: number,
  speedMetersPerSec?: number,
) {
  const isRun = animState === 'run' || animState === 'start_run';
  const isWalk = animState === 'walk' || animState === 'start_walk';
  const isTurn = animState === 'turn';
  const isStop = animState === 'stop';
  const isWave = animState === 'wave';

  const speedFactor =
    typeof speedMetersPerSec === 'number'
      ? THREE.MathUtils.clamp(speedMetersPerSec / (isRun ? 6.5 : 4.0), 0.2, 1.15)
      : 1;

  const speedFreq = isRun ? 10.8 : isWalk ? 6.4 : isTurn ? 3.2 : 1.5;
  const swingAmp = isRun
    ? 0.74 * speedFactor
    : isWalk
      ? 0.44 * speedFactor
      : isTurn
        ? 0.12
        : isStop
          ? 0.06
          : 0.03;
  const bobAmp = isRun ? 0.048 : isWalk ? 0.024 : 0.006;

  let targetLeftLeg = 0;
  let targetRightLeg = 0;
  let targetLeftArmX = Math.sin(time * 1.4) * 0.025;
  let targetRightArmX = -Math.sin(time * 1.4) * 0.025;
  let targetRightArmZ = 0;
  let targetLeftArmZ = 0;
  let targetTorsoLeanX = 0;
  let targetTorsoTwistY = 0;
  let targetHeadYaw = animState === 'idle' ? Math.sin(time * 0.65) * 0.11 : 0;

  if (isWalk || isRun) {
    const phase = Math.sin(time * speedFreq);
    targetLeftLeg = phase * swingAmp;
    targetRightLeg = -phase * swingAmp;
    targetLeftArmX = -phase * swingAmp * 0.82;
    targetRightArmX = phase * swingAmp * 0.82;
    targetTorsoLeanX = isRun ? 0.11 : 0.04;
    targetTorsoTwistY = phase * (isRun ? 0.09 : 0.05);
  } else if (animState === 'inspect') {
    targetLeftArmX = -0.45;
    targetRightArmX = -0.95;
    targetHeadYaw = 0.08;
  } else if (isWave) {
    // High-visibility raised-arm wave gesture for verifying real-time mirror reflections
    targetRightArmX = -2.28 + Math.sin(time * 7.5) * 0.24;
    targetRightArmZ = 0.42 + Math.cos(time * 7.5) * 0.12;
    targetLeftArmX = -0.18;
    targetLeftArmZ = -0.08;
    targetHeadYaw = -0.06;
  } else if (isTurn) {
    targetLeftLeg = Math.sin(time * 3.5) * 0.1;
    targetRightLeg = -Math.sin(time * 3.5) * 0.1;
    targetTorsoTwistY = 0.08;
    targetHeadYaw = 0.16;
  }

  const blendRate = isWave ? 15 : 13;
  const k = 1 - Math.exp(-blendRate * Math.max(0.001, dt));
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, targetLeftLeg, k);
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, targetRightLeg, k);
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, targetLeftArmX, k);
  rig.leftArm.rotation.z = THREE.MathUtils.lerp(rig.leftArm.rotation.z, targetLeftArmZ, k);
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, targetRightArmX, k);
  rig.rightArm.rotation.z = THREE.MathUtils.lerp(rig.rightArm.rotation.z, targetRightArmZ, k);
  rig.torsoGroup.rotation.x = THREE.MathUtils.lerp(rig.torsoGroup.rotation.x, targetTorsoLeanX, k);
  rig.torsoGroup.rotation.y = THREE.MathUtils.lerp(rig.torsoGroup.rotation.y, targetTorsoTwistY, k);
  rig.torsoGroup.position.y = THREE.MathUtils.lerp(
    rig.torsoGroup.position.y,
    rig.torsoBaseY + Math.abs(Math.sin(time * speedFreq)) * bobAmp,
    k,
  );
  rig.headGroup.rotation.y = THREE.MathUtils.lerp(rig.headGroup.rotation.y, targetHeadYaw, k);
}

/**
 * Builds a multi-part sculpted Japanese Bonsai planter across LOD 0 / 1 / 2.
 */
export function createBonsaiPlanter(
  leafColorHex = '#2D5A27',
  potRadius = 0.28,
  lodTier: LodLevel = 0,
): THREE.Group {
  const grp = new THREE.Group();
  const potMat = getSharedBoutiqueSimpleMat('bonsaiPot', '#141518', lodTier, 0.4, 0.2);
  const rimMat = getSharedBoutiqueSimpleMat('bonsaiRim', '#B58E58', lodTier, 0.3, 0.72);
  const barkMat = getSharedBoutiqueSimpleMat('bonsaiBark', '#2F2018', lodTier, 0.9, 0.02);
  const leafMat = getSharedBoutiqueSimpleMat('bonsaiLeaf', leafColorHex, lodTier, 0.72, 0.03);

  const potSegs = lodTier === 0 ? 16 : lodTier === 1 ? 10 : 8;
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(potRadius, potRadius * 0.82, potRadius * 0.65, potSegs),
    potMat,
  );
  pot.position.y = potRadius * 0.325;
  grp.add(pot);

  if (lodTier < 2) {
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(potRadius, 0.015, 6, lodTier === 0 ? 20 : 12),
      rimMat,
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = potRadius * 0.65;
    grp.add(rim);
  }

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, potRadius * 0.6, 0),
    new THREE.Vector3(-0.08 * potRadius * 3, potRadius * 1.4, 0.04),
    new THREE.Vector3(0.06 * potRadius * 3, potRadius * 2.1, -0.02),
  ]);
  const trunk = new THREE.Mesh(
    new THREE.TubeGeometry(
      curve,
      lodTier === 0 ? 10 : lodTier === 1 ? 6 : 4,
      potRadius * 0.14,
      lodTier === 0 ? 8 : 5,
      false,
    ),
    barkMat,
  );
  grp.add(trunk);

  const padPositions: Array<[number, number, number, number]> = [
    [0.08 * potRadius * 3, potRadius * 2.25, 0, potRadius * 0.78],
    [-0.18 * potRadius * 3, potRadius * 1.75, 0.08, potRadius * 0.56],
    [0.24 * potRadius * 3, potRadius * 1.65, -0.06, potRadius * 0.52],
  ];
  const padW = lodTier === 0 ? 12 : lodTier === 1 ? 8 : 6;
  const padH = lodTier === 0 ? 10 : lodTier === 1 ? 6 : 4;
  for (const [px, py, pz, r] of padPositions) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(r, padW, padH), leafMat);
    pad.scale.set(1.25, 0.45, 1.05);
    pad.position.set(px, py, pz);
    grp.add(pad);
  }

  return grp;
}

/**
 * Builds a realistic, anatomically sculpted luxury menswear boutique mannequin across LOD 0 / 1 / 2.
 */
export function createDressedMannequin(
  products: Product[],
  options?: {
    isInteractiveProp?: boolean;
    hidePlinth?: boolean;
    studioCardSlot?: Product['garment3d']['slot'];
    isSoftwareGl?: boolean;
    lodTier?: LodLevel;
  },
): THREE.Group {
  const lodTier: LodLevel = options?.lodTier ?? 0;
  const geos = getSharedAnatomicalGeos(lodTier);
  const group = new THREE.Group();
  const useEditorialPose = !options?.studioCardSlot;
  const isSw = Boolean(options?.isSoftwareGl);
  const castShadows = lodTier === 0 && !isSw;

  const plinthMat = getSharedBoutiqueSimpleMat('manPlinth', '#141519', lodTier, 0.32, 0.25);
  const brushedSteelMat = getSharedBoutiqueSimpleMat('manSteel', '#A5A8AF', lodTier, 0.28, 0.85);
  const ledRimMat = getSharedBoutiqueSimpleMat(
    'manLed',
    '#FFF4DC',
    lodTier,
    0.2,
    0.05,
    '#FFB86B',
    1.05,
  );
  const formMat = getSharedBoutiqueSimpleMat('manForm', '#B0A69A', lodTier, 0.6, 0.04);

  const baseY = options?.hidePlinth ? 0 : 0.14;

  if (!options?.hidePlinth) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.13, 8), plinthMat);
    plinth.position.y = 0.065;
    plinth.receiveShadow = castShadows;
    plinth.castShadow = castShadows;
    group.add(plinth);

    if (lodTier < 2) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.011, 6, 8), ledRimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.132;
      group.add(rim);
    }
  }

  const outerwear = products.find((p) => p.garment3d.slot === 'outerwear');
  const top = products.find((p) => p.garment3d.slot === 'top');
  const bottom = products.find((p) => p.garment3d.slot === 'bottom');
  const footwear = products.find((p) => p.garment3d.slot === 'footwear');

  // Standalone footwear card showcase (Studio / UI card generation)
  if (options?.studioCardSlot === 'footwear') {
    const isBoot = footwear?.id === 'prod-chelsea-boots';
    const shoeMat = footwear
      ? createFabricTrimMaterial(
          footwear.garment3d.baseColorHex,
          inferFabricMaterialClass(footwear),
          isSw,
          THREE.FrontSide,
          lodTier,
        )
      : createFabricTrimMaterial('#1C1D22', 'leather', isSw, THREE.FrontSide, lodTier);
    const soleMat = getSharedBoutiqueSimpleMat(
      'studioSole',
      isBoot ? '#1E1815' : '#EFECE6',
      lodTier,
      0.72,
      0.04,
    );
    const accentMat = getSharedBoutiqueSimpleMat(
      'studioShoeAccent',
      footwear?.garment3d.secondaryColorHex || '#B91C1C',
      lodTier,
      0.45,
      0.06,
    );

    [-0.105, 0.105].forEach((lx, idx) => {
      const shoe = createSculptedFootMesh(shoeMat, soleMat, accentMat, isBoot, lodTier);
      shoe.position.set(lx, 0, idx === 0 ? 0.02 : -0.02);
      shoe.rotation.y = idx === 0 ? 0.16 : -0.18;
      group.add(shoe);
    });
    return group;
  }

  if (lodTier < 2 && !options?.studioCardSlot && !options?.hidePlinth) {
    const footAnchor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.25, 0.012, lodTier === 0 ? 24 : 12),
      brushedSteelMat,
    );
    footAnchor.position.y = baseY + 0.005;
    group.add(footAnchor);

    const supportRod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.012, 0.34, lodTier === 0 ? 10 : 6),
      brushedSteelMat,
    );
    supportRod.position.set(-0.108, baseY + 0.17, -0.075);
    supportRod.rotation.x = 0.08;
    group.add(supportRod);
  }

  const trouserMat = bottom
    ? createGarmentMaterial(bottom, { isSoftwareGl: isSw, lodTier })
    : createFabricTrimMaterial(
        options?.studioCardSlot ? '#26272D' : '#18191D',
        'wool',
        isSw,
        THREE.FrontSide,
        lodTier,
      );
  const isCargo = bottom?.garment3d.style === 'cargo';

  const pelvis = new THREE.Mesh(geos.pelvis, trouserMat);
  pelvis.scale.set(1.18, 1, 0.78);
  pelvis.position.y = baseY + 0.84;
  group.add(pelvis);

  const isChelseaBoot = footwear?.id === 'prod-chelsea-boots';
  const bootMat = footwear
    ? createFabricTrimMaterial(
        footwear.garment3d.baseColorHex,
        inferFabricMaterialClass(footwear),
        isSw,
        THREE.FrontSide,
        lodTier,
      )
    : createFabricTrimMaterial('#1C1D22', 'leather', isSw, THREE.FrontSide, lodTier);
  const soleMat = getSharedBoutiqueSimpleMat(
    'manSole',
    isChelseaBoot ? '#1E1815' : '#EFECE6',
    lodTier,
    0.74,
    0.04,
  );
  const shoeAccentMat = getSharedBoutiqueSimpleMat(
    'manShoeAccent',
    footwear?.garment3d.secondaryColorHex || '#B91C1C',
    lodTier,
    0.48,
    0.06,
  );

  const legGeo = isCargo ? geos.trouserLegCargo : geos.trouserLegTailored;
  ([-1, 1] as const).forEach((side) => {
    const legPivot = new THREE.Group();
    const hipX = side * 0.106;
    legPivot.position.set(hipX, baseY + 0.84, 0);

    if (useEditorialPose) {
      if (side === 1) {
        legPivot.rotation.set(-0.055, -0.08, -0.025);
      } else {
        legPivot.rotation.set(0.03, 0.04, 0.015);
      }
    } else {
      legPivot.rotation.z = side * -0.02;
    }

    const legMesh = new THREE.Mesh(legGeo, trouserMat);
    legMesh.position.y = -0.84;
    legMesh.castShadow = castShadows;
    legPivot.add(legMesh);

    if (lodTier === 0 && isCargo) {
      const pocket = new THREE.Mesh(geos.pocketGeo, trouserMat);
      pocket.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      pocket.position.set(side * 0.082, -0.28, 0.012);
      legPivot.add(pocket);
    }

    const foot = createSculptedFootMesh(bootMat, soleMat, shoeAccentMat, isChelseaBoot, lodTier);
    foot.position.set(0, -0.84, 0);
    foot.rotation.y = side * 0.07;
    legPivot.add(foot);

    group.add(legPivot);
  });

  // Upper Body Assembly (Torso, Outerwear, Arms, Sculpted Neck & Head)
  const upperBody = new THREE.Group();
  upperBody.position.y = baseY + 0.84;
  if (useEditorialPose) {
    upperBody.rotation.y = 0.045;
  }

  const useNeutralTop = Boolean(options?.studioCardSlot === 'bottom' && !top);
  const topColor = useNeutralTop ? '#24252B' : top?.garment3d.baseColorHex || '#EDEAE2';
  const topFabricClass = top && !useNeutralTop ? inferFabricMaterialClass(top) : 'cotton';
  const topSolidMat = createFabricTrimMaterial(topColor, topFabricClass, isSw, THREE.FrontSide, lodTier);
  const topBodyMat =
    top && !useNeutralTop
      ? createGarmentMaterial(top, { isSoftwareGl: isSw, lodTier })
      : topSolidMat;

  const isStreetTop = top?.garment3d.style === 'hoodie' || top?.garment3d.style === 'tshirt';
  const torsoMesh = new THREE.Mesh(isStreetTop ? geos.torsoStreet : geos.torsoTailored, topBodyMat);
  torsoMesh.scale.set(1.22, 1.0, 0.74);
  torsoMesh.castShadow = castShadows;
  upperBody.add(torsoMesh);

  if (lodTier < 2) {
    const manBelt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.168, 0.168, 0.036, lodTier === 0 ? 20 : 10),
      createFabricTrimMaterial('#1A1817', 'leather', isSw, THREE.FrontSide, lodTier),
    );
    manBelt.scale.set(1.18, 1, 0.78);
    manBelt.position.y = 0.014;
    upperBody.add(manBelt);

    if (lodTier === 0) {
      const manBuckle = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, 0.042, 0.012),
        getSharedBoutiqueSimpleMat('manBuckleBronze', '#B58E58', lodTier, 0.28, 0.82),
      );
      manBuckle.position.set(0, 0.014, 0.132);
      upperBody.add(manBuckle);
    }
  }

  if (!outerwear && top?.garment3d.style === 'hoodie') {
    const hood = new THREE.Mesh(geos.hoodDraped, topSolidMat);
    hood.position.set(0, 0.52, -0.02);
    upperBody.add(hood);

    if (lodTier === 0) {
      const kPocket = new THREE.Mesh(geos.kangarooPocketGeo, topSolidMat);
      kPocket.position.set(0, 0.07, 0.138);
      upperBody.add(kPocket);
    }
  } else if (lodTier < 2 && !outerwear && top && top.garment3d.style !== 'tshirt') {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.074, 0.06, lodTier === 0 ? 16 : 8),
      topSolidMat,
    );
    collar.position.y = 0.575;
    upperBody.add(collar);
  }

  let outerSolidMat: THREE.Material | null = null;
  let outerTrimMat: THREE.Material | null = null;

  if (outerwear) {
    const outerFabricClass = inferFabricMaterialClass(outerwear);
    const outerBodyMat = createGarmentMaterial(outerwear, {
      side: THREE.DoubleSide,
      isSoftwareGl: isSw,
      lodTier,
    });
    outerSolidMat = createFabricTrimMaterial(
      outerwear.garment3d.baseColorHex,
      outerFabricClass,
      isSw,
      THREE.FrontSide,
      lodTier,
    );
    outerTrimMat = createFabricTrimMaterial(
      outerwear.garment3d.secondaryColorHex || '#B91C1C',
      outerFabricClass,
      isSw,
      THREE.FrontSide,
      lodTier,
    );

    const isLong = outerwear.garment3d.style === 'overcoat' || outerwear.garment3d.style === 'haori';
    const isHaoriStyle = outerwear.garment3d.style === 'haori';
    const coatShell = new THREE.Mesh(isLong ? geos.coatLong : geos.coatShort, outerBodyMat);
    coatShell.scale.set(1.24, 1.0, 0.78);
    coatShell.castShadow = castShadows;
    upperBody.add(coatShell);

    const lapelMat = isHaoriStyle ? outerTrimMat : outerSolidMat;
    if (lodTier < 2) {
      ([-1, 1] as const).forEach((side) => {
        const lapel = new THREE.Mesh(geos.lapelGeo, lapelMat);
        lapel.scale.set(side > 0 ? 0.88 : -0.88, isLong ? 1.08 : 0.82, 0.9);
        lapel.position.set(side * 0.068, isLong ? 0.08 : 0.19, 0.142);
        lapel.rotation.set(-0.07, side * -0.26, side * -0.06);
        upperBody.add(lapel);
      });
    } else if (isHaoriStyle) {
      const lapelStrip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.44, 0.025), lapelMat);
      lapelStrip.position.set(0, 0.25, 0.146);
      upperBody.add(lapelStrip);
    }
  }

  const isTshirtOnly = !outerwear && top?.garment3d.style === 'tshirt';
  const isHaori = outerwear?.garment3d.style === 'haori';
  const sleeveMat = outerSolidMat || topSolidMat;
  const upperArmGeo = isHaori ? geos.armUpperHaori : geos.armUpperTailored;
  const forearmGeo = isHaori
    ? geos.forearmHaori
    : isTshirtOnly
      ? geos.forearmBare
      : geos.forearmTailored;

  ([-1, 1] as const).forEach((side) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.214, 0.505, 0);
    armPivot.rotation.z = side * 0.09;
    if (useEditorialPose) {
      armPivot.rotation.x = side === 1 ? -0.08 : 0.05;
    }

    const upperArm = new THREE.Mesh(upperArmGeo, sleeveMat);
    upperArm.castShadow = castShadows;
    armPivot.add(upperArm);

    const forearmGrp = new THREE.Group();
    forearmGrp.position.set(0, -0.245, 0);
    forearmGrp.rotation.x = useEditorialPose ? (side === 1 ? -0.24 : -0.14) : -0.18;
    forearmGrp.rotation.z = side * -0.06;

    if (!isHaori && lodTier < 2) {
      const elbowBlend = new THREE.Mesh(
        new THREE.SphereGeometry(isTshirtOnly ? 0.042 : 0.048, lodTier === 0 ? 12 : 6, 6),
        isTshirtOnly ? formMat : sleeveMat,
      );
      forearmGrp.add(elbowBlend);
    }

    const forearmMat = isTshirtOnly ? formMat : sleeveMat;
    const forearm = new THREE.Mesh(forearmGeo, forearmMat);
    forearm.castShadow = castShadows;
    forearmGrp.add(forearm);

    if (isHaori && outerTrimMat && lodTier < 2) {
      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.086, 0.091, 0.085, lodTier === 0 ? 16 : 8),
        outerTrimMat,
      );
      cuff.position.y = -0.185;
      forearmGrp.add(cuff);
    }

    const hand = createSculptedHandMesh(formMat, side, lodTier);
    hand.position.y = -0.228;
    forearmGrp.add(hand);

    armPivot.add(forearmGrp);
    upperBody.add(armPivot);
  });

  const headForm = new THREE.Mesh(geos.mannequinHead, formMat);
  headForm.position.y = 0.545;
  if (useEditorialPose) {
    headForm.rotation.set(0.02, 0.07, -0.015);
  }
  headForm.castShadow = castShadows;
  upperBody.add(headForm);

  group.add(upperBody);

  if (options?.isInteractiveProp && !options?.hidePlinth && lodTier < 2) {
    group.add(createContactShadow(0.56));
  }

  return group;
}

let cachedMarbleSet: ReturnType<typeof createDarkMarbleTexture> | null = null;
function getSharedDarkMarble(): ReturnType<typeof createDarkMarbleTexture> {
  if (!cachedMarbleSet) {
    cachedMarbleSet = createDarkMarbleTexture(1, 2);
  }
  return cachedMarbleSet;
}

const tieredStoreMats = new Map<string, THREE.Material>();

function getStoreFurnitureMats(
  lodTier: LodLevel,
  walnutTex: THREE.CanvasTexture,
  marbleTexSet: ReturnType<typeof createDarkMarbleTexture>,
  isSoftwareGl: boolean,
) {
  const getOrCreate = (key: string, factory: () => THREE.Material) => {
    const existing = tieredStoreMats.get(key);
    if (existing) return existing;
    const mat = factory();
    mat.userData.sharedResource = true;
    tieredStoreMats.set(key, mat);
    return mat;
  };

  const bronzeMat = getOrCreate(`bronze::L${lodTier}`, () =>
    lodTier === 2
      ? new THREE.MeshLambertMaterial({ color: '#B58E58' })
      : new THREE.MeshStandardMaterial({ color: '#B58E58', roughness: 0.28, metalness: 0.78 }),
  );
  const matteSteelMat = getOrCreate(`steel::L${lodTier}`, () =>
    lodTier === 2
      ? new THREE.MeshLambertMaterial({ color: '#141518' })
      : new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.42, metalness: 0.58 }),
  );
  const walnutMat = getOrCreate(`walnut::L${lodTier}::${walnutTex.uuid}`, () =>
    lodTier === 2
      ? new THREE.MeshLambertMaterial({ color: '#5A3D29' })
      : new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: walnutTex, roughness: 0.58, metalness: 0.05 }),
  );
  const darkMarbleMat = getOrCreate(`marble::L${lodTier}::${marbleTexSet.map.uuid}`, () =>
    lodTier === 2
      ? new THREE.MeshLambertMaterial({ color: '#1A1B20' })
      : new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          map: marbleTexSet.map,
          roughnessMap: lodTier === 0 ? marbleTexSet.roughnessMap : null,
          roughness: 0.34,
          metalness: 0.12,
        }),
  );
  const warmLedMat = getOrCreate(`warmLed`, () =>
    new THREE.MeshStandardMaterial({
      color: '#FFF5DC',
      emissive: '#FFB86B',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const glassMat = getOrCreate(`vitrineGlass::L${lodTier}::${isSoftwareGl}`, () =>
    lodTier === 0 && !isSoftwareGl
      ? new THREE.MeshPhysicalMaterial({
          color: '#D8E3EC',
          roughness: 0.06,
          metalness: 0.04,
          transmission: 0.82,
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        })
      : new THREE.MeshLambertMaterial({
          color: '#B8C6D4',
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        }),
  );

  return { bronzeMat, matteSteelMat, walnutMat, darkMarbleMat, warmLedMat, glassMat };
}

/**
 * Builds local-space (0, 0, 0) geometry for a store scene object at the requested LOD tier (0, 1, or 2).
 * Used by BoutiqueLodManager to assemble/stream LOD hierarchies without moving transforms or breaking IDs.
 */
export function createStoreObjectLodTierMesh(
  obj: StoreSceneObject,
  lodTier: LodLevel,
  productsById: Record<string, Product>,
  walnutTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  sharedDarkMarble?: ReturnType<typeof createDarkMarbleTexture>,
  mirrorManager?: MirrorSystemManager,
): THREE.Group {
  const group = new THREE.Group();
  const assignedProducts = obj.productIds.map((id) => productsById[id]).filter(Boolean);
  const marbleTexSet = sharedDarkMarble || getSharedDarkMarble();
  const { bronzeMat, matteSteelMat, walnutMat, darkMarbleMat, warmLedMat, glassMat } =
    getStoreFurnitureMats(lodTier, walnutTex, marbleTexSet, isSoftwareGl);
  const castShadows = lodTier === 0 && !isSoftwareGl;
  const receiveShadows = lodTier === 0 && !isSoftwareGl;

  if (obj.type === 'island') {
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.35, 0.22, 8), darkMarbleMat);
    tier1.position.y = 0.11;
    tier1.rotation.y = Math.PI / 8;
    tier1.receiveShadow = receiveShadows;
    group.add(tier1);

    if (lodTier < 2) {
      const led1 = new THREE.Mesh(new THREE.CylinderGeometry(3.27, 3.27, 0.035, 8), warmLedMat);
      led1.position.y = 0.025;
      led1.rotation.y = Math.PI / 8;
      group.add(led1);
    }

    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.75, 0.22, 8), darkMarbleMat);
    tier2.position.y = 0.33;
    tier2.rotation.y = Math.PI / 8;
    tier2.receiveShadow = receiveShadows;
    group.add(tier2);

    if (lodTier === 0) {
      const led2 = new THREE.Mesh(new THREE.CylinderGeometry(2.67, 2.67, 0.03, 8), warmLedMat);
      led2.position.y = 0.23;
      led2.rotation.y = Math.PI / 8;
      group.add(led2);
    }

    const pedLeft = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.54), darkMarbleMat);
    pedLeft.position.set(-0.92, 0.64, 0.85);
    group.add(pedLeft);

    const bonsaiSmall = createBonsaiPlanter('#3A6B2C', 0.2, lodTier);
    bonsaiSmall.position.set(-0.92, 0.86, 0.85);
    group.add(bonsaiSmall);

    const pedRight = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.54), darkMarbleMat);
    pedRight.position.set(0.95, 0.6, 0.85);
    group.add(pedRight);

    const islandFoldStack = createFoldedGarmentStackMesh(assignedProducts, {
      stackCount: 3,
      isSoftwareGl,
      lodTier,
      overrideColors: ['#141518', '#B91C1C', '#EFECE6'],
    });
    islandFoldStack.position.set(0.95, 0.77, 0.85);
    islandFoldStack.rotation.y = 0.26;
    group.add(islandFoldStack);
  } else if (obj.type === 'mannequin') {
    const isIslandHero = obj.id.includes('island');
    const man = createDressedMannequin(assignedProducts, {
      isInteractiveProp: !isIslandHero,
      hidePlinth: isIslandHero,
      isSoftwareGl,
      lodTier,
    });
    group.add(man);
  } else if (obj.type === 'rack') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.12, 0.76), darkMarbleMat);
    base.position.y = 0.06;
    base.castShadow = castShadows;
    base.receiveShadow = receiveShadows;
    group.add(base);

    if (lodTier === 0) {
      const baseLed = new THREE.Mesh(new THREE.BoxGeometry(2.27, 0.028, 0.78), warmLedMat);
      baseLed.position.y = 0.018;
      group.add(baseLed);
    }

    const postSegs = lodTier === 0 ? 10 : 6;
    [-1.02, 1.02].forEach((px) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 1.72, postSegs),
        matteSteelMat,
      );
      post.position.set(px, 0.92, 0);
      group.add(post);
    });

    const rail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 2.08, lodTier === 0 ? 12 : 6),
      bronzeMat,
    );
    rail.rotation.z = Math.PI / 2;
    rail.position.y = 1.72;
    group.add(rail);

    if (lodTier === 0) {
      const topLed = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.024, 0.045), warmLedMat);
      topLed.position.set(0, 1.77, 0);
      group.add(topLed);
    }

    const garmentCount = Math.max(6, Math.min(7, Math.max(assignedProducts.length * 2, 6)));
    const rackHandles: RackGarmentRuntimeHandle[] = [];

    for (let i = 0; i < garmentCount; i++) {
      const prod = assignedProducts[i % Math.max(1, assignedProducts.length)];
      if (!prod) continue;
      const colorHex =
        prod.colors[i % Math.max(1, prod.colors.length)]?.hex || prod.garment3d.baseColorHex;
      const gx = -0.81 + (i / Math.max(1, garmentCount - 1)) * 1.62;

      const swayPivot = new THREE.Group();
      swayPivot.position.set(gx, 1.72, 0);

      const built = createHangingGarmentMesh(prod, {
        colorHex,
        isSoftwareGl,
        bronzeMat,
        walnutMat,
        matteSteelMat,
        lodTier,
      });
      const baseYaw = Math.PI / 2 + ((i % 3) - 1) * 0.022;
      built.group.rotation.y = baseYaw;
      swayPivot.add(built.group);
      group.add(swayPivot);

      if (lodTier === 0) {
        rackHandles.push({
          swayPivot,
          garmentRoot: built.group,
          product: prod,
          colorHex,
          stiffness: built.swayStiffness,
          damping: built.swayDamping,
          phase: i * 1.13,
          baseYaw,
        });
      }
    }
    if (lodTier === 0) {
      group.userData.rackGarmentItems = rackHandles;
    }
  } else if (obj.type === 'vitrine' || obj.type === 'showcase') {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 1.02), darkMarbleMat);
    ped.position.y = 0.36;
    ped.castShadow = castShadows;
    ped.receiveShadow = receiveShadows;
    group.add(ped);

    if (lodTier === 0) {
      const baseGlow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.035, 1.05), warmLedMat);
      baseGlow.position.y = 0.02;
      group.add(baseGlow);
    }

    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.07, 0.04, 1.04), bronzeMat);
    trim.position.y = 0.73;
    group.add(trim);

    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.44, 0.94), glassMat);
    glassBox.position.y = 0.97;
    glassBox.renderOrder = 3;
    group.add(glassBox);

    [-0.6, 0, 0.6].forEach((ix, idx) => {
      const prod = assignedProducts[idx % Math.max(1, assignedProducts.length)];
      if (!prod) return;
      const colorChoice =
        prod.colors[idx % Math.max(1, prod.colors.length)]?.hex || prod.garment3d.baseColorHex;
      const itemDisplay = createVitrineOrDisplayProductMesh(prod, {
        colorHex: colorChoice,
        isSoftwareGl,
        includeRiser: idx === 1,
        lodTier,
      });
      itemDisplay.position.set(ix, 0.75, 0);
      itemDisplay.rotation.y = (idx - 1) * -0.14;
      group.add(itemDisplay);
    });
  } else if (obj.type === 'shelf') {
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.7, 0.1), walnutMat);
    back.position.set(0, 1.35, -0.32);
    group.add(back);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.75, 0.08), matteSteelMat);
    frame.position.set(0, 1.37, -0.35);
    group.add(frame);

    [0.55, 1.25, 1.95, 2.6].forEach((sy) => {
      const shelfBoard = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.06, 0.62), matteSteelMat);
      shelfBoard.position.set(0, sy, -0.05);
      group.add(shelfBoard);

      if (lodTier === 0) {
        const shelfLed = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.02, 0.04), warmLedMat);
        shelfLed.position.set(0, sy - 0.035, 0.2);
        group.add(shelfLed);
      }
    });

    assignedProducts.slice(0, 3).forEach((prod, i) => {
      const stack = createFoldedGarmentStackMesh([prod], {
        stackCount: i === 1 ? 3 : 2,
        isSoftwareGl,
        lodTier,
      });
      stack.position.set(-0.72 + i * 0.72, 1.28, -0.02);
      stack.rotation.y = (i - 1) * 0.08;
      group.add(stack);
    });

    assignedProducts.slice(0, 2).forEach((prod, i) => {
      const altColor = prod.colors[1]?.hex || prod.garment3d.baseColorHex;
      const upperStack = createFoldedGarmentStackMesh([prod], {
        stackCount: 2,
        isSoftwareGl,
        lodTier,
        overrideColors: [altColor, prod.garment3d.baseColorHex],
      });
      upperStack.position.set(-0.5 + i * 1.0, 1.98, -0.03);
      group.add(upperStack);
    });

    if (assignedProducts[0]) {
      const lowerStack = createFoldedGarmentStackMesh(assignedProducts, {
        stackCount: 2,
        isSoftwareGl,
        lodTier,
      });
      lowerStack.position.set(-0.55, 0.58, -0.02);
      group.add(lowerStack);
    }
    const beltProd = productsById['prod-belt-bronze-buckle'] || assignedProducts[0];
    if (beltProd) {
      const accessory = createVitrineBeltDisplayMesh(beltProd, { isSoftwareGl, lodTier });
      accessory.position.set(0.55, 0.58, -0.02);
      group.add(accessory);
    }
  } else if (obj.type === 'table') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.76, 0.98), darkMarbleMat);
    plinth.position.y = 0.38;
    plinth.castShadow = castShadows;
    plinth.receiveShadow = receiveShadows;
    group.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.045, 1.02), bronzeMat);
    trim.position.y = 0.77;
    group.add(trim);

    assignedProducts.slice(0, 3).forEach((prod, i) => {
      const stack = createFoldedGarmentStackMesh([prod], {
        stackCount: i === 1 ? 3 : 2,
        isSoftwareGl,
        lodTier,
      });
      stack.position.set(-0.52 + i * 0.52, 0.792, 0);
      stack.rotation.y = (i - 1) * 0.1;
      group.add(stack);
    });
  } else if (obj.type === 'counter') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.04, 1.02), darkMarbleMat);
    body.position.y = 0.52;
    body.castShadow = castShadows;
    body.receiveShadow = receiveShadows;
    group.add(body);

    if (lodTier < 2) {
      const baseLed = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.035, 1.05), warmLedMat);
      baseLed.position.y = 0.02;
      group.add(baseLed);
    }

    const topReveal = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.04, 1.05), bronzeMat);
    topReveal.position.y = 1.05;
    group.add(topReveal);

    const terminalMat = getSharedBoutiqueSimpleMat('posBody', '#0D0E11', lodTier, 0.2, 0.6);
    const screenMat = getSharedBoutiqueSimpleMat('posScreen', '#27313D', 2, 0.4, 0.0);
    [-0.95, 0.9].forEach((tx) => {
      const terminal = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.3, 0.04), terminalMat);
      terminal.position.set(tx, 1.24, 0.06);
      terminal.rotation.x = -0.22;
      group.add(terminal);

      if (lodTier < 2) {
        const screenGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.24), screenMat);
        screenGlow.position.set(tx, 1.24, 0.082);
        screenGlow.rotation.x = -0.22;
        group.add(screenGlow);
      }
    });

    const counterBeltProd =
      assignedProducts.find((p) => p.garment3d.slot === 'accessory') || assignedProducts[0];
    if (counterBeltProd) {
      const trayDisplay = createVitrineOrDisplayProductMesh(counterBeltProd, {
        isSoftwareGl,
        lodTier,
      });
      trayDisplay.position.set(0, 1.07, 0.05);
      group.add(trayDisplay);
    }
  } else if (obj.type === 'bonsai' || obj.type === 'plant') {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.86), darkMarbleMat);
    ped.position.y = 0.21;
    group.add(ped);
    const bonsai = createBonsaiPlanter(
      obj.type === 'bonsai' ? '#B91C1C' : '#2D5A27',
      0.32,
      lodTier,
    );
    bonsai.position.y = 0.42;
    group.add(bonsai);
  } else if (obj.type === 'mirror') {
    if (mirrorManager) {
      const mirrorGrp = mirrorManager.createMirrorMesh(obj, bronzeMat, matteSteelMat, warmLedMat);
      group.add(mirrorGrp);
    } else {
      const mw = obj.mirrorConfig?.width ?? (obj.mirrorConfig?.isFittingMirror ? 1.85 : 1.24);
      const mh = obj.mirrorConfig?.height ?? (obj.mirrorConfig?.isFittingMirror ? 2.42 : 2.28);
      const fStyle = obj.mirrorConfig?.frameStyle || 'bronze';
      const frameMat = fStyle === 'obsidian' ? matteSteelMat : bronzeMat;
      if (fStyle !== 'frameless') {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(mw + 0.12, mh + 0.12, 0.08), frameMat);
        frame.position.y = mh / 2 + 0.04;
        group.add(frame);
      }
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(mw, mh),
        getSharedBoutiqueSimpleMat('editorMirrorGlass', '#DCE3E8', lodTier, 0.08, 0.88),
      );
      glass.position.set(0, mh / 2 + 0.04, 0.045);
      group.add(glass);
    }
  } else {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.96, 4.35, 0.96), darkMarbleMat);
    col.position.y = 2.175;
    group.add(col);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 1.0), bronzeMat);
    trim.position.y = 0.04;
    group.add(trim);
  }

  return group;
}

/**
 * Builds composite 3D Neo-Tokyo boutique display furniture with full world transform applied.
 */
export function createStoreObjectMesh(
  obj: StoreSceneObject,
  productsById: Record<string, Product>,
  walnutTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  sharedDarkMarble?: ReturnType<typeof createDarkMarbleTexture>,
  mirrorManager?: MirrorSystemManager,
  lodTier: LodLevel = 0,
): THREE.Group {
  const group = createStoreObjectLodTierMesh(
    obj,
    lodTier,
    productsById,
    walnutTex,
    isSoftwareGl,
    sharedDarkMarble,
    mirrorManager,
  );
  group.position.set(obj.x, obj.y, obj.z);
  group.rotation.y = obj.rotationY;
  group.scale.set(obj.scaleX, obj.scaleY, obj.scaleZ);
  group.userData.sceneObject = obj;
  return group;
}

/**
 * Safely disposes shared cached anatomical geometries and boutique furniture materials on teardown.
 */
export function disposeBoutiqueSharedGeometries(): void {
  for (const geos of cachedAnatomicalByTier.values()) {
    geos.torsoTailored.dispose();
    geos.torsoStreet.dispose();
    geos.coatShort.dispose();
    geos.coatLong.dispose();
    geos.pelvis.dispose();
    geos.trouserLegTailored.dispose();
    geos.trouserLegCargo.dispose();
    geos.armUpperTailored.dispose();
    geos.armUpperHaori.dispose();
    geos.forearmTailored.dispose();
    geos.forearmBare.dispose();
    geos.forearmHaori.dispose();
    geos.shoeSole.dispose();
    geos.shoeVamp.dispose();
    geos.lapelGeo.dispose();
    geos.pocketGeo.dispose();
    geos.kangarooPocketGeo.dispose();
    geos.mannequinHead.dispose();
    geos.hoodDraped.dispose();
  }
  cachedAnatomicalByTier.clear();

  for (const mat of sharedBoutiqueMats.values()) {
    mat.dispose();
  }
  sharedBoutiqueMats.clear();

  for (const mat of tieredStoreMats.values()) {
    mat.dispose();
  }
  tieredStoreMats.clear();

  if (cachedMarbleSet) {
    cachedMarbleSet.map.dispose();
    cachedMarbleSet.roughnessMap.dispose();
    cachedMarbleSet.bumpMap.dispose();
    cachedMarbleSet = null;
  }
}
