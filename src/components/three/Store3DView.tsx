import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Compass,
  Eye,
  Film,
  HelpCircle,
  Lock,
  Map as MapIcon,
  MessageSquare,
  Mouse,
  RotateCcw,
  Share2,
  Shirt,
  ShoppingBag,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AVATAR_PROFILES } from '../../data/seedCatalog';
import { useStore } from '../../store/StoreContext';
import type { Product, StoreSceneObject } from '../../types/domain';
import {
  NEO_TOKYO_STAIRS,
  NEO_TOKYO_UPPER_ZONES,
  findNearestInteractable,
  resolvePlayerMovement3D,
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
import { resolveEquippedProducts, type OutfitSlot } from '../../utils/outfit';
import { formatToman, toPersianDigits } from '../../utils/persian';
import {
  animateAvatarRig,
  createAvatarRig,
  createHighlightRingMesh,
  createStoreObjectMesh,
  type AvatarRigRefs,
} from '../../three/boutiqueModels';
import { createCinematicCamera } from '../../three/cinematicCamera';
import { createDarkMarbleTexture, createWalnutTexture, createZoneSignTexture } from '../../three/proceduralTextures';
import { applyStudioEnvironment, detectSoftwareWebGL, scheduleAfterDraw } from '../../three/softwareGl';
import { buildNeoTokyoStoreArchitecture } from '../../three/storeArchitecture';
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
  const [inspectObject, setInspectObject] = useState<StoreSceneObject | null>(null);
  const [nearbyObject, setNearbyObject] = useState<StoreSceneObject | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [wardrobeOpen, setWardrobeOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [mouseLookEnabled, setMouseLookEnabled] = useState(true);
  const [cinematicMode, setCinematicMode] = useState(false);
  const [isPointerLocked, setIsPointerLocked] = useState(false);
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
    zoneName: string;
    floorLabel: string;
  }>({
    x: activeScene.entryPoint.x,
    y: 0,
    z: activeScene.entryPoint.z,
    yawDeg: Math.round((activeScene.entryPoint.yaw * 180) / Math.PI),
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
  const mouseLookEnabledRef = useRef(mouseLookEnabled);
  mouseLookEnabledRef.current = mouseLookEnabled;
  const cinematicModeRef = useRef(cinematicMode);
  cinematicModeRef.current = cinematicMode;
  const setCinematicModeRef = useRef(setCinematicMode);
  setCinematicModeRef.current = setCinematicMode;
  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = Boolean(!hasEntered3D || guideOpen || inspectObject || mapOpen || wardrobeOpen);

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

  // Player spatial state ref (supports two-story elevation y)
  const playerStateRef = useRef({
    x: activeScene.entryPoint.x,
    y: 0,
    z: activeScene.entryPoint.z,
    yaw: activeScene.entryPoint.yaw,
    pitch: 0.08,
    animState: 'idle' as 'idle' | 'walk' | 'run' | 'inspect',
  });

  const virtualJoyRef = useRef<{ forward: number; strafe: number }>({ forward: 0, strafe: 0 });
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const interactableMeshesRef = useRef<THREE.Object3D[]>([]);
  const collidersRef = useRef<ColliderBox[]>([]);

  const productsById = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products],
  );

  useEffect(() => {
    if (!inspectObject) return;
    const firstProd = inspectObject.productIds.map((id) => productsById[id]).find(Boolean);
    if (firstProd) {
      setSelectedProductId(firstProd.id);
      setSelectedSize(firstProd.sizes[0] || 'L');
      setSelectedColorId(firstProd.colors[0]?.id || 'default');
    }
  }, [inspectObject, productsById]);

  const activeInspectedProduct: Product | undefined =
    productsById[selectedProductId] ||
    inspectObject?.productIds.map((id) => productsById[id]).find(Boolean);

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
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = applyStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      62,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.1,
      110,
    );
    camera.position.set(playerStateRef.current.x, 1.75, playerStateRef.current.z);
    camera.lookAt(0, 2.2, -2);

    const lightingRefs = createStoreLighting(
      scene,
      renderer,
      sceneRef.current.lightingPreset || 'neo_tokyo_atrium',
      isSoftwareGl,
    );

    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    const walnutTex = createWalnutTexture(maxAniso);
    const darkMarbleTex = createDarkMarbleTexture(maxAniso, 2);

    // Neo-Tokyo Two-Story Architecture Shell (Nero Marquina Marble, Walnut Slats, Glass Mezzanine, Staircase, Momiji Maple, Artworks)
    const arch = buildNeoTokyoStoreArchitecture(
      maxAniso,
      isSoftwareGl,
      sceneRef.current.artworkPanels,
    );
    scene.add(arch.shellGroup);

    const highlightRing = createHighlightRingMesh();
    scene.add(highlightRing);

    const dynamicGroup = new THREE.Group();
    dynamicGroupRef.current = dynamicGroup;
    scene.add(dynamicGroup);

    const signTextures: THREE.Texture[] = [];
    const buildDynamicScene = () => {
      dynamicGroup.clear();
      while (signTextures.length > 0) signTextures.pop()?.dispose();
      interactableMeshesRef.current = [];

      const colliders: ColliderBox[] = [...arch.staticColliders];
      const prodMap = Object.fromEntries(productsRef.current.map((p) => [p.id, p]));
      const curScene = sceneRef.current;

      lightingRefs.applyPreset(curScene.lightingPreset || 'neo_tokyo_atrium');
      arch.rebuildArtworks(curScene.artworkPanels);

      // Sleek zone markers placed above ground/mezzanine aisles
      for (const z of curScene.zones) {
        if (z.id === 'zone-island') continue;
        const signTex = createZoneSignTexture(z.nameFa, z.accentHex);
        signTextures.push(signTex);
        const signMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 0.72),
          new THREE.MeshStandardMaterial({ map: signTex, side: THREE.DoubleSide, roughness: 0.35 }),
        );
        signMesh.position.set(z.x, (z.y ?? 0) + 3.45, z.z);
        dynamicGroup.add(signMesh);
      }

      for (const obj of curScene.objects) {
        const mesh = createStoreObjectMesh(obj, prodMap, walnutTex, isSoftwareGl, darkMarbleTex);
        dynamicGroup.add(mesh);
        if (obj.productIds.length > 0) {
          interactableMeshesRef.current.push(mesh);
        }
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

    buildDynamicScene();

    // Local Player Avatar (visible in Third Person, wearing equipped garments)
    let localAvatarId = avatarIdRef.current;
    let localOutfitKey = avatarOutfitKeyRef.current;
    let localAvatarProfile =
      AVATAR_PROFILES.find((a) => a.id === localAvatarId) || AVATAR_PROFILES[0];
    let localRig = createAvatarRig(localAvatarProfile, avatarOutfitRef.current);
    localRig.root.visible = cameraModeRef.current === 'third_person';
    scene.add(localRig.root);

    const remoteRigs = new Map<string, { rig: AvatarRigRefs; key: string }>();
    const cinematicCam = createCinematicCamera();

    const keysPressed = new Set<string>();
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
        cinematicModeRef.current &&
        ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
      ) {
        setCinematicModeRef.current(false);
      }

      if (e.code === 'KeyC') {
        setCameraModeRef.current(
          cameraModeRef.current === 'first_person' ? 'third_person' : 'first_person',
        );
      } else if (e.code === 'KeyV') {
        setCinematicModeRef.current((v) => !v);
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setMapOpen((v) => !v);
      } else if (e.code === 'KeyE') {
        const nearest = findNearestInteractable(
          playerStateRef.current.x,
          playerStateRef.current.z,
          sceneRef.current.objects.filter((o) => o.productIds.length > 0),
          4.2,
          playerStateRef.current.y,
        );
        if (nearest) {
          playerStateRef.current.animState = 'inspect';
          setInspectObject(nearest);
        }
      } else if (e.code === 'Escape') {
        setInspectObject(null);
        setMapOpen(false);
        setWardrobeOpen(false);
        setGuideOpen(false);
        if (cinematicModeRef.current) setCinematicModeRef.current(false);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.code);
    };

    const domEl = renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (overlayOpenRef.current) return;
      isDragging = true;
      dragDistance = 0;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      lastHoverX = e.clientX;
      lastHoverY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (overlayOpenRef.current || cinematicModeRef.current) {
        lastHoverX = null;
        lastHoverY = null;
        return;
      }

      if (document.pointerLockElement === domEl) {
        const dx = e.movementX || 0;
        const dy = e.movementY || 0;
        playerStateRef.current.yaw -= dx * 0.0028;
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

        playerStateRef.current.yaw -= dx * 0.0045;
        playerStateRef.current.pitch = THREE.MathUtils.clamp(
          playerStateRef.current.pitch - dy * 0.0035,
          -0.62,
          0.62,
        );
        return;
      }

      if (mouseLookEnabledRef.current && e.pointerType !== 'touch' && e.target === domEl) {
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
          playerStateRef.current.yaw -= dx * 0.0034;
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
    };

    const onPointerUp = (e: PointerEvent) => {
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
        const hits = raycaster.intersectObjects(interactableMeshesRef.current, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && !curr.userData?.sceneObject) {
            curr = curr.parent;
          }
          if (curr?.userData?.sceneObject) {
            if (document.pointerLockElement === domEl) {
              document.exitPointerLock?.();
            }
            if (cinematicModeRef.current) setCinematicModeRef.current(false);
            playerStateRef.current.animState = 'inspect';
            setInspectObject(curr.userData.sceneObject as StoreSceneObject);
          }
        }
      }
    };

    const onPointerLockChange = () => {
      setIsPointerLocked(document.pointerLockElement === domEl);
      lastHoverX = null;
      lastHoverY = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointerleave', onPointerLeaveCanvas);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 1280;
      const h = mount.clientHeight || 720;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.render(scene, camera);
    };
    window.addEventListener('resize', onResize);

    // Pre-allocated scratch vectors for zero GC render loop
    const forwardVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let lastSceneKey = sceneRef.current.id + sceneRef.current.updatedAt + sceneRef.current.lightingPreset;
    let lastHudSync = 0;
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let prevTime = performance.now();

    const stepFrame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.008, (now - prevTime) / 1000));
      prevTime = now;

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
        localRig = createAvatarRig(localAvatarProfile, avatarOutfitRef.current);
        scene.add(localRig.root);
      }

      const isCinematic = cinematicModeRef.current;
      if (isCinematic && !prevCinematic) {
        cinematicStartSec = now / 1000;
      }
      prevCinematic = isCinematic;

      const yaw = playerStateRef.current.yaw;
      forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      rightVec.set(Math.cos(yaw), 0, -Math.sin(yaw));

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

        if (keysPressed.has('KeyQ')) playerStateRef.current.yaw += 1.8 * dt;
        if (keysPressed.has('KeyZ')) playerStateRef.current.yaw -= 1.8 * dt;

        const isRunning = keysPressed.has('ShiftLeft') || keysPressed.has('ShiftRight');
        const speed = isRunning ? 6.6 : 4.1;

        const yawNow = playerStateRef.current.yaw;
        forwardVec.set(-Math.sin(yawNow), 0, -Math.cos(yawNow));
        rightVec.set(Math.cos(yawNow), 0, -Math.sin(yawNow));

        const moveLen = Math.hypot(moveForward, moveStrafe);
        let dx = 0;
        let dz = 0;
        if (moveLen > 0.01) {
          const normF = moveForward / moveLen;
          const normS = moveStrafe / moveLen;
          dx = (forwardVec.x * normF + rightVec.x * normS) * speed * dt;
          dz = (forwardVec.z * normF + rightVec.z * normS) * speed * dt;
          playerStateRef.current.animState = isRunning ? 'run' : 'walk';
        } else if (playerStateRef.current.animState !== 'inspect') {
          playerStateRef.current.animState = 'idle';
        }

        if (currentEscStatus.active && currentEscStatus.onRamp) {
          const escDelta = computeEscalatorRideDelta(
            currentEscStatus,
            dt,
            DEFAULT_NEO_TOKYO_ESCALATOR,
          );
          dx += escDelta.dx;
          dz += escDelta.dz;
        }

        if (dx !== 0 || dz !== 0) {
          const resolved = resolvePlayerMovement3D({
            x: playerStateRef.current.x,
            y: playerStateRef.current.y,
            z: playerStateRef.current.z,
            dx,
            dz,
            playerRadius: 0.45,
            bounds: sceneRef.current.bounds,
            colliders: collidersRef.current,
            stairs: NEO_TOKYO_STAIRS,
            upperZones: NEO_TOKYO_UPPER_ZONES,
          });
          playerStateRef.current.x = resolved.x;
          playerStateRef.current.y = resolved.y;
          playerStateRef.current.z = resolved.z;
          if (playerStateRef.current.animState === 'inspect') {
            playerStateRef.current.animState = 'walk';
          }
        }
      } else {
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
      localRig.root.visible = !isCinematic && cameraModeRef.current === 'third_person';
      localRig.root.position.set(pState.x, pState.y, pState.z);
      localRig.root.rotation.y = pState.yaw + Math.PI;
      animateAvatarRig(localRig, pState.animState, now / 1000, dt);

      const camLerp = 1 - Math.exp(-12 * dt);
      if (isCinematic) {
        cinematicCam.sample(now / 1000 - cinematicStartSec, desiredCamPos, lookTarget);
        camera.position.lerp(desiredCamPos, Math.min(1, camLerp * 0.65));
        camera.lookAt(lookTarget);
      } else if (cameraModeRef.current === 'first_person') {
        desiredCamPos.set(pState.x, pState.y + 1.68, pState.z);
        camera.position.lerp(desiredCamPos, camLerp);
        lookTarget.set(
          pState.x + forwardVec.x * 6,
          pState.y + 1.68 + Math.sin(pState.pitch) * 5,
          pState.z + forwardVec.z * 6,
        );
        camera.lookAt(lookTarget);
      } else {
        const camBack = 3.2;
        const rawX = pState.x - forwardVec.x * camBack;
        const rawZ = pState.z - forwardVec.z * camBack;
        const bounds = sceneRef.current.bounds;
        desiredCamPos.set(
          THREE.MathUtils.clamp(rawX, bounds.minX + 0.4, bounds.maxX - 0.4),
          pState.y + 2.2 - pState.pitch * 1.1,
          THREE.MathUtils.clamp(rawZ, bounds.minZ + 0.4, bounds.maxZ - 0.4),
        );
        camera.position.lerp(desiredCamPos, camLerp);
        lookTarget.set(pState.x, pState.y + 1.4, pState.z);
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
          const newRig = createAvatarRig(prof, equipped);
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

      // Throttled HUD & Nearest Interactive Highlight Ring (<= 10Hz)
      if (now - lastHudSync > 140) {
        lastHudSync = now;
        emitMoveRef.current(pState.x, pState.z, pState.yaw, pState.animState, undefined, pState.y);

        const nearest = isCinematic
          ? null
          : findNearestInteractable(
              pState.x,
              pState.z,
              sceneRef.current.objects.filter((o) => o.productIds.length > 0),
              4.2,
              pState.y,
            );
        setNearbyObject((prev) => (prev?.id === nearest?.id ? prev : nearest));

        if (nearest) {
          highlightRing.visible = true;
          highlightRing.position.set(nearest.x, nearest.y + 0.03, nearest.z);
          const s = nearest.type === 'island' ? 3.5 : nearest.type === 'vitrine' ? 1.35 : 0.9;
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
          zoneName: activeZone ? activeZone.nameFa : pState.y > 3.65 ? 'گالری طبقه دوم' : 'آتریوم مرکزی نئو-توکیو',
          floorLabel,
        });
      }

      renderer.render(scene, camera);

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
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('resize', onResize);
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

  return (
    <div
      className="relative h-[calc(100vh-4rem)] min-h-[540px] w-full overflow-hidden bg-[#111216]"
      data-testid="boutique-3d-viewport"
      data-state="running"
      data-mode={cinematicMode ? 'cinematic' : 'interactive'}
      data-floor={playerCoords.floorLabel}
      data-escalator={
        escalatorHud.active
          ? `${escalatorHud.onRamp ? 'riding' : 'ready'}-${escalatorHud.direction}`
          : 'idle'
      }
      data-yaw={playerCoords.yawDeg}
    >
      {/* Dedicated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="boutique-3d-canvas"
        className="h-full w-full touch-none cursor-crosshair"
      />

      {isPointerLocked && !cinematicMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#FAF8F5] bg-[#C81E24]/85 shadow"
        />
      )}

      {/* Top-Right Compact Zone & Floor Badge (Solid rgba, no backdrop-blur) */}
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
              : 'حرکت: WASD / پلکان · چرخش: ماوس · بررسی: E یا کلیک'}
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
      <div className="absolute top-24 sm:top-4 left-4 right-4 sm:right-auto sm:max-w-[calc(100%-22rem)] z-20 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCinematicMode((v) => !v)}
          aria-pressed={cinematicMode}
          className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold shadow transition-colors ${
            cinematicMode
              ? 'border-[#C81E24] bg-[#C81E24] text-white'
              : 'border-[#B58E58]/50 bg-[#111216]/92 text-[#FAF8F5] hover:border-[#E5B96E]'
          }`}
          aria-label="حالت تور سینمایی بوتیک"
        >
          <Film className="w-3.5 h-3.5 text-[#E5B96E]" />
          <span>{cinematicMode ? 'خروج از تور سینمایی' : 'تور سینمایی (V)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setMouseLookEnabled((v) => !v)}
          aria-pressed={mouseLookEnabled}
          className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold shadow transition-colors ${
            mouseLookEnabled
              ? 'border-[#B58E58] bg-[#111216]/92 text-[#FAF8F5]'
              : 'border-[#141416]/20 bg-[#FAF8F5]/95 text-[#141416] hover:border-[#9A7B4F]'
          }`}
          aria-label="چرخش دوربین با حرکت ماوس"
        >
          <Mouse className="w-3.5 h-3.5 text-[#E5B96E]" />
          <span>{mouseLookEnabled ? 'ماوس: روشن' : 'ماوس: خاموش'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const canvasEl = canvasMountRef.current?.querySelector('canvas');
            if (canvasEl && typeof canvasEl.requestPointerLock === 'function') {
              try {
                void Promise.resolve(canvasEl.requestPointerLock()).catch(() => {
                  pushToast('نمای آزاد فعال است', 'برای چرخش می‌توانید بدون قفل نشانگر، ماوس را حرکت دهید.', 'info');
                });
              } catch {
                pushToast('نمای آزاد فعال است', 'برای چرخش ماوس را حرکت دهید.', 'info');
              }
            }
          }}
          className="hidden sm:flex items-center gap-1.5 border border-[#141416]/20 bg-[#FAF8F5]/95 px-3 py-2 text-xs font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="قفل نشانگر برای چرخش ۳۶۰ درجه"
        >
          <Lock className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>{isPointerLocked ? 'خروج با ESC' : 'قفل نشانگر'}</span>
        </button>

        <button
          type="button"
          onClick={() => setCameraMode(cameraMode === 'first_person' ? 'third_person' : 'first_person')}
          className="flex items-center gap-1.5 border border-[#141416]/20 bg-[#FAF8F5]/95 px-3 py-2 text-xs font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="تغییر نمای دوربین"
        >
          <Camera className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>{cameraMode === 'first_person' ? 'اول‌شخص (C)' : 'سوم‌شخص (C)'}</span>
        </button>

        <button
          type="button"
          onClick={() => setWardrobeOpen(true)}
          className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold shadow transition-colors ${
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
          className="flex items-center gap-1.5 border border-[#141416]/20 bg-[#FAF8F5]/95 px-3 py-2 text-xs font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="نقشه بوتیک"
        >
          <MapIcon className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>نقشه (Tab)</span>
        </button>

        <button
          type="button"
          onClick={onOpenChat}
          className="flex items-center gap-1.5 border border-[#141416]/20 bg-[#FAF8F5]/95 px-3 py-2 text-xs font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="گفتگو و مشتریان"
        >
          <MessageSquare className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>گفتگو</span>
        </button>

        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="flex items-center gap-1.5 border border-[#141416]/20 bg-[#FAF8F5]/95 px-3 py-2 text-xs font-semibold text-[#141416] shadow hover:border-[#9A7B4F]"
          aria-label="راهنمای کنترل و مشاهده لباس‌ها"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#9A7B4F]" />
          <span>راهنما</span>
        </button>

        <select
          aria-label="کیفیت گرافیک سه‌بعدی"
          value={graphicsQuality}
          onChange={(e) => setGraphicsQuality(e.target.value as 'low' | 'medium' | 'high')}
          className="border border-[#141416]/20 bg-[#FAF8F5]/95 px-2.5 py-2 text-xs font-medium text-[#141416]"
        >
          <option value="low">کیفیت پایه</option>
          <option value="medium">کیفیت متعادل</option>
          <option value="high">کیفیت بالا</option>
        </select>

        <button
          type="button"
          onClick={() => navigate('shop')}
          className="flex items-center gap-1.5 bg-[#141416] px-3.5 py-2 text-xs font-semibold text-[#FAF8F5] shadow hover:bg-[#9A7B4F]"
        >
          <Compass className="w-3.5 h-3.5" />
          <span>فروشگاه کلاسیک</span>
        </button>
      </div>

      {/* Smart Escalator Activation Banner */}
      {escalatorHud.active && !inspectObject && !cinematicMode && (
        <div
          data-testid="escalator-status-banner"
          className={`absolute left-1/2 -translate-x-1/2 z-20 border border-[#E5B96E] bg-[#111216]/95 px-4 py-2 text-xs font-semibold text-[#FAF8F5] shadow-lg ${
            nearbyObject ? 'bottom-20' : 'bottom-6'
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

      {/* Bottom Center Proximity Prompt */}
      {nearbyObject && !inspectObject && !cinematicMode && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => setInspectObject(nearbyObject)}
            className="flex items-center gap-2.5 border border-[#E5B96E] bg-[#111216]/95 px-5 py-3 text-xs sm:text-sm font-semibold text-[#FAF8F5] shadow-xl hover:bg-[#9A7B4F]"
          >
            <Eye className="w-4 h-4 text-[#E5B96E]" />
            <span>مشاهده «{nearbyObject.labelFa}» (کلید E)</span>
          </button>
        </div>
      )}

      {/* Touch / Accessible Movement Controls (Bottom Right) */}
      <div className="absolute bottom-4 right-4 z-20 grid grid-cols-3 gap-1 bg-[#111216]/90 p-1.5 border border-white/15">
        <div />
        <button
          type="button"
          aria-label="حرکت به جلو"
          onPointerDown={() => {
            if (cinematicMode) setCinematicMode(false);
            virtualJoyRef.current.forward = 1;
          }}
          onPointerUp={() => (virtualJoyRef.current.forward = 0)}
          onPointerLeave={() => (virtualJoyRef.current.forward = 0)}
          className="h-9 w-9 bg-white/10 text-xs font-bold text-white hover:bg-[#C81E24]"
        >
          ▲
        </button>
        <div />
        <button
          type="button"
          aria-label="چرخش به راست"
          onClick={() => {
            if (cinematicMode) setCinematicMode(false);
            playerStateRef.current.yaw -= 0.3;
          }}
          className="h-9 w-9 bg-white/10 text-xs font-bold text-white hover:bg-[#C81E24]"
        >
          ▶
        </button>
        <button
          type="button"
          aria-label="بازگشت به ورودی بوتیک"
          onClick={() => {
            setCinematicMode(false);
            playerStateRef.current.x = activeScene.entryPoint.x;
            playerStateRef.current.y = 0;
            playerStateRef.current.z = activeScene.entryPoint.z;
            playerStateRef.current.yaw = activeScene.entryPoint.yaw;
          }}
          className="h-9 w-9 flex items-center justify-center bg-white/10 text-white hover:bg-[#C81E24]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          aria-label="چرخش به چپ"
          onClick={() => {
            if (cinematicMode) setCinematicMode(false);
            playerStateRef.current.yaw += 0.3;
          }}
          className="h-9 w-9 bg-white/10 text-xs font-bold text-white hover:bg-[#C81E24]"
        >
          ◀
        </button>
        <div />
        <button
          type="button"
          aria-label="حرکت به عقب"
          onPointerDown={() => {
            if (cinematicMode) setCinematicMode(false);
            virtualJoyRef.current.forward = -1;
          }}
          onPointerUp={() => (virtualJoyRef.current.forward = 0)}
          onPointerLeave={() => (virtualJoyRef.current.forward = 0)}
          className="h-9 w-9 bg-white/10 text-xs font-bold text-white hover:bg-[#C81E24]"
        >
          ▼
        </button>
        <div />
      </div>

      {/* Store Mini-Map Modal Overlay (Ground & Upper Mezzanine Teleport) */}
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
                            : Math.min(z.z + 2.2, activeScene.bounds.maxZ - 1);
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      setCinematicMode(false);
                      playerStateRef.current.x = safeX;
                      playerStateRef.current.y = targetY;
                      playerStateRef.current.z = safeZ;
                      if (z.id === 'zone-escalator' || z.id === 'zone-mezzanine') {
                        playerStateRef.current.yaw = 0;
                      } else if (z.id === 'zone-upper-vip-right' || z.id === 'zone-upper-atelier-left') {
                        playerStateRef.current.yaw = Math.PI;
                      }
                      setMapOpen(false);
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

      {/* Product Quick-Inspect Drawer */}
      {inspectObject && (
        <div className="absolute inset-y-0 left-0 z-30 flex w-full max-w-md flex-col border-r border-[#141416]/15 bg-[#FAF8F5] text-[#141416] shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#141416]/10 bg-[#111216] px-5 py-4 text-[#FAF8F5]">
            <div>
              <span className="text-[11px] text-[#E5B96E]">بازرسی سه‌بعدی ویترین</span>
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
              <>
                <ProductGarmentImage
                  product={activeInspectedProduct}
                  colorHex={
                    activeInspectedProduct.colors.find((c) => c.id === selectedColorId)?.hex ||
                    activeInspectedProduct.garment3d.baseColorHex
                  }
                  alt={activeInspectedProduct.nameFa}
                  className="h-56 w-full object-contain bg-[#EFEAE2]"
                />
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#71717A]">
                    <span>{activeInspectedProduct.brandName}</span>
                    <span className="font-latin">{activeInspectedProduct.sku}</span>
                  </div>
                  <h4 className="text-lg font-bold">{activeInspectedProduct.nameFa}</h4>
                  <p className="text-base font-bold text-[#9A7B4F] tabular-nums">
                    {formatToman(
                      calculateDiscountedUnitPrice(
                        activeInspectedProduct.priceToman,
                        activeInspectedProduct.discountPercent,
                      ),
                    )}
                  </p>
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
                      const colorHex =
                        activeInspectedProduct.colors.find((c) => c.id === selectedColorId)?.hex ||
                        activeInspectedProduct.garment3d.baseColorHex;
                      equipOnAvatar(activeInspectedProduct, colorHex);
                      setInspectObject(null);
                    }}
                    className="flex w-full items-center justify-center gap-2 bg-[#C81E24] py-3 text-sm font-bold text-white hover:bg-[#991B1B] transition-colors"
                  >
                    <Shirt className="w-4 h-4" />
                    <span>پوشیدن روی کاراکتر من</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      addToCart(activeInspectedProduct, selectedSize, selectedColorId, 1);
                      setCartDrawerOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-2 bg-[#141416] py-3 text-sm font-semibold text-white hover:bg-[#9A7B4F] transition-colors"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>افزودن به سبد خرید</span>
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
