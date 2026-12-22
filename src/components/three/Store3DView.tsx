import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Compass,
  Eye,
  Film,
  Hand,
  HelpCircle,
  Map as MapIcon,
  MessageSquare,
  RotateCcw,
  RotateCw,
  Share2,
  Shirt,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AVATAR_PROFILES } from '../../data/seedCatalog';
import { useStore } from '../../store/StoreContext';
import type { AvatarAnimState, Product, StoreSceneObject } from '../../types/domain';
import {
  NEO_TOKYO_STAIRS,
  NEO_TOKYO_UPPER_ZONES,
  type ColliderBox,
} from '../../utils/collision3d';
import {
  DEFAULT_NEO_TOKYO_ESCALATOR,
  computeEscalatorRideDelta,
  evaluateEscalatorProximity,
  type EscalatorDirection,
  type EscalatorStatus,
} from '../../utils/escalator';
import { calculateDiscountedUnitPrice } from '../../utils/commerce';
import { getProductVariantStock } from '../../utils/garmentPhysics';
import { getBrowserDeviceInfo } from '../../utils/deviceDetection';
import { findContextualInteractable, hasLineOfSight } from '../../utils/interaction3d';
import {
  createInitialLocomotionState,
  resolveThirdPersonCameraPosition,
  stepPlayerLocomotion,
  toNetworkAnimState,
  type PlayerLocomotionState,
} from '../../utils/movementController';
import { resolveEquippedProducts, type OutfitSlot } from '../../utils/outfit';
import { formatToman, toPersianDigits } from '../../utils/persian';
import { storeAudio } from '../../utils/storeAudio';
import {
  animateAvatarRig,
  createAvatarRig,
  createHighlightRingMesh,
  disposeBoutiqueSharedGeometries,
  type AvatarRigRefs,
  type RackGarmentRuntimeHandle,
} from '../../three/boutiqueModels';
import { createCinematicCamera } from '../../three/cinematicCamera';
import { disposeFabricMaterialsCache } from '../../three/fabricMaterials';
import {
  createIsolatedInspectProductMesh,
  disposeGarmentAssetsCache,
} from '../../three/garmentAssets';
import { BoutiqueLodManager } from '../../three/lodManager';
import {
  createMirrorSystemManager,
  MIRROR_ONLY_LAYER,
  setObjectLayerRecursive,
} from '../../three/mirrorSystem';
import { createDarkMarbleTexture, createWalnutTexture, createZoneSignTexture } from '../../three/proceduralTextures';
import { applyStudioEnvironment, detectSoftwareWebGL, scheduleAfterDraw } from '../../three/softwareGl';
import { buildNeoTokyoStoreArchitecture } from '../../three/storeArchitecture';
import { applyEnvironmentDiag, applyLightDiag, getLightingDiagMode } from '../../three/diagnostics';
import { createStoreLighting } from '../../three/storeLighting';
import { ProductGarmentImage } from '../common/ProductGarmentImage';
import { BoutiqueGuideModal } from './BoutiqueGuideModal';

const GUIDE_SEEN_STORAGE_KEY = 'arman_3d_guide_seen_v1';

interface Store3DViewProps {
  onOpenChat: () => void;
}

export const Store3DView: React.FC<Store3DViewProps> = ({ onOpenChat }) => {
  const {
    activeScene,
    products,
    hasEntered3D,
    selectedAvatarId,
    cameraMode,
    setCameraMode,
    graphicsQuality,
    setGraphicsQuality,
    multiplayerPlayers,
    mySocketId,
    emitPlayerMove,
    addToCart,
    setCartDrawerOpen,
    equipOnMannequin,
    avatarOutfit,
    equipOnAvatar,
    clearAvatarSlot,
    clearAllAvatarOutfit,
    recommendProductInRoom,
    highlightedProductNotice,
    navigate,
    onlineCount,
    pushToast,
  } = useStore();

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);
  const [loadingStage, setLoadingStage] = useState<{ done: boolean; percent: number; label: string }>({
    done: false,
    percent: 25,
    label: 'آماده‌سازی موتور رندر و شتاب‌دهنده سه‌بعدی...',
  });
  const [inspectObject, setInspectObject] = useState<StoreSceneObject | null>(null);
  const [activeMirrorInspect, setActiveMirrorInspect] = useState<StoreSceneObject | null>(null);
  const [nearbyTarget, setNearbyTarget] = useState<{
    object: StoreSceneObject;
    kind: 'product' | 'mirror';
  } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [cinematicMode, setCinematicMode] = useState(false);
  const [audioMuted, setAudioMuted] = useState(() => storeAudio.isMuted());
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const [perfTelemetry, setPerfTelemetry] = useState<{
    fps: number;
    mirrors: number;
    drawCalls: number;
    triangles: number;
    geometries: number;
    renderMs: number;
    lod0: number;
    lod1: number;
    lod2: number;
    culled: number;
  }>({
    fps: 60,
    mirrors: 0,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    renderMs: 0,
    lod0: 0,
    lod1: 0,
    lod2: 0,
    culled: 0,
  });
  const forceLod0 =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('lod') === 'off';
  const [escalatorHud, setEscalatorHud] = useState<EscalatorStatus>({
    active: false,
    direction: 'idle',
    sensorFloor: null,
    onRamp: false,
    progress: 0,
  });
  const [playerCoords, setPlayerCoords] = useState<{
    x: number;
    y: number;
    z: number;
    yawDeg: number;
    animState: AvatarAnimState;
    zoneName: string;
    floorLabel: string;
  }>({
    x: activeScene.entryPoint.x,
    y: 0,
    z: activeScene.entryPoint.z,
    yawDeg: Math.round((activeScene.entryPoint.yaw * 180) / Math.PI),
    animState: 'idle',
    zoneName: 'ورودی آتریوم نئو-توکیو',
    floorLabel: 'همکف',
  });

  // Inspector selection state inside drawer
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('L');
  const [selectedColorId, setSelectedColorId] = useState<string>('');

  // Mutable refs read by WebGL loop without re-creating canvas
  const sceneRef = useRef(activeScene);
  sceneRef.current = activeScene;
  const productsRef = useRef(products);
  productsRef.current = products;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const setCameraModeRef = useRef(setCameraMode);
  setCameraModeRef.current = setCameraMode;
  const avatarIdRef = useRef(selectedAvatarId);
  avatarIdRef.current = selectedAvatarId;
  const avatarOutfitList = useMemo(
    () =>
      [avatarOutfit.outerwear, avatarOutfit.top, avatarOutfit.bottom, avatarOutfit.footwear].filter(
        Boolean,
      ) as Product[],
    [avatarOutfit],
  );
  const avatarOutfitRef = useRef<Product[]>(avatarOutfitList);
  avatarOutfitRef.current = avatarOutfitList;
  const avatarOutfitKey = useMemo(
    () => avatarOutfitList.map((p) => `${p.id}:${p.garment3d.baseColorHex}`).join('|'),
    [avatarOutfitList],
  );
  const avatarOutfitKeyRef = useRef(avatarOutfitKey);
  avatarOutfitKeyRef.current = avatarOutfitKey;

  const multiplayerRef = useRef(multiplayerPlayers);
  multiplayerRef.current = multiplayerPlayers;
  const mySocketIdRef = useRef(mySocketId);
  mySocketIdRef.current = mySocketId;
  const emitMoveRef = useRef(emitPlayerMove);
  emitMoveRef.current = emitPlayerMove;
  const cinematicModeRef = useRef(cinematicMode);
  cinematicModeRef.current = cinematicMode;
  const setCinematicModeRef = useRef(setCinematicMode);
  setCinematicModeRef.current = setCinematicMode;
  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = Boolean(
    !hasEntered3D || guideOpen || inspectObject || mapOpen || wardrobeOpen,
  );
  const mirrorInspectRef = useRef<StoreSceneObject | null>(null);
  mirrorInspectRef.current = activeMirrorInspect;
  const inspectObjectRef = useRef<StoreSceneObject | null>(null);
  inspectObjectRef.current = inspectObject;
  const nearbyTargetIdRef = useRef<string | null>(null);
  nearbyTargetIdRef.current = nearbyTarget?.object.id ?? null;

  // 3D Garment Inspection & Isolation refs
  const pendingPickedProductIdRef = useRef<string | null>(null);
  const pendingPickedRackHandleRef = useRef<RackGarmentRuntimeHandle | null>(null);
  const inspectYawRef = useRef<number>(0);
  const inspectZoomRef = useRef<number>(1.0);
  const inspectDraggingRef = useRef<boolean>(false);
  const inspectLastPointerXRef = useRef<number>(0);

  useEffect(() => {
    if (!hasEntered3D) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && params.get('guide') !== '1') return;
    try {
      if (localStorage.getItem(GUIDE_SEEN_STORAGE_KEY) !== '1') {
        setGuideOpen(true);
      }
    } catch {
      setGuideOpen(true);
    }
  }, [hasEntered3D]);

  const handleCloseGuide = () => {
    setGuideOpen(false);
    try {
      localStorage.setItem(GUIDE_SEEN_STORAGE_KEY, '1');
    } catch {
      // Ignore storage failures
    }
  };

  // Player spatial & locomotion state ref (supports two-story elevation y, smooth velocity & wave pose)
  const playerStateRef = useRef<PlayerLocomotionState>(
    createInitialLocomotionState(
      activeScene.entryPoint.x,
      0,
      activeScene.entryPoint.z,
      activeScene.entryPoint.yaw,
    ),
  );
  const fittingSpinOffsetRef = useRef<number>(0);
  const snapCameraNextFrameRef = useRef<boolean>(false);

  const virtualJoyRef = useRef<{ forward: number; strafe: number }>({ forward: 0, strafe: 0 });
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const interactableMeshesRef = useRef<THREE.Object3D[]>([]);
  const collidersRef = useRef<ColliderBox[]>([]);

  const focusShopperAtMirror = (mirrorObj: StoreSceneObject, playSound = true) => {
    if (cinematicModeRef.current) setCinematicModeRef.current(false);
    const nx = Math.sin(mirrorObj.rotationY);
    const nz = Math.cos(mirrorObj.rotationY);
    const b = sceneRef.current.bounds;
    const targetX = THREE.MathUtils.clamp(mirrorObj.x + nx * 2.35, b.minX + 0.65, b.maxX - 0.65);
    const targetZ = THREE.MathUtils.clamp(mirrorObj.z + nz * 2.35, b.minZ + 0.65, b.maxZ - 0.65);
    const targetYaw = Math.atan2(nx, nz);

    playerStateRef.current.x = targetX;
    playerStateRef.current.y = mirrorObj.y;
    playerStateRef.current.z = targetZ;
    playerStateRef.current.vx = 0;
    playerStateRef.current.vz = 0;
    playerStateRef.current.speed = 0;
    playerStateRef.current.yaw = targetYaw;
    playerStateRef.current.avatarYaw = targetYaw;
    playerStateRef.current.pitch = -0.04;
    fittingSpinOffsetRef.current = 0;
    snapCameraNextFrameRef.current = true;
    setInspectObject(null);
    setActiveMirrorInspect(mirrorObj);
    if (playSound) storeAudio.playMirrorChime();
  };

  const triggerMirrorWave = () => {
    playerStateRef.current.waveTimer = 2.6;
    playerStateRef.current.animState = 'wave';
    storeAudio.playInteractClick();
  };

  const productsById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  );

  useEffect(() => {
    if (!inspectObject) return;
    const pickedId = pendingPickedProductIdRef.current;
    pendingPickedProductIdRef.current = null;
    const pickedProd =
      (pickedId && inspectObject.productIds.includes(pickedId) ? productsById[pickedId] : undefined) ||
      inspectObject.productIds.map((id) => productsById[id]).find(Boolean);
    if (pickedProd) {
      setSelectedProductId(pickedProd.id);
      setSelectedSize(pickedProd.sizes[0] || 'L');
      setSelectedColorId(pickedProd.colors[0]?.id || 'default');
      inspectYawRef.current = 0;
      inspectZoomRef.current = 1.0;
    }
  }, [inspectObject, productsById]);

  const activeInspectedProduct: Product | undefined =
    productsById[selectedProductId] ||
    inspectObject?.productIds.map((id) => productsById[id]).find(Boolean);

  const activeInspectColorHex =
    activeInspectedProduct?.colors.find((c) => c.id === selectedColorId)?.hex ||
    activeInspectedProduct?.garment3d.baseColorHex ||
    '#141518';

  const inspectActiveRef = useRef<{
    open: boolean;
    product: Product | undefined;
    colorHex: string;
  }>({ open: false, product: undefined, colorHex: '#141518' });
  inspectActiveRef.current = {
    open: Boolean(inspectObject && activeInspectedProduct),
    product: activeInspectedProduct,
    colorHex: activeInspectColorHex,
  };

  // Mount Three.js Neo-Tokyo Flagship Scene ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) {
      setWebglUnsupported(true);
      return;
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl && graphicsQuality !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = applyStudioEnvironment(renderer, scene);
    const diagMode = getLightingDiagMode();
    applyEnvironmentDiag(scene, diagMode);

    const camera = new THREE.PerspectiveCamera(
      62,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.1,
      110,
    );
    // Main viewer camera shows Layer 0 (world & 3rd-person avatars) and hides Layer 2 (1st-person full avatar shown ONLY inside Reflector mirrors)
    camera.layers.enable(0);
    camera.layers.disable(MIRROR_ONLY_LAYER);
    camera.position.set(playerStateRef.current.x, 1.72, playerStateRef.current.z);
    camera.lookAt(0, 2.2, -2);

    setLoadingStage({ done: false, percent: 55, label: 'ساخت معماری بوتیک نئو-توکیو و نورپردازی...' });

    const lightingRefs = createStoreLighting(
      scene,
      renderer,
      sceneRef.current.lightingPreset || 'neo_tokyo_atrium',
      isSoftwareGl,
    );
    applyLightDiag(diagMode, lightingRefs.diag);

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    const walnutTex = createWalnutTexture(maxAniso);
    const darkMarbleTex = createDarkMarbleTexture(maxAniso, 2);

    // Neo-Tokyo Two-Story Architecture Shell (Nero Marquina Marble, Walnut Slats, Glass Mezzanine, Staircase, Fitting Room Alcove, Momiji Maple, Artworks)
    const arch = buildNeoTokyoStoreArchitecture(
      maxAniso,
      isSoftwareGl,
      sceneRef.current.artworkPanels,
    );
    scene.add(arch.shellGroup);

    const mirrorManager = createMirrorSystemManager({
      renderer,
      quality: graphicsQuality,
      isSoftwareGl,
    });

    const highlightRing = createHighlightRingMesh();
    scene.add(highlightRing);

    const dynamicGroup = new THREE.Group();
    dynamicGroupRef.current = dynamicGroup;
    scene.add(dynamicGroup);

    const signTextures: THREE.Texture[] = [];
    let deviceInfo = getBrowserDeviceInfo();
    const lodManager = new BoutiqueLodManager({
      container: dynamicGroup,
      quality: graphicsQuality,
      deviceCategory: deviceInfo.category,
      isSoftwareGl,
      walnutTex,
      darkMarbleTex,
      mirrorManager,
      forceAllLod0: forceLod0,
    });

    const buildDynamicScene = () => {
      lodManager.disposeAll();
      mirrorManager.disposeAll();
      dynamicGroup.clear();
      pendingPickedRackHandleRef.current = null;
      while (signTextures.length > 0) signTextures.pop()?.dispose();
      interactableMeshesRef.current = [];

      const colliders: ColliderBox[] = [...arch.staticColliders];
      const prodMap = Object.fromEntries(productsRef.current.map((p) => [p.id, p]));
      const curScene = sceneRef.current;

      lightingRefs.applyPreset(curScene.lightingPreset || 'neo_tokyo_atrium');
      arch.rebuildArtworks(curScene.artworkPanels);

      // Sleek double-sided zone markers (two opposing FrontSide planes so Persian text never reads backwards)
      const signGeo = new THREE.PlaneGeometry(2.6, 0.72);
      for (const z of curScene.zones) {
        if (z.id === 'zone-island') continue;
        const signTex = createZoneSignTexture(z.nameFa, z.accentHex);
        signTextures.push(signTex);
        const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 });
        const signGroup = new THREE.Group();
        const frontFace = new THREE.Mesh(signGeo, signMat);
        frontFace.position.z = 0.012;
        const backFace = new THREE.Mesh(signGeo, signMat);
        backFace.position.z = -0.012;
        backFace.rotation.y = Math.PI;
        signGroup.add(frontFace, backFace);
        signGroup.position.set(z.x, (z.y ?? 0) + 3.45, z.z);
        dynamicGroup.add(signGroup);
      }

      const { interactableRoots } = lodManager.registerObjects(
        curScene.objects,
        prodMap,
        camera.position,
        performance.now(),
      );
      interactableMeshesRef.current = interactableRoots;

      for (const obj of curScene.objects) {
        if (obj.collidable) {
          let baseW = 0.72;
          let baseD = 0.68;
          if (obj.type === 'island') {
            baseW = 3.25;
            baseD = 3.25;
          } else if (obj.type === 'counter') {
            baseW = 1.95;
            baseD = 0.65;
          } else if (obj.type === 'vitrine' || obj.type === 'showcase') {
            baseW = 1.08;
            baseD = 0.58;
          } else if (obj.type === 'rack') {
            baseW = 1.15;
            baseD = 0.45;
          } else if (obj.type === 'shelf') {
            baseW = 1.35;
            baseD = 0.48;
          } else if (obj.type === 'mirror') {
            baseW = (obj.mirrorConfig?.width ?? (obj.mirrorConfig?.isFittingMirror ? 1.85 : 1.24)) * 0.54;
            baseD = 0.16;
          }
          const rot = Math.abs(Math.sin(obj.rotationY));
          const effW = rot > 0.5 ? baseD : baseW;
          const effD = rot > 0.5 ? baseW : baseD;
          colliders.push({
            id: obj.id,
            x: obj.x,
            z: obj.z,
            halfW: effW * obj.scaleX,
            halfD: effD * obj.scaleZ,
            minY: obj.y - 0.5,
            maxY: obj.y + 3.2,
          });
        }
      }
      collidersRef.current = colliders;
    };

    setLoadingStage({ done: false, percent: 85, label: 'راه‌اندازی آینه‌های بلادرنگ و آواتار...' });
    buildDynamicScene();

    // Isolated 3D Product Inspection Stage (smooth pull-out from rack/display with studio lighting)
    const inspectionStageGroup = new THREE.Group();
    inspectionStageGroup.visible = false;
    const inspectModelHolder = new THREE.Group();
    const inspectStudioLight = new THREE.PointLight('#FFF5E2', 2.4, 4.8, 1.4);
    inspectStudioLight.position.set(0.75, 0.85, 1.35);
    inspectionStageGroup.add(inspectModelHolder, inspectStudioLight);
    scene.add(inspectionStageGroup);

    let inspectStageKey = '';
    let inspectProgress = 0;
    let hiddenRackHandle: RackGarmentRuntimeHandle | null = null;
    const inspectOriginPos = new THREE.Vector3();
    const inspectTargetPos = new THREE.Vector3();

    // Local Player Avatar (visible in BOTH 1st-person inside mirrors via Layer 2 AND 3rd-person on Layer 0)
    let localAvatarId = avatarIdRef.current;
    let localOutfitKey = avatarOutfitKeyRef.current;
    let localAvatarProfile =
      AVATAR_PROFILES.find((a) => a.id === localAvatarId) || AVATAR_PROFILES[0];
    let localRig = createAvatarRig(localAvatarProfile, avatarOutfitRef.current, isSoftwareGl);
    let lastLocalLayer = -1;
    const syncLocalAvatarVisibilityAndLayer = (isCinematic: boolean) => {
      if (isCinematic) {
        localRig.root.visible = false;
        return;
      }
      localRig.root.visible = true;
      const targetLayer = cameraModeRef.current === 'first_person' ? MIRROR_ONLY_LAYER : 0;
      if (lastLocalLayer !== targetLayer) {
        setObjectLayerRecursive(localRig.root, targetLayer);
        lastLocalLayer = targetLayer;
      }
    };
    syncLocalAvatarVisibilityAndLayer(cinematicModeRef.current);
    scene.add(localRig.root);

    const remoteRigs = new Map<string, { rig: AvatarRigRefs; key: string }>();
    const cinematicCam = createCinematicCamera();

    const keysPressed = new Set<string>();
    let pendingYawDelta = 0;
    let pendingKeyETap = false;
    let pendingKeyQTap = false;
    let isDragging = false;
    let dragDistance = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let lastHoverX: number | null = null;
    let lastHoverY: number | null = null;
    let cinematicStartSec = performance.now() / 1000;
    let prevCinematic = cinematicModeRef.current;
    let escDirection: EscalatorDirection = 'idle';
    let currentEscStatus: EscalatorStatus = {
      active: false,
      direction: 'idle',
      sensorFloor: null,
      onRamp: false,
      progress: 0,
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      keysPressed.add(e.code);

      if (
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        if (cinematicModeRef.current) setCinematicModeRef.current(false);
        if (mirrorInspectRef.current && !['KeyQ', 'KeyE'].includes(e.code)) {
          setActiveMirrorInspect(null);
        }
      }

      if (e.code === 'KeyE' && !e.repeat) {
        pendingKeyETap = true;
      } else if (e.code === 'KeyQ' && !e.repeat) {
        pendingKeyQTap = true;
      }

      if (e.code === 'KeyC') {
        setCameraModeRef.current(
          cameraModeRef.current === 'first_person' ? 'third_person' : 'first_person',
        );
      } else if (e.code === 'KeyV') {
        setCinematicModeRef.current((v) => !v);
      } else if (e.code === 'KeyH') {
        triggerMirrorWave();
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setMapOpen((v) => !v);
      } else if (e.code === 'KeyF') {
        const hit = findContextualInteractable({
          playerX: playerStateRef.current.x,
          playerY: playerStateRef.current.y,
          playerZ: playerStateRef.current.z,
          yaw: playerStateRef.current.yaw,
          objects: sceneRef.current.objects,
          colliders: collidersRef.current,
        });
        if (hit) {
          if (hit.kind === 'mirror') {
            focusShopperAtMirror(hit.object);
          } else {
            playerStateRef.current.animState = 'inspect';
            storeAudio.playInteractClick();
            setInspectObject(hit.object);
          }
        }
      } else if (e.code === 'Escape') {
        setInspectObject(null);
        setActiveMirrorInspect(null);
        setMapOpen(false);
        setWardrobeOpen(false);
        setGuideOpen(false);
        if (cinematicModeRef.current) setCinematicModeRef.current(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.code);
      if (e.code === 'KeyE' && pendingKeyETap) {
        pendingYawDelta -= 0.18;
        pendingKeyETap = false;
      } else if (e.code === 'KeyQ' && pendingKeyQTap) {
        pendingYawDelta += 0.18;
        pendingKeyQTap = false;
      }
    };

    const domEl = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (inspectActiveRef.current.open) {
        inspectDraggingRef.current = true;
        inspectLastPointerXRef.current = e.clientX;
        return;
      }
      if (overlayOpenRef.current) return;
      isDragging = true;
      dragDistance = 0;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      lastHoverX = e.clientX;
      lastHoverY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (inspectActiveRef.current.open) {
        if (inspectDraggingRef.current) {
          const dx = e.clientX - inspectLastPointerXRef.current;
          inspectLastPointerXRef.current = e.clientX;
          inspectYawRef.current += dx * 0.014;
        }
        return;
      }
      if (overlayOpenRef.current || cinematicModeRef.current) {
        lastHoverX = null;
        lastHoverY = null;
        return;
      }

      if (document.pointerLockElement === domEl) {
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        pendingYawDelta -= dx * 0.0028;
        playerStateRef.current.pitch = THREE.MathUtils.clamp(
          playerStateRef.current.pitch - dy * 0.0022,
          -0.62,
          0.62,
        );
        return;
      }

      if (isDragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        lastHoverX = e.clientX;
        lastHoverY = e.clientY;

        pendingYawDelta -= dx * 0.0045;
        playerStateRef.current.pitch = THREE.MathUtils.clamp(
          playerStateRef.current.pitch - dy * 0.0035,
          -0.62,
          0.62,
        );
        return;
      }

      // When Fitting Room mirror panel is open, pause hover-look so cursor moves cleanly over outfit buttons
      if (
        !mirrorInspectRef.current &&
        e.pointerType !== 'touch' &&
        e.target === domEl
      ) {
        if (lastHoverX === null || lastHoverY === null) {
          lastHoverX = e.clientX;
          lastHoverY = e.clientY;
          return;
        }
        const dx = e.clientX - lastHoverX;
        const dy = e.clientY - lastHoverY;
        lastHoverX = e.clientX;
        lastHoverY = e.clientY;
        if (Math.abs(dx) < 180 && Math.abs(dy) < 180) {
          pendingYawDelta -= dx * 0.0034;
          playerStateRef.current.pitch = THREE.MathUtils.clamp(
            playerStateRef.current.pitch - dy * 0.0022,
            -0.62,
            0.62,
          );
        }
      }
    };

    const onPointerLeaveCanvas = () => {
      lastHoverX = null;
      lastHoverY = null;
      inspectDraggingRef.current = false;
    };

    const onWheelCanvas = (e: WheelEvent) => {
      if (!inspectActiveRef.current.open) return;
      e.preventDefault();
      inspectZoomRef.current = THREE.MathUtils.clamp(
        inspectZoomRef.current - Math.sign(e.deltaY) * 0.1,
        0.75,
        1.85,
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      inspectDraggingRef.current = false;
      if (!isDragging) return;
      isDragging = false;
      if (dragDistance < 8) {
        if (document.pointerLockElement === domEl) {
          pointerNdc.set(0, 0);
        } else {
          const rect = domEl.getBoundingClientRect();
          pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        }
        raycaster.setFromCamera(pointerNdc, camera);
        // Include architectural shellGroup so walls/columns/floors naturally occlude objects behind them
        const hits = raycaster.intersectObjects([...interactableMeshesRef.current, arch.shellGroup], true);
        if (hits.length > 0 && hits[0].distance <= 8.5) {
          let curr: THREE.Object3D | null = hits[0].object;
          let pickedProductId: string | null = null;
          let pickedRackHandle: RackGarmentRuntimeHandle | null = null;

          while (curr && !curr.userData?.sceneObject) {
            if (!pickedProductId && typeof curr.userData?.productId === 'string') {
              pickedProductId = curr.userData.productId;
            }
            curr = curr.parent;
          }
          if (curr?.userData?.sceneObject) {
            const targetObj = curr.userData.sceneObject as StoreSceneObject;
            if (Array.isArray(curr.userData.rackGarmentItems)) {
              const handles = curr.userData.rackGarmentItems as RackGarmentRuntimeHandle[];
              let probe: THREE.Object3D | null = hits[0].object;
              while (probe && probe !== curr) {
                const match = handles.find((h) => h.garmentRoot === probe);
                if (match) {
                  pickedRackHandle = match;
                  pickedProductId = match.product.id;
                  break;
                }
                probe = probe.parent;
              }
            }

            const losClear = hasLineOfSight({
              ax: camera.position.x,
              ay: camera.position.y,
              az: camera.position.z,
              bx: hits[0].point.x,
              by: hits[0].point.y,
              bz: hits[0].point.z,
              colliders: collidersRef.current,
              ignoreObjectId: targetObj.id,
            });
            if (!losClear) return;

            if (document.pointerLockElement === domEl) {
              document.exitPointerLock?.();
            }
            if (cinematicModeRef.current) setCinematicModeRef.current(false);

            if (targetObj.type === 'mirror' && targetObj.mirrorConfig?.enabled !== false) {
              focusShopperAtMirror(targetObj);
            } else if (targetObj.productIds.length > 0) {
              pendingPickedProductIdRef.current = pickedProductId;
              pendingPickedRackHandleRef.current = pickedRackHandle;
              playerStateRef.current.animState = 'inspect';
              storeAudio.playInteractClick();
              setActiveMirrorInspect(null);
              setInspectObject(targetObj);
            }
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointerleave', onPointerLeaveCanvas);
    domEl.addEventListener('wheel', onWheelCanvas, { passive: false });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 1280;
      const h = mount.clientHeight || 720;
      deviceInfo = getBrowserDeviceInfo();
      lodManager.setDeviceCategory(deviceInfo.category);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    // Pre-allocated scratch vectors for zero GC render loop
    const forwardVec = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const camRightVec = new THREE.Vector3();
    const camUpVec = new THREE.Vector3();
    let lastSceneKey = sceneRef.current.id + sceneRef.current.updatedAt + sceneRef.current.lightingPreset;
    let lastHudSync = 0;
    let frameCounter = 0;
    let fpsAccumTime = 0;
    let fpsAccumFrames = 0;
    let measuredFps = 60;
    let avgFrameTimeMs = 16.7;
    let lastRenderCalls = 0;
    let lastRenderTris = 0;
    let lastGeoCount = 0;
    let lastRenderMs = 0;
    let slowFramesStreak = 0;
    let adaptedDpr = false;
    let firstFrameNotified = false;
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let prevTime = performance.now();

    const stepFrame = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDtSec = (now - prevTime) / 1000;
      const dt = Math.min(0.08, Math.max(0.008, rawDtSec));
      prevTime = now;

      // Adaptive performance telemetry & automatic DPR downscale if hardware GPU drops below 20fps sustained
      fpsAccumTime += rawDtSec;
      fpsAccumFrames += 1;
      if (fpsAccumTime >= 1.0) {
        measuredFps = Math.max(1, Math.round(fpsAccumFrames / fpsAccumTime));
        avgFrameTimeMs = (fpsAccumTime * 1000) / fpsAccumFrames;
        fpsAccumTime = 0;
        fpsAccumFrames = 0;
      }
      if (!isSoftwareGl && !adaptedDpr && rawDtSec > 0.055) {
        slowFramesStreak += 1;
        if (slowFramesStreak > 40) {
          renderer.setPixelRatio(1);
          adaptedDpr = true;
        }
      } else {
        slowFramesStreak = 0;
      }

      const sceneKey = sceneRef.current.id + sceneRef.current.updatedAt + sceneRef.current.lightingPreset;
      if (sceneKey !== lastSceneKey) {
        lastSceneKey = sceneKey;
        buildDynamicScene();
      }

      if (avatarIdRef.current !== localAvatarId || avatarOutfitKeyRef.current !== localOutfitKey) {
        localAvatarId = avatarIdRef.current;
        localOutfitKey = avatarOutfitKeyRef.current;
        scene.remove(localRig.root);
        localAvatarProfile =
          AVATAR_PROFILES.find((a) => a.id === localAvatarId) || AVATAR_PROFILES[0];
        localRig = createAvatarRig(localAvatarProfile, avatarOutfitRef.current, isSoftwareGl);
        lastLocalLayer = -1;
        scene.add(localRig.root);
      }

      const isCinematic = cinematicModeRef.current;
      if (isCinematic && !prevCinematic) {
        cinematicStartSec = now / 1000;
      }
      prevCinematic = isCinematic;

      if (!isCinematic) {
        currentEscStatus = evaluateEscalatorProximity(
          playerStateRef.current,
          DEFAULT_NEO_TOKYO_ESCALATOR,
          escDirection,
        );
        escDirection = currentEscStatus.direction;
        arch.updateEscalator(currentEscStatus, dt, now / 1000);

        let moveForward = virtualJoyRef.current.forward;
        let moveStrafe = virtualJoyRef.current.strafe;
        if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) moveForward += 1;
        if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) moveForward -= 1;
        if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) moveStrafe += 1;
        if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) moveStrafe -= 1;

        let yawDelta = pendingYawDelta;
        pendingYawDelta = 0;
        if (keysPressed.has('KeyQ')) {
          yawDelta += 1.9 * dt;
          pendingKeyQTap = false;
        }
        if (keysPressed.has('KeyE') || keysPressed.has('KeyZ')) {
          yawDelta -= 1.9 * dt;
          pendingKeyETap = false;
        }

        const isRunning = keysPressed.has('ShiftLeft') || keysPressed.has('ShiftRight');

        let extraDx = 0;
        let extraDz = 0;
        if (currentEscStatus.active && currentEscStatus.onRamp) {
          const escDelta = computeEscalatorRideDelta(
            currentEscStatus,
            dt,
            DEFAULT_NEO_TOKYO_ESCALATOR,
          );
          extraDx = escDelta.dx;
          extraDz = escDelta.dz;
        }

        const locoResult = stepPlayerLocomotion({
          state: playerStateRef.current,
          moveForward,
          moveStrafe,
          isRunning,
          yawDelta,
          cameraMode: cameraModeRef.current,
          dt,
          bounds: sceneRef.current.bounds,
          colliders: collidersRef.current,
          stairs: NEO_TOKYO_STAIRS,
          upperZones: NEO_TOKYO_UPPER_ZONES,
          extraDx,
          extraDz,
          inspecting: Boolean(overlayOpenRef.current || mirrorInspectRef.current),
        });
        playerStateRef.current = locoResult.state;

        if (locoResult.didStep) {
          storeAudio.playFootstep(isRunning);
        }
      } else {
        pendingYawDelta = 0;
        currentEscStatus = {
          active: false,
          direction: 'idle',
          sensorFloor: null,
          onRamp: false,
          progress: 0,
        };
        arch.updateEscalator(currentEscStatus, dt, now / 1000);
      }

      const pState = playerStateRef.current;
      forwardVec.set(-Math.sin(pState.yaw), 0, -Math.cos(pState.yaw));

      syncLocalAvatarVisibilityAndLayer(isCinematic);
      localRig.root.position.set(pState.x, pState.y, pState.z);
      const bodySpin = mirrorInspectRef.current ? fittingSpinOffsetRef.current : 0;
      localRig.root.rotation.y = pState.avatarYaw + Math.PI + bodySpin;
      animateAvatarRig(localRig, pState.animState, now / 1000, dt, pState.speed);

      const camLerp = 1 - Math.exp(-13 * dt);
      const snapNow = snapCameraNextFrameRef.current;
      snapCameraNextFrameRef.current = false;

      if (isCinematic) {
        cinematicCam.sample(now / 1000 - cinematicStartSec, desiredCamPos, lookTarget);
        if (snapNow) camera.position.copy(desiredCamPos);
        else camera.position.lerp(desiredCamPos, Math.min(1, camLerp * 0.65));
        camera.lookAt(lookTarget);
      } else if (cameraModeRef.current === 'first_person') {
        desiredCamPos.set(pState.x, pState.y + 1.66, pState.z);
        if (snapNow) camera.position.copy(desiredCamPos);
        else camera.position.lerp(desiredCamPos, camLerp);
        lookTarget.set(
          pState.x + forwardVec.x * 6,
          pState.y + 1.66 + Math.sin(pState.pitch) * 5,
          pState.z + forwardVec.z * 6,
        );
        camera.lookAt(lookTarget);
      } else {
        const safeCam = resolveThirdPersonCameraPosition({
          playerX: pState.x,
          playerY: pState.y,
          playerZ: pState.z,
          yaw: pState.yaw,
          pitch: pState.pitch,
          desiredDistance: mirrorInspectRef.current ? 2.55 : 3.15,
          bounds: sceneRef.current.bounds,
          colliders: collidersRef.current,
        });
        desiredCamPos.set(safeCam.x, safeCam.y, safeCam.z);
        if (snapNow) camera.position.copy(desiredCamPos);
        else camera.position.lerp(desiredCamPos, camLerp);
        lookTarget.set(pState.x, pState.y + 1.42, pState.z);
        camera.lookAt(lookTarget);
      }

      // Sync remote multiplayer avatars (including vertical floor elevation y & worn outfits)
      const activeIds = new Set<string>();
      const prodLookup = Object.fromEntries(productsRef.current.map((p) => [p.id, p]));
      for (const mp of multiplayerRef.current) {
        if (mp.hideOnlineStatus || mp.socketId === mySocketIdRef.current) continue;
        activeIds.add(mp.socketId);
        const mpOutfitKey = `${mp.avatarId}::${(mp.equippedProductIds || []).join(',')}`;
        let entry = remoteRigs.get(mp.socketId);
        if (!entry || entry.key !== mpOutfitKey) {
          if (entry) scene.remove(entry.rig.root);
          const prof = AVATAR_PROFILES.find((a) => a.id === mp.avatarId) || AVATAR_PROFILES[1];
          const equipped = resolveEquippedProducts(mp.equippedProductIds, prodLookup);
          const newRig = createAvatarRig(prof, equipped, isSoftwareGl);
          newRig.root.position.set(
            entry ? entry.rig.root.position.x : mp.x,
            entry ? entry.rig.root.position.y : mp.y || 0,
            entry ? entry.rig.root.position.z : mp.z,
          );
          scene.add(newRig.root);
          entry = { rig: newRig, key: mpOutfitKey };
          remoteRigs.set(mp.socketId, entry);
        }
        const rig = entry.rig;
        rig.root.position.x = THREE.MathUtils.lerp(rig.root.position.x, mp.x, camLerp);
        rig.root.position.y = THREE.MathUtils.lerp(rig.root.position.y, mp.y || 0, camLerp);
        rig.root.position.z = THREE.MathUtils.lerp(rig.root.position.z, mp.z, camLerp);
        rig.root.rotation.y = mp.rotationY + Math.PI;
        const distToLocalCam = Math.hypot(rig.root.position.x - pState.x, rig.root.position.z - pState.z);
        rig.root.visible = !(!isCinematic && cameraModeRef.current === 'first_person' && distToLocalCam < 0.9);
        animateAvatarRig(rig, mp.animState, now / 1000, dt);
      }
      for (const [sid, entry] of remoteRigs.entries()) {
        if (!activeIds.has(sid)) {
          scene.remove(entry.rig.root);
          remoteRigs.delete(sid);
        }
      }

      // Adaptive 3-level LOD evaluation, frustum culling, streaming & distance-gated cloth physics
      const timeSec = now / 1000;
      lodManager.update({
        camera,
        playerX: pState.x,
        playerY: pState.y,
        playerZ: pState.z,
        selectedObjectId: inspectObjectRef.current?.id ?? null,
        contextualObjectId: nearbyTargetIdRef.current,
        inspectedProductId: inspectActiveRef.current.product?.id ?? null,
        nowMs: now,
      });
      lodManager.stepClothPhysics({
        dt,
        timeSec,
        playerX: pState.x,
        playerY: pState.y,
        playerZ: pState.z,
        playerSpeed: pState.speed,
        isCinematic,
      });

      // Update Isolated 3D Garment Inspection Stage (smooth pull-out + live cloth motion + return on close)
      const insState = inspectActiveRef.current;
      if (insState.open && insState.product) {
        const key = `${insState.product.id}::${insState.colorHex}`;
        if (key !== inspectStageKey) {
          inspectStageKey = key;
          inspectModelHolder.clear();
          inspectModelHolder.add(
            createIsolatedInspectProductMesh(insState.product, insState.colorHex, isSoftwareGl),
          );
          if (hiddenRackHandle && hiddenRackHandle !== pendingPickedRackHandleRef.current) {
            hiddenRackHandle.garmentRoot.visible = true;
            hiddenRackHandle = null;
          }
          if (pendingPickedRackHandleRef.current) {
            hiddenRackHandle = pendingPickedRackHandleRef.current;
            pendingPickedRackHandleRef.current = null;
          } else {
            hiddenRackHandle = lodManager.findRackGarmentHandle(
              insState.product.id,
              pState.x,
              pState.z,
              6.0,
            );
          }
          if (hiddenRackHandle) {
            hiddenRackHandle.garmentRoot.visible = false;
            hiddenRackHandle.swayPivot.getWorldPosition(inspectOriginPos);
            inspectOriginPos.y -= 0.36;
          } else {
            inspectOriginPos.set(pState.x, pState.y + 1.25, pState.z);
          }
          if (inspectProgress < 0.05) inspectProgress = 0.05;
        }
        inspectProgress = Math.min(1, inspectProgress + dt * 3.4);
      } else if (inspectProgress > 0) {
        inspectProgress = Math.max(0, inspectProgress - dt * 3.8);
        if (inspectProgress === 0) {
          inspectionStageGroup.visible = false;
          inspectStageKey = '';
          inspectModelHolder.clear();
          if (hiddenRackHandle) {
            hiddenRackHandle.garmentRoot.visible = true;
            hiddenRackHandle = null;
          }
        }
      }

      if (inspectProgress > 0 && inspectModelHolder.children.length > 0) {
        inspectionStageGroup.visible = true;
        camera.getWorldDirection(forwardVec);
        camRightVec.crossVectors(forwardVec, camera.up).normalize();
        camUpVec.crossVectors(camRightVec, forwardVec).normalize();

        const isDesktopWide = (mount.clientWidth || 1280) >= 820;
        const zoomDist = 1.42 / THREE.MathUtils.clamp(inspectZoomRef.current, 0.75, 1.85);
        const sideOffset = isDesktopWide ? 0.34 : 0.04;
        inspectTargetPos
          .copy(camera.position)
          .addScaledVector(forwardVec, zoomDist)
          .addScaledVector(camRightVec, sideOffset)
          .addScaledVector(camUpVec, -0.04);

        const eased = 1 - Math.pow(1 - inspectProgress, 3);
        inspectionStageGroup.position.lerpVectors(inspectOriginPos, inspectTargetPos, eased);

        if (!inspectDraggingRef.current && insState.open) {
          inspectYawRef.current += dt * 0.24;
        }
        const baseCamYaw = Math.atan2(
          camera.position.x - inspectTargetPos.x,
          camera.position.z - inspectTargetPos.z,
        );
        inspectModelHolder.rotation.y = baseCamYaw + inspectYawRef.current;
        // Subtle gentle cloth breath motion on the isolated piece
        inspectModelHolder.rotation.x = Math.sin(timeSec * 1.9) * 0.024;
        inspectModelHolder.rotation.z = Math.cos(timeSec * 1.45) * 0.018;
      }

      // Throttled HUD & Contextual Line-of-Sight Target Ring (<= 8Hz)
      if (now - lastHudSync > 140) {
        lastHudSync = now;
        emitMoveRef.current(
          pState.x,
          pState.z,
          pState.avatarYaw,
          toNetworkAnimState(pState.animState),
          undefined,
          pState.y,
        );

        const nearestCtx = isCinematic
          ? null
          : findContextualInteractable({
              playerX: pState.x,
              playerY: pState.y,
              playerZ: pState.z,
              yaw: pState.yaw,
              objects: sceneRef.current.objects,
              colliders: collidersRef.current,
            });
        setNearbyTarget((prev) =>
          prev?.object.id === nearestCtx?.object.id && prev?.kind === nearestCtx?.kind
            ? prev
            : nearestCtx
              ? { object: nearestCtx.object, kind: nearestCtx.kind }
              : null,
        );

        if (nearestCtx) {
          const nObj = nearestCtx.object;
          highlightRing.visible = true;
          highlightRing.position.set(nObj.x, nObj.y + 0.03, nObj.z);
          const s =
            nObj.type === 'island'
              ? 3.5
              : nObj.type === 'vitrine'
                ? 1.35
                : nObj.type === 'mirror'
                  ? 1.15
                  : 0.9;
          highlightRing.scale.set(s, s, 1);
        } else {
          highlightRing.visible = false;
        }

        const activeZone = sceneRef.current.zones.find(
          (z) =>
            Math.abs((z.y ?? 0) - pState.y) < 2.2 &&
            Math.abs(pState.x - z.x) <= z.width / 2 &&
            Math.abs(pState.z - z.z) <= z.depth / 2,
        );
        const floorLabel =
          pState.y > 3.65
            ? 'طبقه دوم · بالکن'
            : currentEscStatus.onRamp
              ? 'پله برقی هوشمند'
              : pState.y > 0.3
                ? 'پلکان معماری'
                : 'همکف · آتریوم';

        setEscalatorHud((prev) =>
          prev.active === currentEscStatus.active &&
          prev.direction === currentEscStatus.direction &&
          prev.onRamp === currentEscStatus.onRamp &&
          prev.sensorFloor === currentEscStatus.sensorFloor
            ? prev
            : { ...currentEscStatus },
        );

        setPlayerCoords({
          x: pState.x,
          y: pState.y,
          z: pState.z,
          yawDeg: Math.round((pState.yaw * 180) / Math.PI),
          animState: pState.animState,
          zoneName: activeZone ? activeZone.nameFa : pState.y > 3.65 ? 'گالری طبقه دوم' : 'آتریوم مرکزی نئو-توکیو',
          floorLabel,
        });

        const lodSnapForHud = lodManager.getMetrics();
        setPerfTelemetry({
          fps: measuredFps,
          mirrors: mirrorManager.getActiveMirrorCount(),
          drawCalls: lastRenderCalls,
          triangles: lastRenderTris,
          geometries: lastGeoCount,
          renderMs: Number(lastRenderMs.toFixed(2)),
          lod0: lodSnapForHud.lod0,
          lod1: lodSnapForHud.lod1,
          lod2: lodSnapForHud.lod2,
          culled: lodSnapForHud.culled,
        });
      }

      // Guard and prepare planar Reflectors for this frame, then render full live scene + mirrors
      const cpuUpdateMs = Math.max(0, performance.now() - now);
      mirrorManager.beginFrame(frameCounter++);
      renderer.info.reset();
      const renderStartMs = performance.now();
      renderer.render(scene, camera);
      lastRenderMs = performance.now() - renderStartMs;
      lastRenderCalls = renderer.info.render.calls;
      lastRenderTris = renderer.info.render.triangles;
      lastGeoCount = renderer.info.memory.geometries;
      const lodSnap = lodManager.getMetrics();
      (window as unknown as Record<string, unknown>).__BOUTIQUE_PERF__ = {
        lodMode: forceLod0 ? 'off' : 'adaptive',
        deviceCategory: deviceInfo.category,
        quality: graphicsQuality,
        fps: measuredFps,
        frameTimeMs: Number(avgFrameTimeMs.toFixed(2)),
        cpuFrameMs: Number((cpuUpdateMs + lastRenderMs).toFixed(2)),
        drawCalls: lastRenderCalls,
        triangles: lastRenderTris,
        geometries: lastGeoCount,
        renderMs: Number(lastRenderMs.toFixed(2)),
        mirrors: mirrorManager.getActiveMirrorCount(),
        playerPos: { x: Number(pState.x.toFixed(2)), y: Number(pState.y.toFixed(2)), z: Number(pState.z.toFixed(2)) },
        ...lodSnap,
      };

      if (!firstFrameNotified) {
        firstFrameNotified = true;
        setLoadingStage({ done: true, percent: 100, label: 'آماده' });
      }

      if (isSoftwareGl) {
        scheduleAfterDraw(renderer, stepFrame, (id) => {
          timerId = id;
        });
      } else {
        rafId = window.requestAnimationFrame(stepFrame);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    stepFrame();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointerleave', onPointerLeaveCanvas);
      domEl.removeEventListener('wheel', onWheelCanvas);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      lodManager.disposeAll();
      mirrorManager.disposeAll();
      disposeBoutiqueSharedGeometries();
      disposeGarmentAssetsCache();
      disposeFabricMaterialsCache();
      while (signTextures.length > 0) signTextures.pop()?.dispose();
      highlightRing.geometry.dispose();
      (highlightRing.material as THREE.Material).dispose();
      darkMarbleTex.map.dispose();
      darkMarbleTex.roughnessMap.dispose();
      darkMarbleTex.bumpMap.dispose();
      arch.dispose();
      envTex.dispose();
      walnutTex.dispose();
      renderer.dispose();
    };
  }, [graphicsQuality]);

  if (webglUnsupported) {
    return (
      <div className="mx-auto max-w-2xl my-16 border border-[#141416]/15 bg-white p-8 text-center space-y-4">
        <h2 className="text-xl font-bold">مرورگر شما از شتاب‌دهنده WebGL پشتیبانی نمی‌کند</h2>
        <p className="text-sm text-[#52525B]">
          برای تجربه کامل خرید، می‌توانید بدون هیچ محدودیتی از فروشگاه کلاسیک آرمان استودیو و تمام امکانات سبد خرید و سفارش استفاده کنید.
        </p>
        <button
          type="button"
          onClick={() => navigate('shop')}
          className="bg-[#141416] px-6 py-3 text-sm font-semibold text-white hover:bg-[#9A7B4F]"
        >
          ورود به فروشگاه کلاسیک ۲بعدی
        </button>
      </div>
    );
  }

  const handleJoystickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 2 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 2 ? Math.sin(angle) * clampedDist : 0;
    const normStrafe = maxR > 0 ? kx / maxR : 0;
    const normForward = maxR > 0 ? -ky / maxR : 0;
    virtualJoyRef.current.forward = Math.abs(normForward) < 0.08 ? 0 : normForward;
    virtualJoyRef.current.strafe = Math.abs(normStrafe) < 0.08 ? 0 : normStrafe;
    setJoyKnob({ x: kx, y: ky, active: true });
  };

  const resetJoystick = () => {
    virtualJoyRef.current.forward = 0;
    virtualJoyRef.current.strafe = 0;
    setJoyKnob({ x: 0, y: 0, active: false });
  };

  return (
    <div
      className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full overflow-hidden bg-[#111216]"
      data-testid="boutique-3d-viewport"
      data-state={loadingStage.done ? 'running' : 'loading'}
      data-mode={cinematicMode ? 'cinematic' : 'interactive'}
      data-camera={cameraMode}
      data-anim={playerCoords.animState}
      data-floor={playerCoords.floorLabel}
      data-escalator={
        escalatorHud.active
          ? `${escalatorHud.onRamp ? 'riding' : 'ready'}-${escalatorHud.direction}`
          : 'idle'
      }
      data-yaw={playerCoords.yawDeg}
      data-mirrors={perfTelemetry.mirrors}
      data-fps={perfTelemetry.fps}
      data-drawcalls={perfTelemetry.drawCalls}
      data-triangles={perfTelemetry.triangles}
      data-geometries={perfTelemetry.geometries}
      data-render-ms={perfTelemetry.renderMs}
      data-lod-mode={forceLod0 ? 'off' : 'adaptive'}
      data-lod0={perfTelemetry.lod0}
      data-lod1={perfTelemetry.lod1}
      data-lod2={perfTelemetry.lod2}
      data-culled={perfTelemetry.culled}
    >
      {/* Dedicated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="boutique-3d-canvas"
        className="h-full w-full touch-none cursor-crosshair"
      />

      {/* Staged 3D Engine Loading Overlay */}
      {!loadingStage.done && (
        <div
          data-testid="boutique-3d-loading"
          className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#111216] px-6 text-center text-[#FAF8F5]"
        >
          <div className="w-full max-w-sm space-y-4 border border-[#B58E58]/35 bg-[#16171C] p-6 shadow-2xl">
            <span className="text-[11px] font-semibold tracking-wider text-[#E5B96E]">
              ARMAN ATELIER · NEO-TOKYO 3D
            </span>
            <h2 className="text-base font-bold">{loadingStage.label}</h2>
            <div className="h-1.5 w-full overflow-hidden bg-white/10">
              <div
                className="h-full bg-[#C81E24] transition-all duration-300"
                style={{ width: `${loadingStage.percent}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Top-Right Compact Zone & Floor Badge (Solid rgba, zero backdrop-blur) */}
      <div className="pointer-events-none absolute top-4 right-4 z-20 flex flex-col gap-2 max-w-xs">
        <div className="pointer-events-auto border border-[#B58E58]/35 bg-[#111216]/92 px-4 py-2.5 text-[#FAF8F5] shadow-md">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-bold text-[#E5B96E]">{playerCoords.zoneName}</span>
            <span className="text-[11px] font-semibold text-[#F87171]">
              {playerCoords.floorLabel} · {toPersianDigits(onlineCount)} آنلاین
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[#A1A1AA]">
            {cinematicMode
              ? 'حالت نمایش سینمایی · برای بازگشت به خرید، کلید WASD یا دکمه توقف را بزنید'
              : 'حرکت: WASD · چرخش: Q/E · نما: C · دست: H · انتخاب: F یا کلیک'}
          </p>
        </div>

        {highlightedProductNotice && (
          <div className="pointer-events-auto border border-[#C81E24] bg-[#111216]/95 px-3.5 py-2 text-xs text-[#FAF8F5]">
            <span className="text-[#E5B96E] font-semibold">{highlightedProductNotice.by}</span>{' '}
            پیشنهاد کرد:{' '}
            <button
              type="button"
              onClick={() => {
                const p = productsById[highlightedProductNotice.productId];
                if (p) navigate('product', { productSlug: p.slug });
              }}
              className="underline hover:text-[#E5B96E]"
            >
              {productsById[highlightedProductNotice.productId]?.nameFa || 'مشاهده محصول'}
            </button>
          </div>
        )}
      </div>

      {/* Top-Left Compact Controls Bar */}
      <div className="absolute top-24 sm:top-4 left-4 right-4 sm:right-auto sm:max-w-[calc(100%-21.5rem)] z-20 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setCinematicMode((v) => !v)}
          aria-pressed={cinematicMode}
          className={`flex items-center gap-1 border px-2.5 py-1.5 text-[11px] font-semibold shadow transition-colors ${
            cinematicMode
              ? 'border-[#C81E24] bg-[#C81E24] text-white'
              : 'border-[#B58E58]/50 bg-[#111216]/92 text-[#FAF8F5] hover:border-[#E5B96E]'
          }`}
          aria-label="حالت تور سینمایی بوتیک"
        >
          <Film className="w-3.5 h-3.5 text-[#E5B96E]" />
          <span>{cinematicMode ? 'توقف تور' : 'تور (V)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setCameraMode(cameraMode === 'first_person' ? 'third_person' : 'first_person')}
          className="flex items-center gap-1 border border-[#141416]/20 bg-[#FAF8F5]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="تغییر نمای دوربین"
        >
          <Camera className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>{cameraMode === 'first_person' ? 'اول‌شخص (C)' : 'سوم‌شخص (C)'}</span>
        </button>

        <button
          type="button"
          onClick={triggerMirrorWave}
          className="flex items-center gap-1 border border-[#B58E58]/50 bg-[#111216]/92 px-2.5 py-1.5 text-[11px] font-semibold text-[#FAF8F5] shadow hover:border-[#E5B96E]"
          aria-label="بالا بردن دست جلوی آینه"
        >
          <Hand className="w-3.5 h-3.5 text-[#E5B96E]" />
          <span>دست (H)</span>
        </button>

        <button
          type="button"
          onClick={() => setWardrobeOpen(true)}
          className={`flex items-center gap-1 border px-2.5 py-1.5 text-[11px] font-semibold shadow transition-colors ${
            avatarOutfitList.length > 0
              ? 'border-[#C81E24] bg-[#111216]/95 text-[#FAF8F5]'
              : 'border-[#141416]/20 bg-[#FAF8F5]/95 text-[#141416] hover:border-[#9A7B4F]'
          }`}
          aria-label="لباس‌های تن کاراکتر"
        >
          <Shirt className="w-3.5 h-3.5 text-[#E5B96E]" />
          <span>
            استایل من
            {avatarOutfitList.length > 0 ? ` (${toPersianDigits(avatarOutfitList.length)})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setMapOpen((v) => !v)}
          className="flex items-center gap-1 border border-[#141416]/20 bg-[#FAF8F5]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="نقشه بوتیک"
        >
          <MapIcon className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>نقشه (Tab)</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !audioMuted;
            storeAudio.setMuted(next);
            setAudioMuted(next);
          }}
          className="flex items-center gap-1 border border-[#141416]/20 bg-[#FAF8F5]/95 px-2 py-1.5 text-[11px] font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label={audioMuted ? 'روشن کردن صدای محیط' : 'بی‌صدا کردن صدای محیط'}
        >
          {audioMuted ? <VolumeX className="w-3.5 h-3.5 text-[#C81E24]" /> : <Volume2 className="w-3.5 h-3.5 text-[#9A7B4F]" />}
        </button>

        <button
          type="button"
          onClick={onOpenChat}
          className="flex items-center gap-1 border border-[#141416]/20 bg-[#FAF8F5]/95 px-2 py-1.5 text-[11px] font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="گفتگو و مشتریان"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span className="hidden sm:inline">گفتگو</span>
        </button>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="flex items-center gap-1 border border-[#141416]/20 bg-[#FAF8F5]/95 px-2.5 py-1.5 text-[11px] font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="راهنمای کنترل و مشاهده لباس‌ها"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span className="hidden sm:inline">راهنما</span>
        </button>

        <select
          aria-label="کیفیت گرافیک سه‌بعدی"
          value={graphicsQuality}
          onChange={(e) => setGraphicsQuality(e.target.value as 'low' | 'medium' | 'high')}
          className="border border-[#141416]/20 bg-[#FAF8F5]/95 px-2 py-1.5 text-[11px] font-medium text-[#141416]"
        >
          <option value="low">کیفیت پایه</option>
          <option value="medium">کیفیت متعادل</option>
          <option value="high">کیفیت بالا</option>
        </select>

        <button
          type="button"
          onClick={() => navigate('shop')}
          className="flex items-center gap-1 bg-[#141416] px-2.5 py-1.5 text-[11px] font-semibold text-[#FAF8F5] shadow hover:bg-[#9A7B4F]"
        >
          <Compass className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">فروشگاه کلاسیک</span>
          <span className="sm:hidden">فروشگاه</span>
        </button>
      </div>

      {/* Smart Escalator Activation Banner */}
      {escalatorHud.active && !inspectObject && !activeMirrorInspect && !cinematicMode && (
        <div
          data-testid="escalator-status-banner"
          className={`absolute left-1/2 -translate-x-1/2 z-20 border border-[#E5B96E] bg-[#111216]/95 px-4 py-2 text-xs font-semibold text-[#FAF8F5] shadow-lg ${
            nearbyTarget ? 'bottom-20' : 'bottom-6'
          }`}
        >
          {escalatorHud.onRamp
            ? escalatorHud.direction === 'up'
              ? 'پله برقی هوشمند فعال · در حال انتقال خودکار به طبقه دوم...'
              : 'پله برقی هوشمند فعال · در حال انتقال خودکار به همکف...'
            : escalatorHud.sensorFloor === 'ground'
              ? 'پله برقی هوشمند فعال شد — برای صعود به طبقه دوم جلو بروید'
              : 'پله برقی هوشمند فعال شد — برای بازگشت به همکف جلو بروید'}
        </div>
      )}

      {/* Bottom Center Contextual Proximity Prompt (Products OR Fitting Room Mirrors) */}
      {nearbyTarget && !inspectObject && !activeMirrorInspect && !cinematicMode && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            data-testid="contextual-interact-btn"
            onClick={() => {
              if (nearbyTarget.kind === 'mirror') {
                focusShopperAtMirror(nearbyTarget.object);
              } else {
                storeAudio.playInteractClick();
                setInspectObject(nearbyTarget.object);
              }
            }}
            className="flex items-center gap-2.5 border border-[#E5B96E] bg-[#111216]/95 px-5 py-3 text-xs sm:text-sm font-semibold text-[#FAF8F5] shadow-xl hover:bg-[#9A7B4F]"
          >
            <Eye className="w-4 h-4 text-[#E5B96E]" />
            <span>
              {nearbyTarget.kind === 'mirror'
                ? `ورود به «${nearbyTarget.object.labelFa}» (کلید F)`
                : `مشاهده «${nearbyTarget.object.labelFa}» (کلید F)`}
            </span>
          </button>
        </div>
      )}

      {/* Virtual Fitting Room / Real-Time Mirror Studio Drawer (Keeps central mirror & top HUD unobstructed!) */}
      {activeMirrorInspect && (
        <div
          data-testid="fitting-mirror-panel"
          className="absolute top-16 bottom-4 left-4 z-30 flex w-80 max-w-[calc(100vw-2rem)] flex-col border border-[#B58E58]/50 bg-[#141519]/95 text-[#FAF8F5] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <span className="text-[10px] font-semibold text-[#E5B96E]">اتاق پرو آینه‌ای بلادرنگ</span>
              <h3 className="text-sm font-bold">{activeMirrorInspect.labelFa}</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                fittingSpinOffsetRef.current = 0;
                setActiveMirrorInspect(null);
              }}
              className="p-1 text-[#A1A1AA] hover:text-white"
              aria-label="خروج از حالت آینه"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={triggerMirrorWave}
                className="flex items-center justify-center gap-1.5 bg-[#C81E24] py-2 text-xs font-bold text-white hover:bg-[#991B1B]"
              >
                <Hand className="w-3.5 h-3.5" />
                <span>بالا بردن دست (H)</span>
              </button>
              <button
                type="button"
                onClick={() => setCameraMode(cameraMode === 'first_person' ? 'third_person' : 'first_person')}
                className="flex items-center justify-center gap-1.5 border border-white/20 bg-white/5 py-2 text-xs font-semibold hover:border-[#E5B96E]"
              >
                <Camera className="w-3.5 h-3.5 text-[#E5B96E]" />
                <span>{cameraMode === 'first_person' ? 'نمای اول‌شخص' : 'نمای سوم‌شخص'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  fittingSpinOffsetRef.current += Math.PI / 4;
                }}
                className="flex items-center justify-center gap-1.5 border border-white/15 bg-white/5 py-2 text-xs hover:border-[#E5B96E]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>چرخش ۴۵° چپ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  fittingSpinOffsetRef.current -= Math.PI / 4;
                }}
                className="flex items-center justify-center gap-1.5 border border-white/15 bg-white/5 py-2 text-xs hover:border-[#E5B96E]"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>چرخش ۴۵° راست</span>
              </button>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#E5B96E]">تغییر سریع استایل جلوی آینه:</span>
                {avatarOutfitList.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllAvatarOutfit}
                    className="text-[11px] text-[#F87171] hover:underline"
                  >
                    بازنشانی استایل
                  </button>
                )}
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto pl-1">
                {products
                  .filter((p) => p.published && p.garment3d.slot !== 'accessory')
                  .slice(0, 8)
                  .map((prod) => {
                    const isEquipped = avatarOutfitList.some((ep) => ep.id === prod.id);
                    return (
                      <div
                        key={prod.id}
                        className={`flex items-center justify-between gap-2 border p-2 ${
                          isEquipped
                            ? 'border-[#C81E24] bg-[#C81E24]/15'
                            : 'border-white/10 bg-[#1D1E24]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ProductGarmentImage
                            product={prod}
                            colorHex={prod.garment3d.baseColorHex}
                            className="h-10 w-10 shrink-0 bg-[#EFEAE2] object-contain"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">{prod.nameFa}</p>
                            <p className="text-[10px] text-[#E5B96E]">
                              {formatToman(calculateDiscountedUnitPrice(prod.priceToman, prod.discountPercent))}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              equipOnAvatar(prod, prod.garment3d.baseColorHex);
                              storeAudio.playInteractClick();
                            }}
                            className="bg-[#9A7B4F] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#C81E24]"
                          >
                            {isEquipped ? 'پوشیده' : 'پرو'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              addToCart(prod, prod.sizes[0] || 'L', prod.colors[0]?.id || 'default', 1);
                              setCartDrawerOpen(true);
                            }}
                            aria-label={`افزودن ${prod.nameFa} به سبد خرید`}
                            className="border border-white/20 p-1.5 text-white hover:border-[#E5B96E]"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Smooth Circular Virtual Touch Joystick + Reset (Bottom Right — Visible on Touch & Accessible Mobile Viewports) */}
      <div className="absolute bottom-4 right-4 z-20 flex items-end gap-2">
        <div
          data-testid="mobile-joystick"
          role="application"
          aria-label="جواستیک حرکت لمسی"
          onPointerDown={(e) => {
            if (cinematicMode) setCinematicMode(false);
            if (activeMirrorInspect) setActiveMirrorInspect(null);
            e.currentTarget.setPointerCapture?.(e.pointerId);
            handleJoystickMove(e);
          }}
          onPointerMove={(e) => {
            if (joyKnob.active || e.buttons > 0) handleJoystickMove(e);
          }}
          onPointerUp={resetJoystick}
          onPointerCancel={resetJoystick}
          className="relative h-24 w-24 touch-none select-none rounded-full border border-[#B58E58]/50 bg-[#111216]/88 shadow-xl"
        >
          <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] text-[#E5B96E]">▲</span>
          <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] text-[#E5B96E]">▼</span>
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[9px] text-[#E5B96E]">◀</span>
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-[#E5B96E]">▶</span>
          <div
            style={{ transform: `translate(calc(-50% + ${joyKnob.x}px), calc(-50% + ${joyKnob.y}px))` }}
            className="pointer-events-none absolute left-1/2 top-1/2 h-9 w-9 rounded-full border border-[#E5B96E] bg-[#C81E24] shadow"
          />
        </div>
        <button
          type="button"
          aria-label="بازگشت به ورودی بوتیک"
          onClick={() => {
            setCinematicMode(false);
            setActiveMirrorInspect(null);
            snapCameraNextFrameRef.current = true;
            playerStateRef.current = createInitialLocomotionState(
              activeScene.entryPoint.x,
              0,
              activeScene.entryPoint.z,
              activeScene.entryPoint.yaw,
            );
          }}
          className="h-9 w-9 flex items-center justify-center border border-white/20 bg-[#111216]/90 text-white hover:border-[#E5B96E]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Store Mini-Map Modal Overlay (Ground & Upper Mezzanine Teleport + Fitting Room) */}
      {mapOpen && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4" role="dialog" aria-label="نقشه راهنمای بوتیک">
          <div className="w-full max-w-lg border border-[#B58E58]/35 bg-[#15161A] p-5 text-[#FAF8F5] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-base font-bold">نقشه دوطبقه بوتیک نئو-توکیو</h3>
              <button type="button" onClick={() => setMapOpen(false)} aria-label="بستن نقشه">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {activeScene.zones.map((z) => {
                const targetY = z.y ?? 0;
                const safeX =
                  z.id === 'zone-upper-vip-right'
                    ? 11.8
                    : z.id === 'zone-upper-atelier-left'
                      ? -10.8
                      : z.id === 'zone-fitting-room'
                        ? -11.95
                        : z.x;
                const safeZ =
                  z.id === 'zone-mezzanine'
                    ? -10.6
                    : z.id === 'zone-upper-vip-right'
                      ? 0.5
                      : z.id === 'zone-upper-atelier-left'
                        ? 0.2
                        : z.id === 'zone-escalator'
                          ? -0.35
                          : z.id === 'zone-island'
                            ? 3.95
                            : z.id === 'zone-fitting-room'
                              ? 9.6
                              : Math.min(z.z + 2.2, activeScene.bounds.maxZ - 1);
                return (
                  <button
                    key={z.id}
                    type="button"
                    data-testid={`map-teleport-${z.id}`}
                    onClick={() => {
                      setCinematicMode(false);
                      setActiveMirrorInspect(null);
                      const nextYaw =
                        z.id === 'zone-fitting-room'
                          ? Math.PI / 2
                          : z.id === 'zone-escalator' || z.id === 'zone-mezzanine'
                            ? 0
                            : z.id === 'zone-upper-vip-right' || z.id === 'zone-upper-atelier-left'
                              ? Math.PI
                              : playerStateRef.current.yaw;
                      snapCameraNextFrameRef.current = true;
                      playerStateRef.current = {
                        ...createInitialLocomotionState(safeX, targetY, safeZ, nextYaw),
                        pitch: z.id === 'zone-fitting-room' ? -0.04 : 0.06,
                      };
                      setMapOpen(false);
                      storeAudio.playInteractClick();
                      pushToast('انتقال سریع', `شما به بخش «${z.nameFa}» منتقل شدید.`, 'info');
                    }}
                    className="border border-white/15 bg-[#1D1E24] p-3 text-right hover:border-[#E5B96E] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold">{z.nameFa}</p>
                      <span className="text-[10px] text-[#E5B96E]">
                        {targetY > 2 ? 'طبقه ۲' : 'همکف'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] mt-0.5">کلیک برای انتقال مستقیم</p>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-[#A1A1AA] pt-2 border-t border-white/10">
              <span>موقعیت فعلی: {playerCoords.zoneName} ({playerCoords.floorLabel})</span>
              <button
                type="button"
                onClick={() => {
                  setMapOpen(false);
                  navigate('group');
                }}
                className="flex items-center gap-1 font-semibold text-[#E5B96E]"
              >
                <Users className="w-3.5 h-3.5" />
                <span>خرید گروهی</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive 3D Isolated Inspection Controls (Right Open Side of Viewport) */}
      {inspectObject && activeInspectedProduct && (
        <div
          className="pointer-events-auto absolute bottom-20 left-1/2 md:left-auto md:right-8 md:-translate-x-0 -translate-x-1/2 z-30 flex items-center gap-1.5 border border-[#B58E58]/45 bg-[#111216]/94 px-3 py-2 text-xs text-[#FAF8F5] shadow-2xl"
          data-testid="garment-3d-inspect-controls"
        >
          <span className="hidden sm:inline text-[11px] text-[#E5B96E] pl-2 border-l border-white/15">
            درگ برای چرخش ۳۶۰° · اسکرول بزرگنمایی
          </span>
          <button
            type="button"
            aria-label="چرخش چپ محصول سه‌بعدی"
            onClick={() => {
              inspectYawRef.current -= 0.65;
            }}
            className="border border-white/15 p-1.5 hover:border-[#E5B96E]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="بازنشانی نمای محصول"
            onClick={() => {
              inspectYawRef.current = 0;
              inspectZoomRef.current = 1.0;
            }}
            className="border border-white/15 px-2 py-1 text-[11px] hover:border-[#E5B96E]"
          >
            نمای روبرو
          </button>
          <button
            type="button"
            aria-label="چرخش راست محصول سه‌بعدی"
            onClick={() => {
              inspectYawRef.current += 0.65;
            }}
            className="border border-white/15 p-1.5 hover:border-[#E5B96E]"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="بزرگنمایی محصول"
            onClick={() => {
              inspectZoomRef.current = Math.min(1.85, inspectZoomRef.current + 0.18);
            }}
            className="border border-white/15 p-1.5 hover:border-[#E5B96E]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="کوچکنمایی محصول"
            onClick={() => {
              inspectZoomRef.current = Math.max(0.75, inspectZoomRef.current - 0.18);
            }}
            className="border border-white/15 p-1.5 hover:border-[#E5B96E]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Product Quick-Inspect Drawer */}
      {inspectObject && (
        <div
          className="absolute inset-y-0 left-0 z-30 flex w-full max-w-md flex-col border-r border-[#141416]/15 bg-[#FAF8F5] text-[#141416] shadow-2xl"
          data-testid="product-inspect-drawer"
        >
          <div className="flex items-center justify-between border-b border-[#141416]/10 bg-[#111216] px-5 py-4 text-[#FAF8F5]">
            <div>
              <span className="text-[11px] text-[#E5B96E]">بازرسی ایزوله سه‌بعدی محصول</span>
              <h3 className="text-sm font-bold">{inspectObject.labelFa}</h3>
            </div>
            <button
              type="button"
              onClick={() => setInspectObject(null)}
              className="p-1 text-[#A1A1AA] hover:text-white"
              aria-label="بستن پنل محصول"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {inspectObject.productIds.length > 1 && (
              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#52525B]">محصولات این استند:</span>
                <div className="flex flex-wrap gap-1.5">
                  {inspectObject.productIds.map((pid) => {
                    const p = productsById[pid];
                    if (!p) return null;
                    const active = activeInspectedProduct?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedProductId(p.id);
                          setSelectedSize(p.sizes[0] || 'L');
                          setSelectedColorId(p.colors[0]?.id || 'default');
                          inspectYawRef.current = 0;
                        }}
                        className={`px-3 py-1.5 text-xs font-medium border ${
                          active
                            ? 'border-[#C81E24] bg-[#141416] text-white'
                            : 'border-[#141416]/15 bg-white text-[#141416]'
                        }`}
                      >
                        {p.nameFa}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeInspectedProduct ? (
              (() => {
                const stockInfo = getProductVariantStock(
                  activeInspectedProduct,
                  selectedSize,
                  selectedColorId,
                );
                return (
                  <>
                    <ProductGarmentImage
                      product={activeInspectedProduct}
                      colorHex={activeInspectColorHex}
                      alt={activeInspectedProduct.nameFa}
                      className="h-52 w-full object-contain bg-[#EFEAE2]"
                    />
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-[#71717A]">
                        <span>{activeInspectedProduct.brandName}</span>
                        <span className="font-latin">{activeInspectedProduct.sku}</span>
                      </div>
                      <h4 className="text-lg font-bold">{activeInspectedProduct.nameFa}</h4>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <p className="text-base font-bold text-[#9A7B4F] tabular-nums">
                          {formatToman(
                            calculateDiscountedUnitPrice(
                              activeInspectedProduct.priceToman,
                              activeInspectedProduct.discountPercent,
                            ),
                          )}
                        </p>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold ${
                            stockInfo.inStock
                              ? 'bg-[#ECFDF5] text-[#065F46]'
                              : 'bg-[#FEF2F2] text-[#991B1B]'
                          }`}
                        >
                          {stockInfo.inStock
                            ? `موجود (${toPersianDigits(stockInfo.variantStock)} عدد این سایز · کل ${toPersianDigits(stockInfo.totalStock)})`
                            : 'ناموجود'}
                        </span>
                      </div>
                      <p className="text-xs text-[#71717A]">جنس پارچه: {activeInspectedProduct.fabricFa}</p>
                      <p className="text-xs leading-relaxed text-[#52525B] pt-1">
                        {activeInspectedProduct.descriptionFa}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-semibold">انتخاب رنگ:</span>
                      <div className="flex flex-wrap gap-2">
                        {activeInspectedProduct.colors.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedColorId(c.id)}
                            className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs ${
                              selectedColorId === c.id ? 'border-[#141416] bg-white font-semibold' : 'border-[#141416]/15'
                            }`}
                          >
                            <span className="h-3.5 w-3.5 rounded-full border border-black/20" style={{ backgroundColor: c.hex }} />
                            <span>{c.nameFa}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-semibold">انتخاب سایز:</span>
                      <div className="flex flex-wrap gap-2">
                        {activeInspectedProduct.sizes.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setSelectedSize(sz)}
                            className={`min-w-[44px] border px-3 py-1.5 text-xs font-semibold ${
                              selectedSize === sz
                                ? 'border-[#141416] bg-[#141416] text-white'
                                : 'border-[#141416]/15 bg-white'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          equipOnAvatar(activeInspectedProduct, activeInspectColorHex);
                          setInspectObject(null);
                        }}
                        className="flex w-full items-center justify-center gap-2 bg-[#C81E24] py-3 text-sm font-bold text-white hover:bg-[#991B1B] transition-colors"
                      >
                        <Shirt className="w-4 h-4" />
                        <span>پوشیدن روی کاراکتر من</span>
                      </button>

                      <button
                        type="button"
                        disabled={!stockInfo.inStock}
                        onClick={() => {
                          addToCart(activeInspectedProduct, selectedSize, selectedColorId, 1);
                          setCartDrawerOpen(true);
                        }}
                        className="flex w-full items-center justify-center gap-2 bg-[#141416] py-3 text-sm font-semibold text-white hover:bg-[#9A7B4F] disabled:opacity-50 transition-colors"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>{stockInfo.inStock ? 'افزودن به سبد خرید' : 'اتمام موجودی'}</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => equipOnMannequin(activeInspectedProduct)}
                          className="flex items-center justify-center gap-1.5 border border-[#141416]/20 bg-white py-2.5 text-xs font-semibold hover:border-[#9A7B4F]"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#9A7B4F]" />
                          <span>نمایش روی مانکن</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            recommendProductInRoom(activeInspectedProduct);
                            pushToast('ارسال شد', 'این محصول به دوستان حاضر در سالن پیشنهاد شد.', 'success');
                          }}
                          className="flex items-center justify-center gap-1.5 border border-[#141416]/20 bg-white py-2.5 text-xs font-semibold hover:border-[#9A7B4F]"
                        >
                          <Share2 className="w-3.5 h-3.5 text-[#9A7B4F]" />
                          <span>پیشنهاد به دوستان</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('product', { productSlug: activeInspectedProduct.slug })}
                        className="w-full text-center text-xs font-medium text-[#52525B] underline pt-1 hover:text-[#141416]"
                      >
                        مشاهده صفحه کامل محصول و دیدگاه‌ها
                      </button>
                    </div>
                  </>
                );
              })()
            ) : (
              <p className="text-sm text-[#52525B]">محصولی به این ویترین اختصاص داده نشده است.</p>
            )}
          </div>
        </div>
      )}

      {/* Character Wardrobe Modal */}
      {wardrobeOpen && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="لباس‌های پوشیده شده توسط کاراکتر"
        >
          <div className="w-full max-w-md border border-[#B58E58]/40 bg-[#15161A] p-5 text-[#FAF8F5] shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Shirt className="w-5 h-5 text-[#E5B96E]" />
                <h3 className="text-base font-bold">استایل و لباس‌های کاراکتر شما</h3>
              </div>
              <button type="button" onClick={() => setWardrobeOpen(false)} aria-label="بستن استایل من">
                <X className="w-5 h-5" />
              </button>
            </div>

            {avatarOutfitList.length === 0 ? (
              <div className="py-6 text-center space-y-2 text-xs text-[#A1A1AA]">
                <p>هنوز لباسی از بوتیک روی کاراکتر خود نپوشیده‌اید.</p>
                <p>روی هر مانکن یا رگال کلیک کنید و دکمه «پوشیدن روی کاراکتر من» را بزنید.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(['outerwear', 'top', 'bottom', 'footwear'] as OutfitSlot[]).map((slot) => {
                  const prod = avatarOutfit[slot];
                  if (!prod) return null;
                  const slotNameFa: Record<OutfitSlot, string> = {
                    outerwear: 'رویه / کت / هاوری',
                    top: 'تیشرت / هودی / پیراهن',
                    bottom: 'شلوار / کارگو',
                    footwear: 'کفش و بوت',
                  };
                  return (
                    <div
                      key={slot}
                      className="flex items-center justify-between gap-3 border border-white/10 bg-[#1D1E24] p-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ProductGarmentImage
                          product={prod}
                          colorHex={prod.garment3d.baseColorHex}
                          className="h-12 w-12 object-contain bg-[#EFEAE2] shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[10px] text-[#E5B96E] block">{slotNameFa[slot]}</span>
                          <p className="text-xs font-bold truncate">{prod.nameFa}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => clearAvatarSlot(slot)}
                        aria-label={`درآوردن ${prod.nameFa}`}
                        className="p-1.5 text-[#A1A1AA] hover:text-[#F87171]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setCameraMode('third_person');
                  setWardrobeOpen(false);
                }}
                className="bg-[#9A7B4F] py-2.5 text-xs font-bold text-white hover:bg-[#7E633D]"
              >
                مشاهده کاراکتر (سوم‌شخص)
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAllAvatarOutfit();
                }}
                disabled={avatarOutfitList.length === 0}
                className="border border-white/20 py-2.5 text-xs font-semibold text-[#FAF8F5] hover:border-[#F87171] disabled:opacity-40"
              >
                بازنشانی استایل پیش‌فرض
              </button>
            </div>
          </div>
        </div>
      )}

      <BoutiqueGuideModal open={guideOpen} onClose={handleCloseGuide} />
    </div>
  );
};
