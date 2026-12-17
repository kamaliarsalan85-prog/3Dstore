import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import type {
  GraphicsQuality,
  MirrorFrameStyle,
  MirrorReflectionProfile,
  StoreMirrorConfig,
  StoreSceneObject,
} from '../types/domain';

export const MIRROR_ONLY_LAYER = 2;

export function setObjectLayerRecursive(root: THREE.Object3D, layer: number): void {
  root.traverse((obj) => {
    obj.layers.set(layer);
  });
}

const FASHION_MIRROR_SHADER = {
  name: 'FashionPlanarMirrorShader',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    varying vec4 vUv;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>
      vec4 base = texture2DProj( tDiffuse, vUv );
      vec3 reflected = clamp(base.rgb * color, 0.0, 5.0);
      gl_FragColor = vec4( reflected, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export interface ManagedMirrorEntry {
  id: string;
  object: StoreSceneObject;
  group: THREE.Group;
  reflector: Reflector;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  lastRenderedFrame: number;
  activeThisFrame: boolean;
}

export interface MirrorSystemManager {
  createMirrorMesh: (
    obj: StoreSceneObject,
    bronzeMat: THREE.Material,
    matteBlackMat: THREE.Material,
    warmLedMat: THREE.Material,
  ) => THREE.Group;
  beginFrame: (frameNumber: number) => void;
  getActiveMirrorCount: () => number;
  getTotalMirrorCount: () => number;
  disposeAll: () => void;
}

function resolveRenderTargetSize(
  globalQuality: GraphicsQuality,
  profile: MirrorReflectionProfile | undefined,
  isSoftwareGl: boolean,
  maxTexSize: number,
  isFittingMirror?: boolean,
): { width: number; height: number; multisample: number } {
  if (isSoftwareGl) {
    const dim = isFittingMirror ? 320 : 256;
    return {
      width: Math.min(maxTexSize, dim),
      height: Math.min(maxTexSize, Math.round(dim * 1.4)),
      multisample: 0,
    };
  }

  let base = 512;
  if (globalQuality === 'high') {
    base = profile === 'low' ? 512 : 1024;
  } else if (globalQuality === 'medium') {
    base = profile === 'high' || isFittingMirror ? 768 : profile === 'low' ? 384 : 512;
  } else {
    base = isFittingMirror ? 384 : 256;
  }

  const clampedW = Math.min(maxTexSize, base);
  const clampedH = Math.min(maxTexSize, Math.round(base * 1.35));
  const multisample = globalQuality === 'low' ? 0 : 2;
  return { width: clampedW, height: clampedH, multisample };
}

/**
 * Manages all real-time planar Three.js Reflector mirrors in the boutique:
 * - Renders full live world + player avatar (both 1st-person via MIRROR_ONLY_LAYER and 3rd-person)
 * - Prevents mirror-into-mirror recursion via global render pass guard
 * - Applies adaptive resolution, distance/frustum throttling, and strict GPU disposal
 */
export function createMirrorSystemManager(options: {
  renderer: THREE.WebGLRenderer;
  quality: GraphicsQuality;
  isSoftwareGl: boolean;
}): MirrorSystemManager {
  const { renderer, quality, isSoftwareGl } = options;
  const maxTexSize = renderer.capabilities?.maxTextureSize || 2048;

  const entries: ManagedMirrorEntry[] = [];
  const disposableExtras: Array<{ dispose: () => void }> = [];
  let isRenderingMirror = false;
  let currentFrame = 0;

  const tempCamPos = new THREE.Vector3();
  const tempMirrorWorld = new THREE.Vector3();
  const tempQuat = new THREE.Quaternion();
  const tempNormal = new THREE.Vector3();
  const tempToCam = new THREE.Vector3();

  const createMirrorMesh = (
    obj: StoreSceneObject,
    bronzeMat: THREE.Material,
    matteBlackMat: THREE.Material,
    warmLedMat: THREE.Material,
  ): THREE.Group => {
    const cfg: StoreMirrorConfig = obj.mirrorConfig || {};
    const enabled = cfg.enabled !== false;
    const width = Math.max(0.65, Math.min(3.5, cfg.width ?? (cfg.isFittingMirror ? 1.85 : 1.24)));
    const height = Math.max(1.2, Math.min(3.2, cfg.height ?? (cfg.isFittingMirror ? 2.42 : 2.28)));
    const frameStyle: MirrorFrameStyle = cfg.frameStyle || 'bronze';
    const isFitting = Boolean(cfg.isFittingMirror);

    const group = new THREE.Group();
    const frameDepth = 0.085;
    const centerY = height / 2 + 0.04;

    // Subtle stone/obsidian plinth grounding strip so floor-standing mirror sits naturally
    const basePlinthGeo = new THREE.BoxGeometry(width + 0.16, 0.05, 0.18);
    const basePlinth = new THREE.Mesh(basePlinthGeo, matteBlackMat);
    basePlinth.position.set(0, 0.025, 0.01);
    group.add(basePlinth);
    disposableExtras.push(basePlinthGeo);

    // Solid opaque backing board prevents back-side bleed
    const backGeo = new THREE.BoxGeometry(width + 0.08, height + 0.08, frameDepth);
    const backMesh = new THREE.Mesh(backGeo, matteBlackMat);
    backMesh.position.set(0, centerY, -0.005);
    backMesh.castShadow = !isSoftwareGl;
    backMesh.receiveShadow = !isSoftwareGl;
    group.add(backMesh);
    disposableExtras.push(backGeo);

    if (frameStyle !== 'frameless') {
      const frameMat = frameStyle === 'obsidian' ? matteBlackMat : bronzeMat;
      const borderT = 0.055;
      const sideHGeo = new THREE.BoxGeometry(borderT, height + borderT * 2, frameDepth + 0.03);
      const topBGeo = new THREE.BoxGeometry(width + borderT * 2, borderT, frameDepth + 0.03);
      disposableExtras.push(sideHGeo, topBGeo);

      const leftBorder = new THREE.Mesh(sideHGeo, frameMat);
      leftBorder.position.set(-width / 2 - borderT / 2, centerY, 0.015);
      const rightBorder = new THREE.Mesh(sideHGeo, frameMat);
      rightBorder.position.set(width / 2 + borderT / 2, centerY, 0.015);
      const topBorder = new THREE.Mesh(topBGeo, frameMat);
      topBorder.position.set(0, centerY + height / 2 + borderT / 2, 0.015);
      const bottomBorder = new THREE.Mesh(topBGeo, frameMat);
      bottomBorder.position.set(0, centerY - height / 2 - borderT / 2, 0.015);
      group.add(leftBorder, rightBorder, topBorder, bottomBorder);
    }

    // Subtle concealed vertical architectural vanity lighting strips on Fitting Room / bronze mirrors
    if (isFitting || frameStyle === 'bronze') {
      const ledGeo = new THREE.BoxGeometry(0.024, height - 0.14, 0.025);
      disposableExtras.push(ledGeo);
      [-1, 1].forEach((side) => {
        const strip = new THREE.Mesh(ledGeo, warmLedMat);
        strip.position.set(side * (width / 2 - 0.018), centerY, 0.046);
        group.add(strip);
      });
    }

    const mirrorPlaneGeo = new THREE.PlaneGeometry(width, height);
    disposableExtras.push(mirrorPlaneGeo);

    if (!enabled) {
      const disabledGlassMat = new THREE.MeshStandardMaterial({
        color: '#8D95A0',
        roughness: 0.15,
        metalness: 0.72,
      });
      const inactivePlane = new THREE.Mesh(mirrorPlaneGeo, disabledGlassMat);
      inactivePlane.position.set(0, centerY, 0.044);
      group.add(inactivePlane);
      disposableExtras.push(disabledGlassMat);
      return group;
    }

    const texCfg = resolveRenderTargetSize(
      quality,
      cfg.reflectionProfile,
      isSoftwareGl,
      maxTexSize,
      isFitting,
    );

    const reflector = new Reflector(mirrorPlaneGeo, {
      color: new THREE.Color('#E6E9EE'),
      textureWidth: texCfg.width,
      textureHeight: texCfg.height,
      clipBias: 0.003,
      multisample: texCfg.multisample,
      shader: FASHION_MIRROR_SHADER,
    });
    reflector.position.set(0, centerY, 0.046);
    reflector.name = `planar-reflector-${obj.id}`;
    group.add(reflector);

    const mirrorIdx = entries.length;
    const entry: ManagedMirrorEntry = {
      id: obj.id,
      object: obj,
      group,
      reflector,
      worldPos: new THREE.Vector3(),
      worldNormal: new THREE.Vector3(0, 0, 1),
      lastRenderedFrame: -10,
      activeThisFrame: false,
    };
    entries.push(entry);

    const origOnBeforeRender = reflector.onBeforeRender;
    reflector.onBeforeRender = function (
      renderRef: THREE.WebGLRenderer,
      sceneRef: THREE.Scene,
      cameraRef: THREE.Camera,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      grp: THREE.Group,
    ) {
      if (isRenderingMirror) return;

      reflector.getWorldPosition(tempMirrorWorld);
      reflector.getWorldQuaternion(tempQuat);
      tempNormal.set(0, 0, 1).applyQuaternion(tempQuat).normalize();
      cameraRef.getWorldPosition(tempCamPos);
      tempToCam.subVectors(tempCamPos, tempMirrorWorld);

      const dist = tempToCam.length();
      // Back-face or out-of-range distance culling
      const maxRange = isFitting ? 22 : 17;
      if (dist > maxRange || tempToCam.dot(tempNormal) <= 0.02) {
        return;
      }

      // Secondary far mirrors (> 8.5m) throttle safely to every 2nd frame for higher FPS
      const minCadence = dist > 8.5 && !isFitting ? 2 : 1;
      if (
        entry.lastRenderedFrame >= 0 &&
        currentFrame - entry.lastRenderedFrame < minCadence &&
        (currentFrame + mirrorIdx) % minCadence !== 0
      ) {
        return;
      }

      isRenderingMirror = true;
      entry.activeThisFrame = true;
      entry.lastRenderedFrame = currentFrame;

      // Hide all OTHER mirrors during this mirror's reflection pass to guarantee zero mirror-in-mirror loops
      const prevVisibilities: boolean[] = [];
      for (let i = 0; i < entries.length; i++) {
        const other = entries[i].reflector;
        prevVisibilities[i] = other.visible;
        if (other !== reflector) {
          other.visible = false;
        }
      }

      // Ensure reflectionCamera always renders BOTH Layer 0 (world/3rd-person) and Layer 2 (1st-person full avatar!)
      const reflectionCam = reflector.getReflectionCamera(cameraRef);
      reflectionCam.layers.mask = cameraRef.layers.mask | (1 << MIRROR_ONLY_LAYER);

      try {
        (
          origOnBeforeRender as (
            r: THREE.WebGLRenderer,
            s: THREE.Scene,
            c: THREE.Camera,
            g: THREE.BufferGeometry,
            m: THREE.Material,
            gr: THREE.Group,
          ) => void
        ).call(reflector, renderRef, sceneRef, cameraRef, geometry, material, grp);
      } finally {
        for (let i = 0; i < entries.length; i++) {
          entries[i].reflector.visible = prevVisibilities[i];
        }
        isRenderingMirror = false;
      }
    };

    return group;
  };

  const beginFrame = (frameNumber: number) => {
    currentFrame = frameNumber;
    for (const e of entries) {
      e.activeThisFrame = false;
    }
  };

  const getActiveMirrorCount = () => entries.filter((e) => e.activeThisFrame).length;
  const getTotalMirrorCount = () => entries.length;

  const disposeAll = () => {
    while (entries.length > 0) {
      const e = entries.pop()!;
      e.reflector.dispose();
    }
    while (disposableExtras.length > 0) {
      disposableExtras.pop()!.dispose();
    }
  };

  return {
    createMirrorMesh,
    beginFrame,
    getActiveMirrorCount,
    getTotalMirrorCount,
    disposeAll,
  };
}
