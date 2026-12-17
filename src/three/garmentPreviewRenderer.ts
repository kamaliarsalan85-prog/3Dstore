import * as THREE from 'three';
import type { Product } from '../types/domain';
import { getGarmentCameraFraming } from '../utils/outfit';
import { createDressedMannequin } from './boutiqueModels';
import { getFallbackGarmentCardDataUrl } from './garmentTextures';
import { detectSoftwareWebGL } from './softwareGl';

const renderedPreviewCache = new Map<string, string>();

interface QueueTask {
  key: string;
  product: Product;
  colorHex: string;
  callbacks: Set<(url: string) => void>;
}

const pendingMap = new Map<string, QueueTask>();
const taskQueue: QueueTask[] = [];
let queueTimer: number | null = null;

interface OffscreenStudio {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  holder: THREE.Group;
  isSoftwareGl: boolean;
}

let studio: OffscreenStudio | null = null;
let webglDisabled = false;

function ensureStudio(): OffscreenStudio | null {
  if (webglDisabled) return null;
  if (studio) return studio;

  try {
    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) {
      webglDisabled = true;
      return null;
    }

    const width = 320;
    const height = 240;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
      alpha: false,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EFEAE2');

    const hemi = new THREE.HemisphereLight('#FFFDF9', '#6E6254', 1.15);
    const key = new THREE.DirectionalLight('#FFF5E8', 1.75);
    key.position.set(1.8, 3.2, 2.8);
    const fill = new THREE.DirectionalLight('#D8E0EB', 0.65);
    fill.position.set(-2.0, 1.5, 1.6);
    scene.add(hemi, key, fill);

    const floorShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 24),
      new THREE.MeshBasicMaterial({ color: '#C9BFB2', transparent: true, opacity: 0.45 }),
    );
    floorShadow.rotation.x = -Math.PI / 2;
    floorShadow.position.y = 0.002;
    scene.add(floorShadow);

    const holder = new THREE.Group();
    scene.add(holder);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);

    studio = { renderer, scene, camera, holder, isSoftwareGl };
    return studio;
  } catch {
    webglDisabled = true;
    return null;
  }
}

function renderTaskNow(task: QueueTask): string {
  const cached = renderedPreviewCache.get(task.key);
  if (cached) return cached;

  const st = ensureStudio();
  if (!st) {
    return getFallbackGarmentCardDataUrl(task.product, task.colorHex);
  }

  const effectiveProduct: Product = {
    ...task.product,
    garment3d: {
      ...task.product.garment3d,
      baseColorHex: task.colorHex,
    },
  };

  st.holder.clear();
  const mannequin = createDressedMannequin([effectiveProduct], {
    hidePlinth: true,
    studioCardSlot: effectiveProduct.garment3d.slot,
    isSoftwareGl: st.isSoftwareGl,
  });
  st.holder.add(mannequin);

  const framing = getGarmentCameraFraming(effectiveProduct.garment3d.slot);
  st.camera.position.set(...framing.cameraPos);
  st.camera.lookAt(...framing.targetPos);

  st.renderer.render(st.scene, st.camera);
  const url = st.renderer.domElement.toDataURL('image/png');
  renderedPreviewCache.set(task.key, url);
  st.holder.clear();
  return url;
}

function drainQueue() {
  queueTimer = null;
  const task = taskQueue.shift();
  if (!task) return;

  pendingMap.delete(task.key);
  const url = renderTaskNow(task);
  for (const cb of task.callbacks) {
    cb(url);
  }

  if (taskQueue.length > 0) {
    queueTimer = window.setTimeout(drainQueue, 16);
  }
}

export function getCachedGarmentPreview(product: Product, colorHex?: string): string | null {
  const hex = colorHex || product.garment3d.baseColorHex;
  return renderedPreviewCache.get(`${product.id}::${hex}`) ?? null;
}

export function requestGarmentPreview(
  product: Product,
  colorHex: string | undefined,
  onReady: (url: string) => void,
): () => void {
  const hex = colorHex || product.garment3d.baseColorHex;
  const key = `${product.id}::${hex}`;

  const cached = renderedPreviewCache.get(key);
  if (cached) {
    onReady(cached);
    return () => {};
  }

  if (webglDisabled) {
    onReady(getFallbackGarmentCardDataUrl(product, hex));
    return () => {};
  }

  let task = pendingMap.get(key);
  if (!task) {
    task = { key, product, colorHex: hex, callbacks: new Set() };
    pendingMap.set(key, task);
    taskQueue.push(task);
  }
  task.callbacks.add(onReady);

  if (queueTimer === null) {
    queueTimer = window.setTimeout(drainQueue, 8);
  }

  return () => {
    task?.callbacks.delete(onReady);
  };
}
