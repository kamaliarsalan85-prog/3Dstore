import * as THREE from 'three';
import type { StoreLightingPreset } from '../types/domain';

export interface StoreLightingRefs {
  group: THREE.Group;
  applyPreset: (preset: StoreLightingPreset) => void;
  /** TEMPORARY (diagnostics): references to existing lights. Remove with src/three/diagnostics.ts */
  diag: {
    pointLights: THREE.PointLight[];
    bayLights: THREE.PointLight[];
  };
}

interface PresetPalette {
  bg: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  accentColor: string;
  accentIntensity: number;
  counterColor: string;
  exposure: number;
}

const PRESET_MAP: Record<StoreLightingPreset, PresetPalette> = {
  neo_tokyo_atrium: {
    bg: '#0E0F13',
    fogNear: 26,
    fogFar: 62,
    hemiSky: '#EFE9DF',
    hemiGround: '#241811',
    hemiIntensity: 0.56,
    keyColor: '#FFE5C2',
    keyIntensity: 1.85,
    accentColor: '#FFBA72',
    accentIntensity: 3.8,
    counterColor: '#FFD699',
    exposure: 1.12,
  },
  neo_tokyo_crimson: {
    bg: '#110B0E',
    fogNear: 24,
    fogFar: 58,
    hemiSky: '#F2E5E5',
    hemiGround: '#3A1216',
    hemiIntensity: 0.54,
    keyColor: '#FFE0D4',
    keyIntensity: 1.75,
    accentColor: '#FF6B5B',
    accentIntensity: 3.8,
    counterColor: '#FFB88C',
    exposure: 1.1,
  },
  warm_gallery: {
    bg: '#151417',
    fogNear: 26,
    fogFar: 62,
    hemiSky: '#F5F2EB',
    hemiGround: '#3B2D20',
    hemiIntensity: 0.68,
    keyColor: '#FFF3E0',
    keyIntensity: 1.85,
    accentColor: '#FFD59E',
    accentIntensity: 3.4,
    counterColor: '#FFE2B8',
    exposure: 1.15,
  },
  evening_cinematic: {
    bg: '#090A0D',
    fogNear: 22,
    fogFar: 54,
    hemiSky: '#CBD5E1',
    hemiGround: '#1E1510',
    hemiIntensity: 0.48,
    keyColor: '#FFDDB3',
    keyIntensity: 1.65,
    accentColor: '#FFA963',
    accentIntensity: 4.0,
    counterColor: '#FFC98B',
    exposure: 1.06,
  },
  daylight_minimal: {
    bg: '#202126',
    fogNear: 28,
    fogFar: 66,
    hemiSky: '#FFFFFF',
    hemiGround: '#594C40',
    hemiIntensity: 0.9,
    keyColor: '#FFFDF8',
    keyIntensity: 1.95,
    accentColor: '#FFE8CC',
    accentIntensity: 2.9,
    counterColor: '#FFF1DB',
    exposure: 1.18,
  },
};

export function createStoreLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  initialPreset: StoreLightingPreset,
  isSoftwareGl: boolean,
): StoreLightingRefs {
  const group = new THREE.Group();

  const hemiLight = new THREE.HemisphereLight('#EFE9DF', '#241811', 0.56);
  group.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#FFE5C2', 1.85);
  keyLight.position.set(5, 14, 11);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 42;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
  }
  group.add(keyLight);

  // Central atrium island chandelier pool
  const islandLight = new THREE.PointLight('#FFBA72', 3.8, 22, 1.3);
  islandLight.position.set(0, 6.1, 0.8);

  // Left retail bay + staircase warm light (positioned to gently bathe left mezzanine too)
  const leftBayLight = new THREE.PointLight('#FFC98B', 3.1, 22, 1.3);
  leftBayLight.position.set(-9.4, 4.4, 3.2);

  // Right retail bay + escalator warm light
  const rightBayLight = new THREE.PointLight('#FFC98B', 3.1, 22, 1.3);
  rightBayLight.position.set(9.4, 4.4, 3.2);

  // Checkout counter & moon bonsai warm pool
  const counterLight = new THREE.PointLight('#FFD699', 3.4, 18, 1.3);
  counterLight.position.set(7.0, 3.5, -9.0);

  // Upper mezzanine gallery fill (illuminates rear bridge + escalator/stair landings)
  const upperGalleryLight = new THREE.PointLight('#FFE8C8', 3.6, 32, 1.25);
  upperGalleryLight.position.set(0, 7.8, -8.5);

  // Neutral-warm Virtual Fitting Room mirror pool (true garment color rendering in mirror reflections)
  const fittingRoomLight = new THREE.PointLight('#FFF2E0', 3.4, 14, 1.2);
  fittingRoomLight.position.set(-11.8, 3.6, 9.6);

  group.add(islandLight, leftBayLight, rightBayLight, counterLight, upperGalleryLight, fittingRoomLight);
  scene.add(group);

  const applyPreset = (preset: StoreLightingPreset) => {
    const p = PRESET_MAP[preset] || PRESET_MAP.neo_tokyo_atrium;
    scene.background = new THREE.Color(p.bg);
    scene.fog = new THREE.Fog(p.bg, p.fogNear, p.fogFar);
    renderer.toneMappingExposure = p.exposure;

    hemiLight.color.set(p.hemiSky);
    hemiLight.groundColor.set(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;

    keyLight.color.set(p.keyColor);
    keyLight.intensity = p.keyIntensity;

    islandLight.color.set(p.accentColor);
    islandLight.intensity = p.accentIntensity;

    leftBayLight.color.set(p.accentColor);
    leftBayLight.intensity = p.accentIntensity * 0.85;

    rightBayLight.color.set(p.accentColor);
    rightBayLight.intensity = p.accentIntensity * 0.85;

    counterLight.color.set(p.counterColor);
    counterLight.intensity = p.accentIntensity * 0.94;

    upperGalleryLight.color.set(p.hemiSky);
    upperGalleryLight.intensity = p.accentIntensity * 0.92;

    fittingRoomLight.color.set('#FFF4E6');
    fittingRoomLight.intensity = Math.max(2.6, p.accentIntensity * 0.88);
  };

  applyPreset(initialPreset);

  return {
    group,
    applyPreset,
    diag: {
      pointLights: [
        islandLight,
        leftBayLight,
        rightBayLight,
        counterLight,
        upperGalleryLight,
        fittingRoomLight,
      ],
      bayLights: [leftBayLight, rightBayLight],
    },
  };
}
