import * as THREE from 'three';
import type { StoreArtworkPanel } from '../types/domain';
import type { ColliderBox } from '../utils/collision3d';
import { UPPER_FLOOR_Y } from '../utils/collision3d';
import type { EscalatorStatus } from '../utils/escalator';
import {
  createArtworkPanelTexture,
  createDarkMarbleTexture,
  createWalnutSlatsTexture,
  createZoneSignTexture,
} from './proceduralTextures';

export interface StoreArchitectureBuildResult {
  shellGroup: THREE.Group;
  artworkGroup: THREE.Group;
  staticColliders: ColliderBox[];
  rebuildArtworks: (panels?: StoreArtworkPanel[]) => void;
  updateEscalator: (status: EscalatorStatus, dt: number, timeSec: number) => void;
  dispose: () => void;
}

export const DEFAULT_ARTWORK_PANELS: StoreArtworkPanel[] = [
  {
    id: 'art-upper-left',
    labelFa: 'مورال مانگا طلوع سرخ (بالکن چپ)',
    slot: 'upper_left',
    preset: 'manga_male_sun',
    accentHex: '#C81E24',
    titleText: 'NEO-TOKYO · VOL.01',
  },
  {
    id: 'art-upper-right',
    labelFa: 'مورال مانگا ساکورا (بالکن راست)',
    slot: 'upper_right',
    preset: 'manga_female_sakura',
    accentHex: '#C81E24',
    titleText: 'SHIBUYA ATELIER · 02',
  },
  {
    id: 'art-center-back',
    labelFa: 'پانویس پاگودای مه‌آلود (مرکز)',
    slot: 'center_back',
    preset: 'pagoda_mist',
    accentHex: '#C9A267',
    titleText: 'KYOTO MIST',
  },
  {
    id: 'art-side-right',
    labelFa: 'پانویس سرخ پاگودا (راست)',
    slot: 'side_right',
    preset: 'crimson_pagoda',
    accentHex: '#C81E24',
    titleText: 'CRIMSON NOCTURNE',
  },
  {
    id: 'art-checkout-moon',
    labelFa: 'ماه طلایی بونسای پشت صندوق',
    slot: 'checkout_moon',
    preset: 'moon_bonsai',
    accentHex: '#E5B96E',
    titleText: '',
  },
];

function createMomijiMapleTree(isSoftwareGl: boolean): {
  group: THREE.Group;
  disposables: Array<{ dispose: () => void }>;
} {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const barkMat = new THREE.MeshStandardMaterial({
    color: '#2A1C16',
    roughness: 0.9,
    metalness: 0.03,
  });
  disposables.push(barkMat);

  // Sculpted organic curved trunk using TubeGeometry along CatmullRomCurve3
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-0.12, 0.95, 0.08),
    new THREE.Vector3(0.08, 1.9, -0.06),
    new THREE.Vector3(-0.06, 2.75, 0.14),
    new THREE.Vector3(0.18, 3.45, 0.25),
  ]);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 18, 0.14, 10, false);
  const trunk = new THREE.Mesh(trunkGeo, barkMat);
  trunk.castShadow = !isSoftwareGl;
  group.add(trunk);
  disposables.push(trunkGeo);

  // Main forked limbs spreading horizontally over the central island
  const branchSpecs = [
    [new THREE.Vector3(0.04, 2.2, 0), new THREE.Vector3(-0.95, 3.05, 0.55), new THREE.Vector3(-1.85, 3.55, 0.7)],
    [new THREE.Vector3(0.05, 2.35, 0), new THREE.Vector3(1.05, 3.15, 0.45), new THREE.Vector3(1.95, 3.65, 0.65)],
    [new THREE.Vector3(-0.04, 2.55, 0.05), new THREE.Vector3(-0.45, 3.4, -0.75), new THREE.Vector3(-1.15, 3.95, -1.15)],
    [new THREE.Vector3(0.08, 2.7, 0.1), new THREE.Vector3(0.65, 3.6, -0.55), new THREE.Vector3(1.3, 4.1, -0.95)],
    [new THREE.Vector3(0.14, 3.2, 0.2), new THREE.Vector3(0.0, 4.0, 0.85), new THREE.Vector3(-0.25, 4.35, 1.35)],
  ];

  const tipAnchors: THREE.Vector3[] = [];
  for (const pts of branchSpecs) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 12, 0.065, 8, false);
    const mesh = new THREE.Mesh(geo, barkMat);
    mesh.castShadow = !isSoftwareGl;
    group.add(mesh);
    disposables.push(geo);
    tipAnchors.push(pts[1], pts[2]);
  }

  // Delicate instanced Japanese Maple (Momiji) layered leaf sprigs (zero draw-call overhead)
  const leafGeo = new THREE.CircleGeometry(0.16, 6);
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    roughness: 0.68,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  disposables.push(leafGeo, leafMat);

  const perAnchor = isSoftwareGl ? 18 : 28;
  const totalLeaves = tipAnchors.length * perAnchor;
  const instancedLeaves = new THREE.InstancedMesh(leafGeo, leafMat, totalLeaves);
  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color('#8B0E14'),
    new THREE.Color('#B91C1C'),
    new THREE.Color('#991B1B'),
    new THREE.Color('#6F0A10'),
    new THREE.Color('#C81E24'),
  ];

  let idx = 0;
  let seed = 41;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (const anchor of tipAnchors) {
    for (let k = 0; k < perAnchor; k++) {
      const rx = (nextRand() - 0.5) * 1.65;
      const ry = (nextRand() - 0.35) * 0.72;
      const rz = (nextRand() - 0.5) * 1.65;
      dummy.position.set(anchor.x + rx, anchor.y + ry, anchor.z + rz);
      dummy.rotation.set(
        -Math.PI / 2 + (nextRand() - 0.5) * 0.75,
        nextRand() * Math.PI * 2,
        (nextRand() - 0.5) * 0.55,
      );
      const s = 0.65 + nextRand() * 0.85;
      dummy.scale.set(s * 1.25, s * 0.9, 1);
      dummy.updateMatrix();
      instancedLeaves.setMatrixAt(idx, dummy.matrix);
      instancedLeaves.setColorAt(idx, palette[idx % palette.length]);
      idx++;
    }
  }
  instancedLeaves.instanceMatrix.needsUpdate = true;
  if (instancedLeaves.instanceColor) instancedLeaves.instanceColor.needsUpdate = true;
  group.add(instancedLeaves);

  return { group, disposables };
}

export function buildNeoTokyoStoreArchitecture(
  maxAniso: number,
  isSoftwareGl: boolean,
  initialArtworks?: StoreArtworkPanel[],
): StoreArchitectureBuildResult {
  const shellGroup = new THREE.Group();
  const artworkGroup = new THREE.Group();
  shellGroup.add(artworkGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const artworkTextures: THREE.Texture[] = [];
  const staticColliders: ColliderBox[] = [];

  // Shared calibrated PBR materials
  const darkMarble = createDarkMarbleTexture(maxAniso, 6);
  const darkMarbleSmall = createDarkMarbleTexture(maxAniso, 2);
  const walnutSlats = createWalnutSlatsTexture(maxAniso, 5, 2);
  const ceilingSlats = createWalnutSlatsTexture(maxAniso, 6, 4);
  disposables.push(
    darkMarble.map,
    darkMarble.roughnessMap,
    darkMarble.bumpMap,
    darkMarbleSmall.map,
    darkMarbleSmall.roughnessMap,
    darkMarbleSmall.bumpMap,
    walnutSlats.map,
    walnutSlats.bumpMap,
    ceilingSlats.map,
    ceilingSlats.bumpMap,
  );

  const floorMarbleMat = new THREE.MeshStandardMaterial({
    color: '#A8ACB5',
    map: darkMarble.map,
    roughnessMap: darkMarble.roughnessMap,
    bumpMap: darkMarble.bumpMap,
    bumpScale: 0.006,
    roughness: 0.22,
    metalness: 0.1,
    envMapIntensity: 0.42,
  });

  const architecturalMarbleMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: darkMarbleSmall.map,
    roughnessMap: darkMarbleSmall.roughnessMap,
    bumpMap: darkMarbleSmall.bumpMap,
    bumpScale: 0.01,
    roughness: 0.4,
    metalness: 0.12,
  });

  const slatWallMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: walnutSlats.map,
    bumpMap: walnutSlats.bumpMap,
    bumpScale: 0.025,
    roughness: 0.62,
    metalness: 0.05,
  });

  const slatCeilingMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: ceilingSlats.map,
    bumpMap: ceilingSlats.bumpMap,
    bumpScale: 0.02,
    roughness: 0.65,
    metalness: 0.04,
  });

  const matteBlackMat = new THREE.MeshStandardMaterial({
    color: '#131418',
    roughness: 0.45,
    metalness: 0.55,
  });

  const bronzeMat = new THREE.MeshStandardMaterial({
    color: '#B58E58',
    roughness: 0.3,
    metalness: 0.78,
  });

  const warmLedMat = new THREE.MeshStandardMaterial({
    color: '#FFF6E3',
    emissive: '#FFB86B',
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });

  const crimsonLedMat = new THREE.MeshStandardMaterial({
    color: '#FFE5E5',
    emissive: '#C81E24',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  const glassBalconyMat = new THREE.MeshPhysicalMaterial({
    color: '#C8D6E0',
    roughness: 0.08,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.26 : 0.38,
    depthWrite: false,
  });

  disposables.push(
    floorMarbleMat,
    architecturalMarbleMat,
    slatWallMat,
    slatCeilingMat,
    matteBlackMat,
    bronzeMat,
    warmLedMat,
    crimsonLedMat,
    glassBalconyMat,
  );

  // 1. MAIN GROUND FLOOR (31m x 31m Nero Marquina Marble)
  const mainFloor = new THREE.Mesh(new THREE.PlaneGeometry(31, 31), floorMarbleMat);
  mainFloor.rotation.x = -Math.PI / 2;
  mainFloor.receiveShadow = !isSoftwareGl;
  shellGroup.add(mainFloor);

  // Subtle recessed warm LED floor framing lines around central atrium
  const floorLedPaths = [
    { w: 12.2, d: 0.05, x: 0, z: 7.4 },
    { w: 12.2, d: 0.05, x: 0, z: -7.4 },
    { w: 0.05, d: 14.8, x: -6.1, z: 0 },
    { w: 0.05, d: 14.8, x: 6.1, z: 0 },
  ];
  for (const fp of floorLedPaths) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(fp.w, 0.025, fp.d), warmLedMat);
    strip.position.set(fp.x, 0.014, fp.z);
    shellGroup.add(strip);
  }

  // 2. DOUBLE-HEIGHT PERIMETER WALLS (H = 9.6m) & ARCHITECTURAL SLAT BAYS
  const wallH = 9.6;
  const wallSpecs = [
    { w: 31, d: 0.45, x: 0, z: -15.2 },
    { w: 31, d: 0.45, x: 0, z: 15.2 },
    { w: 0.45, d: 31, x: -15.2, z: 0 },
    { w: 0.45, d: 31, x: 15.2, z: 0 },
  ];
  for (const ws of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ws.w, wallH, ws.d), matteBlackMat);
    wall.position.set(ws.x, wallH / 2, ws.z);
    wall.receiveShadow = !isSoftwareGl;
    shellGroup.add(wall);
  }

  // Fluted Walnut Slat Bays along upper & lower perimeter walls
  const slatPanels = [
    { w: 7.4, h: 9.2, d: 0.14, x: -10.8, y: 4.6, z: -14.88 },
    { w: 7.4, h: 9.2, d: 0.14, x: 10.8, y: 4.6, z: -14.88 },
    { w: 5.4, h: 4.0, d: 0.14, x: 7.2, y: 2.0, z: -14.84 }, // Behind checkout moon
    { w: 0.14, h: 9.2, d: 10.2, x: -14.88, y: 4.6, z: -8.6 },
    { w: 0.14, h: 9.2, d: 10.2, x: 14.88, y: 4.6, z: -8.6 },
    // Virtual Fitting Room fluted walnut alcove back (left-front bay)
    { w: 0.14, h: 4.0, d: 4.2, x: -14.84, y: 2.0, z: 9.6 },
  ];
  for (const sp of slatPanels) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.h, sp.d), slatWallMat);
    panel.position.set(sp.x, sp.y, sp.z);
    shellGroup.add(panel);
  }

  // Ground-Floor Virtual Fitting Room Standing Pad & Overhead Bronze Halo Arch
  const fittingMatMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.018, 2.8),
    new THREE.MeshStandardMaterial({ color: '#1C1D22', roughness: 0.86, metalness: 0.04 }),
  );
  fittingMatMesh.position.set(-12.2, 0.009, 9.6);
  fittingMatMesh.receiveShadow = !isSoftwareGl;
  shellGroup.add(fittingMatMesh);

  const fittingMatTrim = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.016, 2.84), bronzeMat);
  fittingMatTrim.position.set(-12.2, 0.006, 9.6);
  shellGroup.add(fittingMatTrim);

  const fittingCanopyLed = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 2.5), warmLedMat);
  fittingCanopyLed.position.set(-13.85, 3.85, 9.6);
  shellGroup.add(fittingCanopyLed);

  const fittingSignTex = createZoneSignTexture('اتاق پرو هوشمند · FITTING STUDIO', '#E5B96E');
  artworkTextures.push(fittingSignTex);
  const fittingSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 0.56),
    new THREE.MeshStandardMaterial({ map: fittingSignTex, roughness: 0.32 }),
  );
  fittingSign.position.set(-14.72, 3.35, 9.6);
  fittingSign.rotation.y = Math.PI / 2;
  shellGroup.add(fittingSign);

  // Front Entrance Double-Height Architectural Glass Facade & Portal
  const glassDoorPanel = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 0.12), glassBalconyMat);
  glassDoorPanel.position.set(0, 2.2, 14.92);
  shellGroup.add(glassDoorPanel);
  [-3.7, 3.7].forEach((px) => {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.6, 0.28), bronzeMat);
    jamb.position.set(px, 2.3, 14.9);
    shellGroup.add(jamb);
  });

  // Back/Entrance Atelier Sign
  const brandTex = createZoneSignTexture('آرمان استودیو · NEO-TOKYO ATELIER', '#C9A267');
  artworkTextures.push(brandTex);
  const brandSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 1.35),
    new THREE.MeshStandardMaterial({ map: brandTex, roughness: 0.3, metalness: 0.15 }),
  );
  brandSign.position.set(0, 6.2, 14.92);
  brandSign.rotation.y = Math.PI;
  shellGroup.add(brandSign);

  // Double-Height Nero Marquina Architectural Columns with vertical concealed LED coves
  const columnCoords: Array<[number, number]> = [
    [-4.2, -14.5],
    [4.2, -14.5],
    [-9.1, -9.4],
    [9.1, -9.4],
    [-9.1, 10.2],
    [9.1, 10.2],
  ];
  for (const [cx, cz] of columnCoords) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.92, wallH, 0.92), architecturalMarbleMat);
    col.position.set(cx, wallH / 2, cz);
    col.castShadow = !isSoftwareGl;
    col.receiveShadow = !isSoftwareGl;
    shellGroup.add(col);

    // Concealed warm vertical LED reveal strips on front-facing edges
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, wallH - 0.4, 0.06), warmLedMat);
    ledStrip.position.set(cx + (cx < 0 ? 0.47 : -0.47), wallH / 2, cz + 0.47);
    shellGroup.add(ledStrip);

    // Ground collider for freestanding interior atrium columns
    if (cz > -12) {
      staticColliders.push({
        id: `col-${cx}-${cz}`,
        x: cx,
        z: cz,
        halfW: 0.52,
        halfD: 0.52,
        minY: 0,
        maxY: wallH,
      });
    }
  }

  // 3. UPPER MEZZANINE FLOOR (y = 4.35m) & FRAMELESS GLASS BALCONIES
  const slabThick = 0.28;
  const slabCenterY = UPPER_FLOOR_Y - slabThick / 2;

  const upperDeckSlabs = [
    // Rear Gallery Bridge spanning full width including both rear corners (x: -15..+15, z: -15.1..-9.5)
    { w: 30.0, d: 5.6, x: 0, z: -12.3 },
    // Left Front Mezzanine Wing (clear of stairwell)
    { w: 5.9, d: 12.2, x: -12.1, z: 4.9 },
    // Left Inner Mezzanine Balcony Corridor beside stairwell (x: -11.35..-9.15)
    { w: 2.2, d: 8.3, x: -10.25, z: -5.35 },
    // Left outer slab border behind staircase (x: -15.0..-13.52)
    { w: 1.48, d: 8.3, x: -14.26, z: -5.35 },
    // Right Front Mezzanine Wing (VIP Outerwear & Tailoring Lounge, clear of escalator)
    { w: 5.9, d: 12.2, x: 12.1, z: 4.9 },
    // Right Inner Mezzanine Balcony Corridor beside escalator (x: 9.15..11.35)
    { w: 2.2, d: 8.3, x: 10.25, z: -5.35 },
    // Right outer slab border behind escalator (x: 13.52..15.0)
    { w: 1.48, d: 8.3, x: 14.26, z: -5.35 },
  ];

  for (const ds of upperDeckSlabs) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(ds.w, slabThick, ds.d), floorMarbleMat);
    slab.position.set(ds.x, slabCenterY, ds.z);
    slab.receiveShadow = !isSoftwareGl;
    shellGroup.add(slab);

    const soffit = new THREE.Mesh(new THREE.BoxGeometry(ds.w, 0.08, ds.d), matteBlackMat);
    soffit.position.set(ds.x, slabCenterY - slabThick / 2 - 0.02, ds.z);
    shellGroup.add(soffit);
  }

  // Recessed warm LED floor framing lines on the 2nd floor gallery bridge & VIP wings
  const upperFloorLeds = [
    { w: 28.0, d: 0.045, x: 0, z: -10.15 },
    { w: 0.045, d: 19.6, x: -9.85, z: 0.4 },
    { w: 0.045, d: 19.6, x: 9.85, z: 0.4 },
  ];
  for (const ul of upperFloorLeds) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(ul.w, 0.022, ul.d), warmLedMat);
    strip.position.set(ul.x, UPPER_FLOOR_Y + 0.012, ul.z);
    shellGroup.add(strip);
  }

  // Under-balcony warm architectural LED cove strips & continuous glass guardrails along EVERY 2nd-floor edge
  const balconyEdgeSpecs = [
    { x1: -9.15, z1: 10.9, x2: -9.15, z2: -9.5 },
    { x1: 9.15, z1: 10.9, x2: 9.15, z2: -9.5 },
    { x1: -9.15, z1: -9.5, x2: 9.15, z2: -9.5 },
    { x1: -14.9, z1: 10.9, x2: -9.15, z2: 10.9 },
    { x1: 9.15, z1: 10.9, x2: 14.9, z2: 10.9 },
    // Guardrails enclosing left stairwell cutout on inner, front, and outer-rear edges
    { x1: -11.35, z1: -1.2, x2: -11.35, z2: -9.5 },
    { x1: -14.9, z1: -1.2, x2: -11.35, z2: -1.2 },
    { x1: -14.9, z1: -9.5, x2: -13.52, z2: -9.5 },
    // Guardrails enclosing right escalator shaft on inner, front, and outer-rear edges
    { x1: 11.35, z1: -1.2, x2: 11.35, z2: -9.5 },
    { x1: 11.35, z1: -1.2, x2: 14.9, z2: -1.2 },
    { x1: 13.54, z1: -9.5, x2: 14.9, z2: -9.5 },
  ];

  for (const edge of balconyEdgeSpecs) {
    const dx = edge.x2 - edge.x1;
    const dz = edge.z2 - edge.z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const cx = (edge.x1 + edge.x2) / 2;
    const cz = (edge.z1 + edge.z2) / 2;

    // Matte black fascia beam + warm LED under-cove
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, len), matteBlackMat);
    fascia.position.set(cx, UPPER_FLOOR_Y - 0.16, cz);
    fascia.rotation.y = angle;
    shellGroup.add(fascia);

    const underLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, len), warmLedMat);
    underLed.position.set(cx, UPPER_FLOOR_Y - 0.34, cz);
    underLed.rotation.y = angle;
    shellGroup.add(underLed);

    // Frameless glass railing panel (height 1.08m)
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.05, len), glassBalconyMat);
    glass.position.set(cx, UPPER_FLOOR_Y + 0.54, cz);
    glass.rotation.y = angle;
    glass.renderOrder = 3;
    shellGroup.add(glass);

    // Sleek black/bronze top handrail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, len + 0.04), bronzeMat);
    rail.position.set(cx, UPPER_FLOOR_Y + 1.08, cz);
    rail.rotation.y = angle;
    shellGroup.add(rail);
  }

  // Bronze architectural corner stanchions at upper balcony intersections
  const balconyCornerPosts: Array<[number, number]> = [
    [-14.9, 10.9],
    [14.9, 10.9],
    [-11.35, -1.2],
    [-11.35, -9.5],
    [11.35, -1.2],
    [11.35, -9.5],
  ];
  for (const [px, pz] of balconyCornerPosts) {
    const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.08, 0.06), bronzeMat);
    cornerPost.position.set(px, UPPER_FLOOR_Y + 0.54, pz);
    shellGroup.add(cornerPost);
  }

  // 4. TRAVERSABLE ARCHITECTURAL STAIRCASE (LEFT WING: x: -13.6..-11.4, z: -1.5..-9.5, y: 0..4.35)
  const stairGroup = new THREE.Group();
  const stepCount = 18;
  const startZ = -1.5;
  const endZ = -9.5;
  const stairCenterX = -12.5;
  for (let i = 0; i < stepCount; i++) {
    const t = (i + 0.5) / stepCount;
    const sz = startZ + t * (endZ - startZ);
    const sy = t * UPPER_FLOOR_Y;

    const tread = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.1, 0.48), architecturalMarbleMat);
    tread.position.set(stairCenterX, sy - 0.05, sz);
    tread.receiveShadow = !isSoftwareGl;
    stairGroup.add(tread);

    const stepLed = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.025, 0.04), warmLedMat);
    stepLed.position.set(stairCenterX, sy - 0.1, sz + 0.21);
    stairGroup.add(stepLed);
  }

  // Helper: creates a sloped parallelogram glass balustrade aligned cleanly from zStart..zEnd
  const createSlopedGlassGeo = (
    zStart: number,
    zEnd: number,
    yStart: number,
    yEnd: number,
    panelHeight: number,
    thickness: number,
  ) => {
    const shape = new THREE.Shape();
    shape.moveTo(zStart, yStart);
    shape.lineTo(zEnd, yEnd);
    shape.lineTo(zEnd, yEnd + panelHeight);
    shape.lineTo(zStart, yStart + panelHeight);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    geo.translate(0, 0, -thickness / 2);
    disposables.push(geo);
    return geo;
  };

  // Positive rotation around +X tilts local -Z UP to UPPER_FLOOR_Y at endZ=-9.5 and +Z DOWN to 0 at startZ=-1.5
  const stairLen = Math.hypot(endZ - startZ, UPPER_FLOOR_Y);
  const stairPitch = Math.atan2(UPPER_FLOOR_Y, Math.abs(endZ - startZ));
  const midStairZ = (startZ + endZ) / 2;
  const stairGlassGeo = createSlopedGlassGeo(startZ, endZ, 0.02, UPPER_FLOOR_Y + 0.02, 1.04, 0.032);

  [-13.52, -11.46].forEach((sx) => {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, stairLen), matteBlackMat);
    stringer.position.set(sx, UPPER_FLOOR_Y / 2 - 0.2, midStairZ);
    stringer.rotation.x = stairPitch;
    stairGroup.add(stringer);

    const stairGlass = new THREE.Mesh(stairGlassGeo, glassBalconyMat);
    stairGlass.rotation.y = -Math.PI / 2;
    stairGlass.position.set(sx, 0, 0);
    stairGlass.renderOrder = 3;
    stairGroup.add(stairGlass);

    const stairHandrail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, stairLen + 0.14), bronzeMat);
    stairHandrail.position.set(sx, UPPER_FLOOR_Y / 2 + 1.08, midStairZ);
    stairHandrail.rotation.x = stairPitch;
    stairGroup.add(stairHandrail);

    // Architectural bronze posts at bottom, midpoints, and upper landing
    [0, 0.34, 0.67, 1].forEach((t) => {
      const pz = startZ + t * (endZ - startZ);
      const py = t * UPPER_FLOOR_Y;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.08, 0.055), bronzeMat);
      post.position.set(sx, py + 0.54, pz);
      stairGroup.add(post);
    });
  });
  shellGroup.add(stairGroup);

  // Under-stair decorative dark planter recess collider (kept clear of stair slope above y=1.45)
  staticColliders.push({
    id: 'under-stair-recess',
    x: -12.5,
    z: -8.1,
    halfW: 1.15,
    halfD: 1.6,
    minY: 0,
    maxY: 1.45,
  });

  // 4B. SMART PROXIMITY-ACTIVATED ESCALATOR (RIGHT WING: x: 11.4..13.6, z: -1.5..-9.5, y: 0..4.35)
  const escalatorGroup = new THREE.Group();
  const escCenterX = 12.5;
  const escStepCount = 20;
  const escSpanZ = endZ - startZ; // -8.0m
  const escSteps: THREE.Group[] = [];

  const escTreadMat = new THREE.MeshStandardMaterial({
    color: '#1C1E24',
    roughness: 0.42,
    metalness: 0.72,
  });
  const escCombMat = new THREE.MeshStandardMaterial({
    color: '#8D7248',
    roughness: 0.28,
    metalness: 0.82,
  });
  const escStatusLedMat = new THREE.MeshStandardMaterial({
    color: '#FFE7BD',
    emissive: '#B58E58',
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });
  const escChevronUpMat = new THREE.MeshStandardMaterial({
    color: '#FFE4BA',
    emissive: '#B58E58',
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  const escChevronDownMat = new THREE.MeshStandardMaterial({
    color: '#FFE4BA',
    emissive: '#B58E58',
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });
  disposables.push(escTreadMat, escCombMat, escStatusLedMat, escChevronUpMat, escChevronDownMat);

  const treadBodyGeo = new THREE.BoxGeometry(1.96, 0.08, 0.42);
  const treadRiserGeo = new THREE.BoxGeometry(1.94, 0.16, 0.04);
  const treadLedGeo = new THREE.BoxGeometry(1.9, 0.024, 0.036);
  disposables.push(treadBodyGeo, treadRiserGeo, treadLedGeo);

  for (let i = 0; i < escStepCount; i++) {
    const stepGrp = new THREE.Group();
    const treadMesh = new THREE.Mesh(treadBodyGeo, escTreadMat);
    treadMesh.position.y = -0.04;
    stepGrp.add(treadMesh);

    const riserMesh = new THREE.Mesh(treadRiserGeo, matteBlackMat);
    riserMesh.position.set(0, -0.12, 0.19);
    stepGrp.add(riserMesh);

    const lipLed = new THREE.Mesh(treadLedGeo, escStatusLedMat);
    lipLed.position.set(0, 0.008, 0.19);
    stepGrp.add(lipLed);

    escalatorGroup.add(stepGrp);
    escSteps.push(stepGrp);
  }

  // Structural truss side cheeks, parallel tempered glass balustrades, handrails & inner status strips
  const escStartZ = -1.25;
  const escEndZ = -9.75;
  const midEscZ = (escStartZ + escEndZ) / 2;
  const escRailLen = Math.hypot(escEndZ - escStartZ, UPPER_FLOOR_Y);
  const escPitch = Math.atan2(UPPER_FLOOR_Y, Math.abs(escEndZ - escStartZ));
  const escGlassGeo = createSlopedGlassGeo(escStartZ, escEndZ, 0.12, UPPER_FLOOR_Y + 0.12, 0.88, 0.035);

  [11.46, 13.54].forEach((ex) => {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, escRailLen + 0.15), matteBlackMat);
    truss.position.set(ex, UPPER_FLOOR_Y / 2 - 0.18, midEscZ);
    truss.rotation.x = escPitch;
    escalatorGroup.add(truss);

    const bronzeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, escRailLen + 0.12), bronzeMat);
    bronzeTrim.position.set(ex, UPPER_FLOOR_Y / 2 - 0.45, midEscZ);
    bronzeTrim.rotation.x = escPitch;
    escalatorGroup.add(bronzeTrim);

    const glassBalustrade = new THREE.Mesh(escGlassGeo, glassBalconyMat);
    glassBalustrade.rotation.y = -Math.PI / 2;
    glassBalustrade.position.set(ex, 0, 0);
    glassBalustrade.renderOrder = 3;
    escalatorGroup.add(glassBalustrade);

    const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, escRailLen + 0.18), matteBlackMat);
    handrail.position.set(ex, UPPER_FLOOR_Y / 2 + 1.0, midEscZ);
    handrail.rotation.x = escPitch;
    escalatorGroup.add(handrail);

    const sideLed = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, escRailLen - 0.1), escStatusLedMat);
    sideLed.position.set(ex + (ex < escCenterX ? 0.075 : -0.075), UPPER_FLOOR_Y / 2 + 0.14, midEscZ);
    sideLed.rotation.x = escPitch;
    escalatorGroup.add(sideLed);
  });

  // Ground & upper comb landing plates + proximity sensor threshold floor pads
  const groundComb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.62), escCombMat);
  groundComb.position.set(escCenterX, 0.02, -1.24);
  escalatorGroup.add(groundComb);

  const upperComb = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.62), escCombMat);
  upperComb.position.set(escCenterX, UPPER_FLOOR_Y + 0.02, -9.76);
  escalatorGroup.add(upperComb);

  // Proximity sensor floor pads (at ground entrance z = -0.35 and upper entrance z = -10.55)
  const buildSensorPad = (px: number, py: number, pz: number, pointNorth: boolean, mat: THREE.MeshStandardMaterial) => {
    const pad = new THREE.Group();
    pad.position.set(px, py, pz);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.018, 0.92), matteBlackMat);
    pad.add(frame);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.024, 0.05), mat);
    strip.position.set(0, 0.005, pointNorth ? 0.42 : -0.42);
    pad.add(strip);

    // Directional chevron arrow bars
    [-1, 1].forEach((side) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.026, 0.06), mat);
      bar.position.set(side * 0.13, 0.008, 0);
      bar.rotation.y = (pointNorth ? 1 : -1) * side * 0.55;
      pad.add(bar);
    });
    return pad;
  };

  escalatorGroup.add(buildSensorPad(escCenterX, 0.012, -0.38, true, escChevronUpMat));
  escalatorGroup.add(buildSensorPad(escCenterX, UPPER_FLOOR_Y + 0.012, -10.58, false, escChevronDownMat));

  // Newel end posts at ground & upper entrances with beacon rings
  [
    [11.46, 0, -1.25],
    [13.54, 0, -1.25],
    [11.46, UPPER_FLOOR_Y, -9.75],
    [13.54, UPPER_FLOOR_Y, -9.75],
  ].forEach(([nx, ny, nz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.0, 12), bronzeMat);
    post.position.set(nx, ny + 0.5, nz);
    escalatorGroup.add(post);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.05, 12), escStatusLedMat);
    cap.position.set(nx, ny + 0.98, nz);
    escalatorGroup.add(cap);
  });

  shellGroup.add(escalatorGroup);

  staticColliders.push({
    id: 'under-escalator-recess',
    x: 12.5,
    z: -8.1,
    halfW: 1.15,
    halfD: 1.6,
    minY: 0,
    maxY: 1.45,
  });

  // Side balustrade colliders on left stairs & right escalator (prevent walking sideways through glass panels)
  [-13.52, -11.46, 11.46, 13.54].forEach((rx, idx) => {
    staticColliders.push({
      id: `ramp-balustrade-${idx}`,
      x: rx,
      z: -5.5,
      halfW: 0.06,
      halfD: 4.0,
      minY: 0,
      maxY: UPPER_FLOOR_Y + 1.2,
    });
  });

  let escPhase = 0;
  const updateEscalator = (status: EscalatorStatus, dt: number, timeSec: number) => {
    if (status.active) {
      const dirSign = status.direction === 'down' ? -1 : 1;
      escPhase = (escPhase + dirSign * 0.29 * dt + 1) % 1;
    }

    for (let i = 0; i < escStepCount; i++) {
      const u = (i / escStepCount + escPhase) % 1;
      const sz = startZ + u * escSpanZ;
      const sy = u * UPPER_FLOOR_Y;
      const stepGrp = escSteps[i];
      stepGrp.position.set(escCenterX, sy, sz);
      // Smoothly flatten riser slightly right at comb plates
      const combBlend = Math.min(1, Math.min(u, 1 - u) * 14);
      stepGrp.scale.set(1, 0.4 + 0.6 * combBlend, 1);
    }

    const pulse = 0.85 + Math.sin(timeSec * 6.0) * 0.25;
    if (status.active) {
      escStatusLedMat.emissive.set('#FFB84D');
      escStatusLedMat.emissiveIntensity = 1.65 * pulse;
    } else {
      escStatusLedMat.emissive.set('#6E522B');
      escStatusLedMat.emissiveIntensity = 0.35;
    }

    const upActive = status.active && status.direction === 'up';
    const downActive = status.active && status.direction === 'down';
    escChevronUpMat.emissive.set(upActive ? '#FFCA6B' : '#6E522B');
    escChevronUpMat.emissiveIntensity = upActive ? 2.1 * pulse : 0.35;
    escChevronDownMat.emissive.set(downActive ? '#FFCA6B' : '#6E522B');
    escChevronDownMat.emissiveIntensity = downActive ? 2.1 * pulse : 0.35;
  };
  // Initialize step positions cleanly at rest
  updateEscalator(
    { active: false, direction: 'idle', sensorFloor: null, onRamp: false, progress: 0 },
    0,
    0,
  );

  // 5. WALNUT SLATTED CEILING (y = 9.5m) & STEPPED SUSPENDED ATRIUM LIGHT FRAMES
  const ceilingSlab = new THREE.Mesh(new THREE.PlaneGeometry(31, 31), slatCeilingMat);
  ceilingSlab.rotation.x = Math.PI / 2;
  ceilingSlab.position.y = 9.52;
  shellGroup.add(ceilingSlab);

  // Dark steel ceiling cross-beams
  [-10, -4, 2, 8].forEach((bz) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(31, 0.24, 0.34), matteBlackMat);
    beam.position.set(0, 9.38, bz);
    shellGroup.add(beam);
  });

  // 3 Stepped Suspended Glowing Rectangular LED Light Frames (hero architectural ceiling motif)
  const frameSpecs = [
    { w: 7.4, d: 10.6, y: 8.85, z: -0.6 },
    { w: 5.6, d: 8.0, y: 8.25, z: -0.6 },
    { w: 3.9, d: 5.4, y: 7.65, z: -0.6 },
  ];
  for (const fs of frameSpecs) {
    const barThick = 0.09;
    const bars = [
      { w: fs.w, d: barThick, x: 0, z: fs.z - fs.d / 2 },
      { w: fs.w, d: barThick, x: 0, z: fs.z + fs.d / 2 },
      { w: barThick, d: fs.d, x: -fs.w / 2, z: fs.z },
      { w: barThick, d: fs.d, x: fs.w / 2, z: fs.z },
    ];
    for (const b of bars) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.11, b.d), warmLedMat);
      mesh.position.set(b.x, fs.y, b.z);
      shellGroup.add(mesh);
    }
    // Thin suspension cables up to ceiling
    [
      [-fs.w / 2, fs.z - fs.d / 2],
      [fs.w / 2, fs.z - fs.d / 2],
      [-fs.w / 2, fs.z + fs.d / 2],
      [fs.w / 2, fs.z + fs.d / 2],
    ].forEach(([rx, rz]) => {
      const rodH = 9.45 - fs.y;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, rodH, 6), matteBlackMat);
      rod.position.set(rx, fs.y + rodH / 2, rz);
      shellGroup.add(rod);
    });
  }

  // 6. CENTRAL JAPANESE MAPLE (MOMIJI) CRIMSON HERO TREE (anchored in central island rear planter)
  const mapleTree = createMomijiMapleTree(isSoftwareGl);
  mapleTree.group.position.set(0, 0.42, -1.25);
  shellGroup.add(mapleTree.group);
  disposables.push(...mapleTree.disposables);

  // 7. DYNAMIC ARTWORK PANELS BUILDER
  const rebuildArtworks = (panels?: StoreArtworkPanel[]) => {
    artworkGroup.clear();
    while (artworkTextures.length > 0) {
      artworkTextures.pop()?.dispose();
    }

    const list = panels && panels.length > 0 ? panels : DEFAULT_ARTWORK_PANELS;

    for (const panel of list) {
      const tex = createArtworkPanelTexture(
        panel.preset,
        panel.titleText || panel.labelFa,
        panel.accentHex,
        maxAniso,
      );
      artworkTextures.push(tex);

      if (panel.slot === 'checkout_moon') {
        // Circular backlit gold bonsai medallion behind checkout counter
        const discMat = new THREE.MeshStandardMaterial({
          map: tex,
          emissive: '#FFB95C',
          emissiveMap: tex,
          emissiveIntensity: 0.85,
          roughness: 0.32,
        });
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 36), discMat);
        disc.position.set(7.0, 2.5, -14.72);
        artworkGroup.add(disc);

        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.53, 0.048, 10, 42), warmLedMat);
        halo.position.set(7.0, 2.5, -14.74);
        artworkGroup.add(halo);
        continue;
      }

      let w = 9.4;
      let h = 4.1;
      let x = -14.92;
      let y = 7.15;
      let z = -2.4;
      let rotY = Math.PI / 2;

      if (panel.slot === 'upper_left') {
        w = 11.4;
        h = 4.2;
        x = -14.92;
        y = 7.1;
        z = -2.6;
        rotY = Math.PI / 2;
      } else if (panel.slot === 'upper_right') {
        w = 11.4;
        h = 4.2;
        x = 14.92;
        y = 7.1;
        z = -2.6;
        rotY = -Math.PI / 2;
      } else if (panel.slot === 'center_back') {
        w = 6.8;
        h = 8.4;
        x = 0;
        y = 4.8;
        z = -14.88;
        rotY = 0;
      } else if (panel.slot === 'side_right') {
        w = 3.1;
        h = 3.7;
        x = 14.92;
        y = 2.25;
        z = 5.4;
        rotY = -Math.PI / 2;
      } else if (panel.slot === 'side_left') {
        w = 3.1;
        h = 3.7;
        x = -14.92;
        y = 2.25;
        z = -5.6;
        rotY = Math.PI / 2;
      }

      const holder = new THREE.Group();
      holder.position.set(x, y, z);
      holder.rotation.y = rotY;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.12), matteBlackMat);
      holder.add(frame);

      const artMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: tex,
        roughness: 0.48,
        metalness: 0.04,
      });
      const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), artMat);
      artPlane.position.z = 0.07;
      holder.add(artPlane);

      // Subtle top/edge warm wash LED bar
      const washBar = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.05, 0.16),
        panel.preset === 'crimson_pagoda' ? crimsonLedMat : warmLedMat,
      );
      washBar.position.set(0, h / 2 + 0.09, 0.1);
      holder.add(washBar);

      artworkGroup.add(holder);
    }
  };

  rebuildArtworks(initialArtworks);

  return {
    shellGroup,
    artworkGroup,
    staticColliders,
    rebuildArtworks,
    updateEscalator,
    dispose: () => {
      while (artworkTextures.length > 0) {
        artworkTextures.pop()?.dispose();
      }
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
