import * as THREE from 'three';
import type { AvatarProfile, Product, StoreSceneObject } from '../types/domain';
import { getGarmentFabricTexture } from './garmentTextures';
import { createDarkMarbleTexture } from './proceduralTextures';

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

let cachedAnatomicalGeos: SharedAnatomicalGeos | null = null;

function buildSculptedMannequinHead(): THREE.LatheGeometry {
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
  const geo = new THREE.LatheGeometry(headPts, 28, -Math.PI, Math.PI * 2);

  // Subtle anatomical facial-plane sculpting on vertices (chin, brow ridge, nose bridge, flatter temples)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Narrower natural cranial width vs depth
    x *= 0.85;

    // Project facial front (+Z) slightly forward vs occiput back (-Z)
    const frontFactor = Math.max(0, z / 0.095);
    const centerMask = Math.exp(-(x * x) / 0.0014);

    if (y > 0.115 && y < 0.155 && z > 0) {
      // Sculpted chin & jawline forward contour
      z += 0.016 * frontFactor * Math.exp(-(y - 0.132) * (y - 0.132) / 0.00045);
    }
    if (y > 0.155 && y < 0.215 && z > 0) {
      // Subtle nose bridge plane (architectural museum mannequin style, realistic not cartoonish)
      z += 0.017 * frontFactor * centerMask * Math.sin(((y - 0.155) / 0.06) * Math.PI);
    }
    if (y > 0.21 && y < 0.245 && z > 0) {
      // Subtle brow ridge projection
      z += 0.01 * frontFactor;
    }
    if (y > 0.15 && y < 0.28 && z < 0) {
      // Occipital skull fullness at back of head
      z -= 0.012 * Math.sin(((y - 0.15) / 0.13) * Math.PI) * Math.max(0, -z / 0.09);
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function getSharedAnatomicalGeos(): SharedAnatomicalGeos {
  if (cachedAnatomicalGeos) return cachedAnatomicalGeos;

  // Tailored torso profile (Y from 0 = waist/hip hem to 0.58 = neck base).
  // phiStart = -Math.PI, phiLength = 2*PI puts UV u=0.5 directly on +Z front chest.
  const tailoredPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.162, 0.01),
    new THREE.Vector2(0.156, 0.09),
    new THREE.Vector2(0.144, 0.2),   // natural waist taper
    new THREE.Vector2(0.168, 0.34),  // ribcage flare
    new THREE.Vector2(0.192, 0.45),  // sculpted pectoral chest
    new THREE.Vector2(0.184, 0.51),  // upper chest / trapezius slope
    new THREE.Vector2(0.112, 0.555), // clavicle slope
    new THREE.Vector2(0.058, 0.58),  // neck base
  ];
  const torsoTailored = new THREE.LatheGeometry(tailoredPts, 28, -Math.PI, Math.PI * 2);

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
  const torsoStreet = new THREE.LatheGeometry(streetPts, 28, -Math.PI, Math.PI * 2);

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
  const coatShort = new THREE.LatheGeometry(shortCoatPts, 28, 0.28, Math.PI * 2 - 0.56);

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
  const coatLong = new THREE.LatheGeometry(longCoatPts, 28, 0.26, Math.PI * 2 - 0.52);

  // Anatomical pelvis/hip bridge connecting upper trouser thighs
  const pelvisPts = [
    new THREE.Vector2(0.01, -0.06),
    new THREE.Vector2(0.145, -0.02),
    new THREE.Vector2(0.172, 0.06),
    new THREE.Vector2(0.165, 0.14),
    new THREE.Vector2(0.01, 0.15),
  ];
  const pelvis = new THREE.LatheGeometry(pelvisPts, 24, -Math.PI, Math.PI * 2);

  // Continuous sculpted trouser legs (ankle y=0.07 -> knee y=0.43 -> upper thigh y=0.86)
  const trouserLegTailored = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.056, 0.07),
      new THREE.Vector2(0.061, 0.13),
      new THREE.Vector2(0.069, 0.27),
      new THREE.Vector2(0.066, 0.42),
      new THREE.Vector2(0.077, 0.56),
      new THREE.Vector2(0.092, 0.73),
      new THREE.Vector2(0.096, 0.86),
    ],
    20,
    -Math.PI,
    Math.PI * 2,
  );

  const trouserLegCargo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.066, 0.07),
      new THREE.Vector2(0.076, 0.15),
      new THREE.Vector2(0.084, 0.29),
      new THREE.Vector2(0.081, 0.43),
      new THREE.Vector2(0.094, 0.58),
      new THREE.Vector2(0.106, 0.74),
      new THREE.Vector2(0.108, 0.86),
    ],
    20,
    -Math.PI,
    Math.PI * 2,
  );

  // Anatomical sculpted upper arm & forearm profiles (origin at joint pivot, extending downward)
  const armUpperTailored = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.047, -0.255),
      new THREE.Vector2(0.053, -0.18),
      new THREE.Vector2(0.059, -0.09),
      new THREE.Vector2(0.062, -0.02),
      new THREE.Vector2(0.044, 0.03),
      new THREE.Vector2(0.001, 0.042),
    ],
    18,
  );

  const armUpperHaori = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.078, -0.255),
      new THREE.Vector2(0.08, -0.14),
      new THREE.Vector2(0.082, -0.03),
      new THREE.Vector2(0.056, 0.03),
      new THREE.Vector2(0.001, 0.044),
    ],
    18,
  );

  const forearmTailored = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.035, -0.235),
      new THREE.Vector2(0.041, -0.16),
      new THREE.Vector2(0.049, -0.06),
      new THREE.Vector2(0.048, 0.0),
      new THREE.Vector2(0.03, 0.024),
    ],
    16,
  );

  const forearmBare = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.028, -0.235),
      new THREE.Vector2(0.034, -0.16),
      new THREE.Vector2(0.043, -0.06),
      new THREE.Vector2(0.041, 0.0),
      new THREE.Vector2(0.024, 0.02),
    ],
    16,
  );

  const forearmHaori = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.088, -0.235),
      new THREE.Vector2(0.085, -0.12),
      new THREE.Vector2(0.081, 0.0),
      new THREE.Vector2(0.05, 0.02),
    ],
    16,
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

  const shoeSole = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 12,
  });
  shoeSole.rotateX(Math.PI / 2);

  const shoeVamp = new THREE.SphereGeometry(0.056, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58);
  shoeVamp.scale(0.95, 0.85, 1.95);

  // Beveled lapel band
  const lapelShape = new THREE.Shape();
  lapelShape.moveTo(0, 0);
  lapelShape.lineTo(0.058, 0.015);
  lapelShape.lineTo(0.042, 0.42);
  lapelShape.lineTo(0.005, 0.44);
  lapelShape.closePath();
  const lapelGeo = new THREE.ExtrudeGeometry(lapelShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });

  // Beveled 3D cargo pocket
  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-0.055, -0.08);
  pocketShape.lineTo(0.055, -0.08);
  pocketShape.lineTo(0.055, 0.07);
  pocketShape.lineTo(0.045, 0.085);
  pocketShape.lineTo(-0.045, 0.085);
  pocketShape.lineTo(-0.055, 0.07);
  pocketShape.closePath();
  const pocketGeo = new THREE.ExtrudeGeometry(pocketShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });

  // Hoodie kangaroo pocket
  const kShape = new THREE.Shape();
  kShape.moveTo(-0.11, 0);
  kShape.lineTo(0.11, 0);
  kShape.lineTo(0.095, 0.12);
  kShape.lineTo(0.058, 0.145);
  kShape.lineTo(-0.058, 0.145);
  kShape.lineTo(-0.095, 0.12);
  kShape.closePath();
  const kangarooPocketGeo = new THREE.ExtrudeGeometry(kShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });

  const mannequinHead = buildSculptedMannequinHead();

  // Draped hoodie hood collar behind neck
  const hoodPts = [
    new THREE.Vector2(0.105, 0.0),
    new THREE.Vector2(0.145, 0.045),
    new THREE.Vector2(0.135, 0.105),
    new THREE.Vector2(0.095, 0.135),
  ];
  const hoodDraped = new THREE.LatheGeometry(hoodPts, 18, Math.PI * 0.35, Math.PI * 1.3);

  cachedAnatomicalGeos = {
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
  return cachedAnatomicalGeos;
}

function createSculptedFootMesh(
  shoeMat: THREE.Material,
  soleMat: THREE.Material,
  accentMat: THREE.Material,
  isBoot: boolean,
): THREE.Group {
  const geos = getSharedAnatomicalGeos();
  const shoeGrp = new THREE.Group();

  const sole = new THREE.Mesh(geos.shoeSole, soleMat);
  sole.position.set(0, 0.025, 0.032);
  shoeGrp.add(sole);

  const vamp = new THREE.Mesh(geos.shoeVamp, shoeMat);
  vamp.position.set(0, 0.032, 0.068);
  vamp.castShadow = true;
  shoeGrp.add(vamp);

  // Sculpted heel counter + ankle collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(isBoot ? 0.056 : 0.052, 0.056, isBoot ? 0.145 : 0.085, 16),
    shoeMat,
  );
  collar.scale.set(0.92, 1, 1.15);
  collar.position.set(0, isBoot ? 0.095 : 0.068, -0.008);
  collar.castShadow = true;
  shoeGrp.add(collar);

  if (isBoot) {
    // Chelsea elastic side gusset
    const gusset = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.075, 12),
      new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.92 }),
    );
    gusset.scale.set(0.95, 1, 0.65);
    gusset.position.set(0, 0.105, -0.01);
    shoeGrp.add(gusset);
  } else {
    // Sneaker tongue & crimson accent heel tab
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

  return shoeGrp;
}

function createSculptedHandMesh(handMat: THREE.Material, side: -1 | 1): THREE.Group {
  const handGrp = new THREE.Group();
  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), handMat);
  wrist.scale.set(0.76, 0.9, 1.0);
  handGrp.add(wrist);

  const palm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.072, 12), handMat);
  palm.scale.set(0.54, 1, 1.08);
  palm.position.set(0, -0.036, 0.004);
  handGrp.add(palm);

  const fingers = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.014, 0.076, 12), handMat);
  fingers.scale.set(0.5, 1, 0.98);
  fingers.position.set(side * -0.005, -0.098, 0.008);
  fingers.rotation.z = side * 0.09;
  handGrp.add(fingers);

  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.008, 0.046, 8), handMat);
  thumb.position.set(side * -0.011, -0.042, 0.028);
  thumb.rotation.set(0.42, 0, side * -0.28);
  handGrp.add(thumb);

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
export function createAvatarRig(profile: AvatarProfile, equippedProducts: Product[] = []): AvatarRigRefs {
  const geos = getSharedAnatomicalGeos();
  const root = new THREE.Group();
  const hScale = profile.heightScale;
  const wScale = profile.shoulderWidth;

  const outerwear = equippedProducts.find((p) => p.garment3d.slot === 'outerwear');
  const top = equippedProducts.find((p) => p.garment3d.slot === 'top');
  const bottom = equippedProducts.find((p) => p.garment3d.slot === 'bottom');
  const footwear = equippedProducts.find((p) => p.garment3d.slot === 'footwear');

  const skinMat = new THREE.MeshStandardMaterial({ color: profile.skinHex, roughness: 0.6, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: profile.hairHex, roughness: 0.85, metalness: 0.05 });

  // Bottom garment material
  const trouserMat = bottom
    ? new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: getGarmentFabricTexture(bottom),
        roughness: bottom.garment3d.roughness,
        metalness: bottom.garment3d.metalness,
      })
    : new THREE.MeshStandardMaterial({ color: profile.trouserHex, roughness: 0.8, metalness: 0.02 });
  const isCargo = bottom?.garment3d.style === 'cargo';

  // Footwear materials
  const isChelseaBoot = footwear?.id === 'prod-chelsea-boots';
  const shoeMat = new THREE.MeshStandardMaterial({
    color: footwear?.garment3d.baseColorHex || '#16171B',
    roughness: footwear?.garment3d.roughness ?? 0.42,
    metalness: footwear?.garment3d.metalness ?? 0.14,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: isChelseaBoot || !footwear ? '#1E1B18' : '#EFECE6',
    roughness: 0.72,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: footwear?.garment3d.secondaryColorHex || profile.accentHex,
    roughness: 0.48,
  });

  // Top garment material
  const topSolidMat = new THREE.MeshStandardMaterial({
    color: top?.garment3d.baseColorHex || (outerwear ? '#ECE8E0' : profile.jacketHex),
    roughness: top?.garment3d.roughness ?? 0.78,
    metalness: top?.garment3d.metalness ?? 0.03,
  });
  const topBodyMat = top
    ? new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: getGarmentFabricTexture(top),
        roughness: top.garment3d.roughness,
        metalness: top.garment3d.metalness,
      })
    : topSolidMat;

  // Outerwear garment material
  const outerBodyMat = outerwear
    ? new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: getGarmentFabricTexture(outerwear),
        roughness: outerwear.garment3d.roughness,
        metalness: outerwear.garment3d.metalness,
        side: THREE.DoubleSide,
      })
    : null;
  const outerSolidMat = outerwear
    ? new THREE.MeshStandardMaterial({
        color: outerwear.garment3d.baseColorHex,
        roughness: outerwear.garment3d.roughness,
        metalness: outerwear.garment3d.metalness,
      })
    : null;
  const outerTrimMat = outerwear
    ? new THREE.MeshStandardMaterial({
        color: outerwear.garment3d.secondaryColorHex || '#B91C1C',
        roughness: 0.65,
      })
    : null;

  root.add(createContactShadow(0.42));

  // Pelvis / Hip block anchored to torso base so leg swing never creates a hip gap
  const torsoBaseY = 0.88 * hScale;

  const makeLeg = (side: -1 | 1) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.105 * wScale, 0.86 * hScale, 0);

    const thighRTop = isCargo ? 0.104 : 0.092;
    const thighRBot = isCargo ? 0.086 : 0.074;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(thighRTop, thighRBot, 0.44 * hScale, 14), trouserMat);
    upper.position.y = -0.21 * hScale;
    upper.castShadow = true;
    legPivot.add(upper);

    if (isCargo) {
      const pocket = new THREE.Mesh(geos.pocketGeo, trouserMat);
      pocket.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      pocket.position.set(side * 0.085, -0.28 * hScale, 0);
      legPivot.add(pocket);
    }

    const lower = new THREE.Mesh(
      new THREE.CylinderGeometry(thighRBot * 0.96, isCargo ? 0.068 : 0.056, 0.39 * hScale, 14),
      trouserMat,
    );
    lower.position.y = -0.60 * hScale;
    lower.castShadow = true;
    legPivot.add(lower);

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
    // Default avatar lapel insert when no catalog garment is worn
    const insert = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.05, 0.24 * hScale, 12),
      new THREE.MeshStandardMaterial({ color: profile.accentHex, roughness: 0.45 }),
    );
    insert.scale.set(1.1, 1, 0.45);
    insert.position.set(0, 0.42 * hScale, 0.115);
    torsoGroup.add(insert);
  }

  // Natural articulated arms with seamless shoulder blend, subtle elbow bend & sculpted hand
  const hasOuterwear = Boolean(outerwear);
  const isTshirtOnly = !hasOuterwear && top?.garment3d.style === 'tshirt';
  const isHaori = outerwear?.garment3d.style === 'haori';
  const sleeveMat = outerSolidMat || (top ? topSolidMat : topBodyMat);

  const makeArm = (side: -1 | 1) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.212 * wScale, 0.505 * hScale, 0);

    // Smooth blended deltoid shoulder cap tucked into torso clavicle slope
    const shoulder = new THREE.Mesh(
      new THREE.SphereGeometry(isHaori ? 0.078 : 0.061, 12, 10),
      sleeveMat,
    );
    shoulder.scale.set(0.88, 0.96, 0.88);
    armPivot.add(shoulder);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(isHaori ? 0.078 : 0.059, isHaori ? 0.076 : 0.051, 0.25 * hScale, 12),
      sleeveMat,
    );
    upperArm.position.set(side * 0.015, -0.12 * hScale, 0);
    upperArm.rotation.z = side * 0.11;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    // Forearm group angled naturally forward at the elbow
    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(side * 0.028, -0.24 * hScale, 0);
    forearmGroup.rotation.x = -0.2;
    forearmGroup.rotation.z = side * -0.07;

    const forearmMat = isTshirtOnly ? skinMat : sleeveMat;
    const forearm = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isHaori ? 0.082 : isTshirtOnly ? 0.044 : 0.051,
        isHaori ? 0.088 : isTshirtOnly ? 0.036 : 0.042,
        0.22 * hScale,
        12,
      ),
      forearmMat,
    );
    forearm.position.y = -0.11 * hScale;
    forearm.castShadow = true;
    forearmGroup.add(forearm);

    if (isHaori && outerTrimMat) {
      const cuff = new THREE.Mesh(
        new THREE.CylinderGeometry(0.086, 0.091, 0.085 * hScale, 12),
        outerTrimMat,
      );
      cuff.position.y = -0.18 * hScale;
      forearmGroup.add(cuff);
    }

    const hand = createSculptedHandMesh(skinMat, side);
    hand.position.y = -0.25 * hScale;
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
  animState: 'idle' | 'walk' | 'run' | 'inspect',
  time: number,
  dt: number,
) {
  const speedFreq = animState === 'run' ? 11 : animState === 'walk' ? 6.5 : 1.6;
  const swingAmp = animState === 'run' ? 0.72 : animState === 'walk' ? 0.42 : 0.04;
  const bobAmp = animState === 'run' ? 0.05 : animState === 'walk' ? 0.025 : 0.008;

  const targetLeftLeg = animState === 'idle' || animState === 'inspect' ? 0 : Math.sin(time * speedFreq) * swingAmp;
  const targetRightLeg = animState === 'idle' || animState === 'inspect' ? 0 : -Math.sin(time * speedFreq) * swingAmp;
  const targetLeftArm =
    animState === 'inspect'
      ? -0.55
      : animState === 'idle'
        ? Math.sin(time * 1.4) * 0.03
        : -Math.sin(time * speedFreq) * swingAmp * 0.8;
  const targetRightArm =
    animState === 'inspect'
      ? -0.95
      : animState === 'idle'
        ? -Math.sin(time * 1.4) * 0.03
        : Math.sin(time * speedFreq) * swingAmp * 0.8;

  const k = 1 - Math.exp(-12 * dt);
  rig.leftLeg.rotation.x = THREE.MathUtils.lerp(rig.leftLeg.rotation.x, targetLeftLeg, k);
  rig.rightLeg.rotation.x = THREE.MathUtils.lerp(rig.rightLeg.rotation.x, targetRightLeg, k);
  rig.leftArm.rotation.x = THREE.MathUtils.lerp(rig.leftArm.rotation.x, targetLeftArm, k);
  rig.rightArm.rotation.x = THREE.MathUtils.lerp(rig.rightArm.rotation.x, targetRightArm, k);
  rig.torsoGroup.position.y = THREE.MathUtils.lerp(
    rig.torsoGroup.position.y,
    rig.torsoBaseY + Math.abs(Math.sin(time * speedFreq)) * bobAmp,
    k,
  );
  rig.headGroup.rotation.y = THREE.MathUtils.lerp(
    rig.headGroup.rotation.y,
    animState === 'idle' ? Math.sin(time * 0.7) * 0.12 : 0,
    k,
  );
}

/**
 * Builds a multi-part sculpted Japanese Bonsai planter (matte ceramic pot + curved trunk + lush foliage pads).
 */
export function createBonsaiPlanter(leafColorHex = '#2D5A27', potRadius = 0.28): THREE.Group {
  const grp = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.4, metalness: 0.2 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#B58E58', roughness: 0.3, metalness: 0.72 });
  const barkMat = new THREE.MeshStandardMaterial({ color: '#2F2018', roughness: 0.9, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({ color: leafColorHex, roughness: 0.72, metalness: 0.03 });

  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(potRadius, potRadius * 0.82, potRadius * 0.65, 16),
    potMat,
  );
  pot.position.y = potRadius * 0.325;
  grp.add(pot);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(potRadius, 0.015, 6, 20), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = potRadius * 0.65;
  grp.add(rim);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, potRadius * 0.6, 0),
    new THREE.Vector3(-0.08 * potRadius * 3, potRadius * 1.4, 0.04),
    new THREE.Vector3(0.06 * potRadius * 3, potRadius * 2.1, -0.02),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, potRadius * 0.14, 8, false), barkMat);
  grp.add(trunk);

  const padPositions: Array<[number, number, number, number]> = [
    [0.08 * potRadius * 3, potRadius * 2.25, 0, potRadius * 0.78],
    [-0.18 * potRadius * 3, potRadius * 1.75, 0.08, potRadius * 0.56],
    [0.24 * potRadius * 3, potRadius * 1.65, -0.06, potRadius * 0.52],
  ];
  for (const [px, py, pz, r] of padPositions) {
    const pad = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), leafMat);
    pad.scale.set(1.25, 0.45, 1.05);
    pad.position.set(px, py, pz);
    grp.add(pad);
  }

  return grp;
}

/**
 * Builds a realistic, anatomically sculpted luxury menswear boutique mannequin
 * with museum-grade matte fiberglass finish, continuous LatheGeometry legs and arms,
 * sculpted facial-plane head & neck, natural editorial stance, and exact garment textures.
 */
export function createDressedMannequin(
  products: Product[],
  options?: {
    isInteractiveProp?: boolean;
    hidePlinth?: boolean;
    studioCardSlot?: Product['garment3d']['slot'];
  },
): THREE.Group {
  const geos = getSharedAnatomicalGeos();
  const group = new THREE.Group();
  const useEditorialPose = !options?.studioCardSlot;

  const plinthMat = new THREE.MeshStandardMaterial({ color: '#141519', roughness: 0.32, metalness: 0.25 });
  const brushedSteelMat = new THREE.MeshStandardMaterial({ color: '#A5A8AF', roughness: 0.28, metalness: 0.85 });
  const ledRimMat = new THREE.MeshStandardMaterial({
    color: '#FFF4DC',
    emissive: '#FFB86B',
    emissiveIntensity: 1.05,
    roughness: 0.2,
  });
  // Realistic matte museum-stone fiberglass boutique mannequin resin
  const formMat = new THREE.MeshStandardMaterial({
    color: '#B0A69A',
    roughness: 0.6,
    metalness: 0.04,
  });

  const baseY = options?.hidePlinth ? 0 : 0.14;

  if (!options?.hidePlinth) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.13, 8), plinthMat);
    plinth.position.y = 0.065;
    plinth.receiveShadow = true;
    plinth.castShadow = true;
    group.add(plinth);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.011, 6, 8), ledRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.132;
    group.add(rim);
  }

  const outerwear = products.find((p) => p.garment3d.slot === 'outerwear');
  const top = products.find((p) => p.garment3d.slot === 'top');
  const bottom = products.find((p) => p.garment3d.slot === 'bottom');
  const footwear = products.find((p) => p.garment3d.slot === 'footwear');

  // Standalone footwear card showcase
  if (options?.studioCardSlot === 'footwear') {
    const isBoot = footwear?.id === 'prod-chelsea-boots';
    const shoeMat = new THREE.MeshStandardMaterial({
      color: footwear?.garment3d.baseColorHex || '#1C1D22',
      roughness: footwear?.garment3d.roughness ?? 0.42,
      metalness: footwear?.garment3d.metalness ?? 0.15,
    });
    const soleMat = new THREE.MeshStandardMaterial({
      color: isBoot ? '#1E1815' : '#EFECE6',
      roughness: 0.72,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: footwear?.garment3d.secondaryColorHex || '#B91C1C',
      roughness: 0.45,
    });

    [-0.105, 0.105].forEach((lx, idx) => {
      const shoe = createSculptedFootMesh(shoeMat, soleMat, accentMat, isBoot);
      shoe.position.set(lx, 0, idx === 0 ? 0.02 : -0.02);
      shoe.rotation.y = idx === 0 ? 0.16 : -0.18;
      group.add(shoe);
    });
    return group;
  }

  if (!options?.studioCardSlot && !options?.hidePlinth) {
    // Low-profile brushed steel heel mount plate + slim rear calf support rod
    const footAnchor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.012, 24), brushedSteelMat);
    footAnchor.position.y = baseY + 0.005;
    group.add(footAnchor);

    const supportRod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.34, 10), brushedSteelMat);
    supportRod.position.set(-0.108, baseY + 0.17, -0.075);
    supportRod.rotation.x = 0.08;
    group.add(supportRod);
  }

  // Sculpted Trousers / Cargo streetwear pants
  const trouserMat = bottom
    ? new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: getGarmentFabricTexture(bottom),
        roughness: bottom.garment3d.roughness,
        metalness: bottom.garment3d.metalness,
      })
    : new THREE.MeshStandardMaterial({
        color: options?.studioCardSlot ? '#26272D' : '#18191D',
        roughness: 0.82,
        metalness: 0.02,
      });
  const isCargo = bottom?.garment3d.style === 'cargo';

  const pelvis = new THREE.Mesh(geos.pelvis, trouserMat);
  pelvis.scale.set(1.18, 1, 0.78);
  pelvis.position.y = baseY + 0.84;
  group.add(pelvis);

  // Sculpted Footwear
  const isChelseaBoot = footwear?.id === 'prod-chelsea-boots';
  const bootMat = new THREE.MeshStandardMaterial({
    color: footwear?.garment3d.baseColorHex || '#1C1D22',
    roughness: footwear?.garment3d.roughness ?? 0.5,
    metalness: footwear?.garment3d.metalness ?? 0.12,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: isChelseaBoot ? '#1E1815' : '#EFECE6',
    roughness: 0.74,
  });
  const shoeAccentMat = new THREE.MeshStandardMaterial({
    color: footwear?.garment3d.secondaryColorHex || '#B91C1C',
    roughness: 0.48,
  });

  const legGeo = isCargo ? geos.trouserLegCargo : geos.trouserLegTailored;
  ([-1, 1] as const).forEach((side) => {
    const legPivot = new THREE.Group();
    const hipX = side * 0.106;
    legPivot.position.set(hipX, baseY + 0.84, 0);

    // Natural contrapposto retail mannequin stance (right leg slightly forward)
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
    legMesh.castShadow = true;
    legPivot.add(legMesh);

    if (isCargo) {
      const pocket = new THREE.Mesh(geos.pocketGeo, trouserMat);
      pocket.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      pocket.position.set(side * 0.082, -0.28, 0.012);
      legPivot.add(pocket);
    }

    const foot = createSculptedFootMesh(bootMat, soleMat, shoeAccentMat, isChelseaBoot);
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
  const topSolidMat = new THREE.MeshStandardMaterial({
    color: topColor,
    roughness: top?.garment3d.roughness ?? 0.84,
    metalness: top?.garment3d.metalness ?? 0.02,
  });
  const topBodyMat =
    top && !useNeutralTop
      ? new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          map: getGarmentFabricTexture(top),
          roughness: top.garment3d.roughness,
          metalness: top.garment3d.metalness,
        })
      : topSolidMat;

  const isStreetTop = top?.garment3d.style === 'hoodie' || top?.garment3d.style === 'tshirt';
  const torsoMesh = new THREE.Mesh(
    isStreetTop ? geos.torsoStreet : geos.torsoTailored,
    topBodyMat,
  );
  torsoMesh.scale.set(1.22, 1.0, 0.74);
  torsoMesh.castShadow = true;
  upperBody.add(torsoMesh);

  if (!outerwear && top?.garment3d.style === 'hoodie') {
    const hood = new THREE.Mesh(geos.hoodDraped, topSolidMat);
    hood.position.set(0, 0.52, -0.02);
    upperBody.add(hood);

    const kPocket = new THREE.Mesh(geos.kangarooPocketGeo, topSolidMat);
    kPocket.position.set(0, 0.07, 0.138);
    upperBody.add(kPocket);
  } else if (!outerwear && top && top.garment3d.style !== 'tshirt') {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.074, 0.06, 16), topSolidMat);
    collar.position.y = 0.575;
    upperBody.add(collar);
  }

  // Outerwear (Haori kimono coat, overcoat, blazer, leather blouson)
  let outerSolidMat: THREE.MeshStandardMaterial | null = null;
  let outerTrimMat: THREE.MeshStandardMaterial | null = null;

  if (outerwear) {
    const outerBodyMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      map: getGarmentFabricTexture(outerwear),
      roughness: outerwear.garment3d.roughness,
      metalness: outerwear.garment3d.metalness,
      side: THREE.DoubleSide,
    });
    outerSolidMat = new THREE.MeshStandardMaterial({
      color: outerwear.garment3d.baseColorHex,
      roughness: outerwear.garment3d.roughness,
      metalness: outerwear.garment3d.metalness,
    });
    outerTrimMat = new THREE.MeshStandardMaterial({
      color: outerwear.garment3d.secondaryColorHex || '#B91C1C',
      roughness: 0.65,
    });

    const isLong = outerwear.garment3d.style === 'overcoat' || outerwear.garment3d.style === 'haori';
    const isHaoriStyle = outerwear.garment3d.style === 'haori';
    const coatShell = new THREE.Mesh(isLong ? geos.coatLong : geos.coatShort, outerBodyMat);
    coatShell.scale.set(1.24, 1.0, 0.78);
    coatShell.castShadow = true;
    upperBody.add(coatShell);

    const lapelMat = isHaoriStyle ? outerTrimMat! : outerSolidMat!;
    ([-1, 1] as const).forEach((side) => {
      const lapel = new THREE.Mesh(geos.lapelGeo, lapelMat);
      lapel.scale.set(side > 0 ? 0.88 : -0.88, isLong ? 1.08 : 0.82, 0.9);
      lapel.position.set(side * 0.068, isLong ? 0.08 : 0.19, 0.142);
      lapel.rotation.set(-0.07, side * -0.26, side * -0.06);
      upperBody.add(lapel);
    });
  }

  // Sculpted anatomical arms with natural bicep/elbow/forearm contour & editorial poise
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
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearmGrp = new THREE.Group();
    forearmGrp.position.set(0, -0.245, 0);
    forearmGrp.rotation.x = useEditorialPose ? (side === 1 ? -0.24 : -0.14) : -0.18;
    forearmGrp.rotation.z = side * -0.06;

    if (!isHaori) {
      const elbowBlend = new THREE.Mesh(
        new THREE.SphereGeometry(isTshirtOnly ? 0.042 : 0.048, 12, 10),
        isTshirtOnly ? formMat : sleeveMat,
      );
      forearmGrp.add(elbowBlend);
    }

    const forearmMat = isTshirtOnly ? formMat : sleeveMat;
    const forearm = new THREE.Mesh(forearmGeo, forearmMat);
    forearm.castShadow = true;
    forearmGrp.add(forearm);

    if (isHaori && outerTrimMat) {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.091, 0.085, 16), outerTrimMat);
      cuff.position.y = -0.185;
      forearmGrp.add(cuff);
    }

    const hand = createSculptedHandMesh(formMat, side);
    hand.position.y = -0.228;
    forearmGrp.add(hand);

    armPivot.add(forearmGrp);
    upperBody.add(armPivot);
  });

  // Realistic sculpted museum-stone fiberglass mannequin neck & facial-plane head
  const headForm = new THREE.Mesh(geos.mannequinHead, formMat);
  headForm.position.y = 0.545;
  if (useEditorialPose) {
    headForm.rotation.set(0.02, 0.07, -0.015);
  }
  headForm.castShadow = true;
  upperBody.add(headForm);

  group.add(upperBody);

  if (options?.isInteractiveProp && !options?.hidePlinth) {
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

/**
 * Builds composite 3D Neo-Tokyo boutique display furniture:
 * island, vitrine/showcase, rack (instanced hangers), table/shelf, counter, bonsai/plant, mirror, pillar.
 */
export function createStoreObjectMesh(
  obj: StoreSceneObject,
  productsById: Record<string, Product>,
  walnutTex: THREE.CanvasTexture,
  isSoftwareGl: boolean,
  sharedDarkMarble?: ReturnType<typeof createDarkMarbleTexture>,
): THREE.Group {
  const group = new THREE.Group();
  const assignedProducts = obj.productIds.map((id) => productsById[id]).filter(Boolean);

  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#B58E58', roughness: 0.28, metalness: 0.78 });
  const matteSteelMat = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.42, metalness: 0.58 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: walnutTex, roughness: 0.58, metalness: 0.05 });

  // Use shared procedural Nero Marquina dark marble for architectural plinths & island
  const marbleTexSet = sharedDarkMarble || getSharedDarkMarble();
  const darkMarbleMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: marbleTexSet.map,
    roughnessMap: marbleTexSet.roughnessMap,
    roughness: 0.34,
    metalness: 0.12,
  });

  const warmLedMat = new THREE.MeshStandardMaterial({
    color: '#FFF5DC',
    emissive: '#FFB86B',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  if (obj.type === 'island') {
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.35, 0.22, 8), darkMarbleMat);
    tier1.position.y = 0.11;
    tier1.rotation.y = Math.PI / 8;
    tier1.receiveShadow = !isSoftwareGl;
    group.add(tier1);

    const led1 = new THREE.Mesh(new THREE.CylinderGeometry(3.27, 3.27, 0.035, 8), warmLedMat);
    led1.position.y = 0.025;
    led1.rotation.y = Math.PI / 8;
    group.add(led1);

    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.75, 0.22, 8), darkMarbleMat);
    tier2.position.y = 0.33;
    tier2.rotation.y = Math.PI / 8;
    tier2.receiveShadow = !isSoftwareGl;
    group.add(tier2);

    const led2 = new THREE.Mesh(new THREE.CylinderGeometry(2.67, 2.67, 0.03, 8), warmLedMat);
    led2.position.y = 0.23;
    led2.rotation.y = Math.PI / 8;
    group.add(led2);

    const pedLeft = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.44, 0.54), darkMarbleMat);
    pedLeft.position.set(-0.92, 0.64, 0.85);
    group.add(pedLeft);

    const bonsaiSmall = createBonsaiPlanter('#3A6B2C', 0.2);
    bonsaiSmall.position.set(-0.92, 0.86, 0.85);
    group.add(bonsaiSmall);

    const pedRight = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.54), darkMarbleMat);
    pedRight.position.set(0.95, 0.6, 0.85);
    group.add(pedRight);

    ['#141518', '#B91C1C'].forEach((col, i) => {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.08, 0.42),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }),
      );
      stack.position.set(0.95, 0.81 + i * 0.085, 0.85);
      group.add(stack);
    });
  } else if (obj.type === 'mannequin') {
    const isIslandHero = obj.id.includes('island');
    const man = createDressedMannequin(assignedProducts, {
      isInteractiveProp: !isIslandHero,
      hidePlinth: isIslandHero,
    });
    group.add(man);
  } else if (obj.type === 'rack') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.12, 0.76), darkMarbleMat);
    base.position.y = 0.06;
    base.castShadow = !isSoftwareGl;
    base.receiveShadow = !isSoftwareGl;
    group.add(base);

    const baseLed = new THREE.Mesh(new THREE.BoxGeometry(2.27, 0.028, 0.78), warmLedMat);
    baseLed.position.y = 0.018;
    group.add(baseLed);

    [-1.02, 1.02].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.72, 10), matteSteelMat);
      post.position.set(px, 0.92, 0);
      group.add(post);
    });

    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.08, 12), bronzeMat);
    rail.rotation.z = Math.PI / 2;
    rail.position.y = 1.72;
    group.add(rail);

    const topLed = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.024, 0.045), warmLedMat);
    topLed.position.set(0, 1.77, 0);
    group.add(topLed);

    const garmentCount = Math.max(6, Math.min(10, assignedProducts.length * 3));
    const hangerGeo = new THREE.TorusGeometry(0.04, 0.008, 6, 10, Math.PI);
    const hangers = new THREE.InstancedMesh(hangerGeo, bronzeMat, garmentCount);
    const dummy = new THREE.Object3D();

    const defaultPalette = ['#141518', '#EFECE6', '#B91C1C', '#242529'];
    for (let i = 0; i < garmentCount; i++) {
      const prod = assignedProducts[i % Math.max(1, assignedProducts.length)];
      const colorHex =
        prod?.colors[i % Math.max(1, prod?.colors.length || 1)]?.hex ||
        defaultPalette[i % defaultPalette.length];
      const gx = -0.82 + (i / (garmentCount - 1)) * 1.64;

      dummy.position.set(gx, 1.68, 0);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      hangers.setMatrixAt(i, dummy.matrix);

      const garment = new THREE.Mesh(
        new THREE.BoxGeometry(0.085, 0.84, 0.46),
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: prod?.garment3d.roughness ?? 0.82,
          metalness: prod?.garment3d.metalness ?? 0.03,
        }),
      );
      garment.position.set(gx, 1.22, 0);
      garment.castShadow = !isSoftwareGl;
      group.add(garment);
    }
    hangers.instanceMatrix.needsUpdate = true;
    group.add(hangers);
  } else if (obj.type === 'vitrine' || obj.type === 'showcase') {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 1.02), darkMarbleMat);
    ped.position.y = 0.36;
    ped.castShadow = !isSoftwareGl;
    ped.receiveShadow = !isSoftwareGl;
    group.add(ped);

    const baseGlow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.035, 1.05), warmLedMat);
    baseGlow.position.y = 0.02;
    group.add(baseGlow);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.07, 0.04, 1.04), bronzeMat);
    trim.position.y = 0.73;
    group.add(trim);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#D8E3EC',
      roughness: 0.06,
      metalness: 0.04,
      transmission: isSoftwareGl ? 0 : 0.82,
      transparent: true,
      opacity: isSoftwareGl ? 0.25 : 0.35,
      depthWrite: false,
    });
    const glassBox = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.42, 0.94), glassMat);
    glassBox.position.y = 0.96;
    glassBox.renderOrder = 3;
    group.add(glassBox);

    [-0.58, 0, 0.58].forEach((ix, idx) => {
      const prod = assignedProducts[idx % Math.max(1, assignedProducts.length)];
      const col = idx === 1 ? '#B91C1C' : prod?.garment3d.baseColorHex || '#18181B';
      const itemMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.52),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 }),
      );
      itemMesh.position.set(ix, 0.82, 0);
      group.add(itemMesh);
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

      const shelfLed = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.02, 0.04), warmLedMat);
      shelfLed.position.set(0, sy - 0.035, 0.2);
      group.add(shelfLed);
    });

    assignedProducts.slice(0, 3).forEach((prod, i) => {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.18, 0.44),
        new THREE.MeshStandardMaterial({ color: prod.garment3d.baseColorHex, roughness: 0.85 }),
      );
      stack.position.set(-0.7 + i * 0.7, 1.38, -0.02);
      group.add(stack);
    });
  } else if (obj.type === 'table') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.76, 0.98), darkMarbleMat);
    plinth.position.y = 0.38;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = !isSoftwareGl;
    group.add(plinth);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.79, 0.045, 1.02), bronzeMat);
    trim.position.y = 0.77;
    group.add(trim);

    assignedProducts.slice(0, 3).forEach((prod, i) => {
      const stack = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.14, 0.46),
        new THREE.MeshStandardMaterial({ color: prod.garment3d.baseColorHex, roughness: 0.88 }),
      );
      stack.position.set(-0.5 + i * 0.5, 0.86, 0);
      group.add(stack);
    });
  } else if (obj.type === 'counter') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.04, 1.02), darkMarbleMat);
    body.position.y = 0.52;
    body.castShadow = !isSoftwareGl;
    body.receiveShadow = !isSoftwareGl;
    group.add(body);

    const baseLed = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.035, 1.05), warmLedMat);
    baseLed.position.y = 0.02;
    group.add(baseLed);

    const topReveal = new THREE.Mesh(new THREE.BoxGeometry(3.84, 0.04, 1.05), bronzeMat);
    topReveal.position.y = 1.05;
    group.add(topReveal);

    [-0.75, 0.65].forEach((tx) => {
      const terminal = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.3, 0.04),
        new THREE.MeshStandardMaterial({ color: '#0D0E11', roughness: 0.2, metalness: 0.6 }),
      );
      terminal.position.set(tx, 1.24, 0.06);
      terminal.rotation.x = -0.22;
      group.add(terminal);

      const screenGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.24),
        new THREE.MeshBasicMaterial({ color: '#27313D' }),
      );
      screenGlow.position.set(tx, 1.24, 0.082);
      screenGlow.rotation.x = -0.22;
      group.add(screenGlow);
    });
  } else if (obj.type === 'bonsai' || obj.type === 'plant') {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.86), darkMarbleMat);
    ped.position.y = 0.21;
    group.add(ped);
    const bonsai = createBonsaiPlanter(obj.type === 'bonsai' ? '#B91C1C' : '#2D5A27', 0.32);
    bonsai.position.y = 0.42;
    group.add(bonsai);
  } else if (obj.type === 'mirror') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.35, 0.08), bronzeMat);
    frame.position.y = 1.175;
    group.add(frame);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 2.2),
      new THREE.MeshStandardMaterial({ color: '#DCE3E8', roughness: 0.08, metalness: 0.88 }),
    );
    glass.position.set(0, 1.175, 0.045);
    group.add(glass);
  } else {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.96, 4.35, 0.96), darkMarbleMat);
    col.position.y = 2.175;
    group.add(col);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 1.0), bronzeMat);
    trim.position.y = 0.04;
    group.add(trim);
  }

  group.position.set(obj.x, obj.y, obj.z);
  group.rotation.y = obj.rotationY;
  group.scale.set(obj.scaleX, obj.scaleY, obj.scaleZ);
  group.userData.sceneObject = obj;

  return group;
}
