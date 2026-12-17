import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { CheckCircle2, History, Move, Plus, RotateCw, Save, Trash2, UploadCloud } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import type {
  ArtworkPresetId,
  MirrorFrameStyle,
  MirrorReflectionProfile,
  StoreArtworkPanel,
  StoreLightingPreset,
  StoreMirrorConfig,
  StoreObjectType,
  StoreSceneObject,
  StoreSceneVersion,
} from '../../types/domain';
import { createStoreObjectMesh } from '../../three/boutiqueModels';
import { createDarkMarbleTexture, createWalnutTexture } from '../../three/proceduralTextures';
import { applyStudioEnvironment, detectSoftwareWebGL } from '../../three/softwareGl';
import { DEFAULT_ARTWORK_PANELS } from '../../three/storeArchitecture';
import { UPPER_FLOOR_Y } from '../../utils/collision3d';
import { toJalaliDate, toPersianDigits } from '../../utils/persian';

interface StoreEditor3DProps {
  scenes: StoreSceneVersion[];
  onRefreshDashboard: () => Promise<void>;
}

const ARTWORK_PRESET_LABELS: Array<{ id: ArtworkPresetId; label: string }> = [
  { id: 'manga_male_sun', label: 'مانگا طلوع سرخ (پروفایل مرد)' },
  { id: 'manga_female_sakura', label: 'مانگا ساکورا (پروفایل زن)' },
  { id: 'pagoda_mist', label: 'پاگودای مه‌آلود (مرکب ژاپنی)' },
  { id: 'crimson_pagoda', label: 'پاگودای سرخ شبانه' },
  { id: 'moon_bonsai', label: 'ماه طلایی بونسای' },
];

const LIGHTING_PRESET_LABELS: Array<{ id: StoreLightingPreset; label: string }> = [
  { id: 'neo_tokyo_atrium', label: 'نئو-توکیو آتریوم (پیش‌فرض لوکس)' },
  { id: 'neo_tokyo_crimson', label: 'نئو-توکیو نورپردازی سرخ' },
  { id: 'warm_gallery', label: 'گالری گرم طلایی' },
  { id: 'evening_cinematic', label: 'سینمایی شبانه' },
  { id: 'daylight_minimal', label: 'روشنایی روز مینیمال' },
];

export const StoreEditor3D: React.FC<StoreEditor3DProps> = ({ scenes, onRefreshDashboard }) => {
  const { activeScene, products, refreshScene, pushToast } = useStore();

  const [draftScene, setDraftScene] = useState<StoreSceneVersion>(() => ({
    ...structuredClone(activeScene),
    artworkPanels:
      activeScene.artworkPanels && activeScene.artworkPanels.length > 0
        ? structuredClone(activeScene.artworkPanels)
        : structuredClone(DEFAULT_ARTWORK_PANELS),
  }));
  const [selectedObjId, setSelectedObjId] = useState<string>(activeScene.objects[0]?.id || '');
  const [transformMode, setTransformMode] = useState<'translate' | 'rotate'>('translate');
  const [validationMsg, setValidationMsg] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const draftRef = useRef(draftScene);
  draftRef.current = draftScene;
  const selectedIdRef = useRef(selectedObjId);
  selectedIdRef.current = selectedObjId;
  const modeRef = useRef(transformMode);
  modeRef.current = transformMode;
  const rebuildRef = useRef<() => void>(() => {});
  const attachTransformRef = useRef<() => void>(() => {});
  const syncPositionsRef = useRef<() => void>(() => {});
  const isDraggingGizmoRef = useRef(false);

  const selectedObj = draftScene.objects.find((o) => o.id === selectedObjId) || null;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) return;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 720, mount.clientHeight || 460);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#16171B');
    const envTex = applyStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      50,
      (mount.clientWidth || 720) / (mount.clientHeight || 460),
      0.1,
      110,
    );
    camera.position.set(14, 16, 18);

    const hemi = new THREE.HemisphereLight('#F3EFE6', '#3A281E', 1.0);
    const key = new THREE.DirectionalLight('#FFEAD0', 1.65);
    key.position.set(10, 18, 12);
    scene.add(hemi, key);

    const darkMarble = createDarkMarbleTexture(1, 5);
    const walnutTex = createWalnutTexture(1);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(31, 31),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: darkMarble.map,
        roughnessMap: darkMarble.roughnessMap,
        roughness: 0.4,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Mezzanine upper-floor reference outlines (y = 4.35) so admin clearly sees floor 2 zones
    const upperRefMat = new THREE.MeshBasicMaterial({
      color: '#B58E58',
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.08, 5.6), upperRefMat);
    rearDeck.position.set(0, UPPER_FLOOR_Y - 0.04, -12.3);
    const rightDeck = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.08, 12.2), upperRefMat);
    rightDeck.position.set(12.1, UPPER_FLOOR_Y - 0.04, 4.9);
    const leftDeck = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.08, 12.2), upperRefMat);
    leftDeck.position.set(-12.1, UPPER_FLOOR_Y - 0.04, 4.9);
    scene.add(rearDeck, rightDeck, leftDeck);

    const grid = new THREE.GridHelper(30, 30, '#B58E58', '#2E3038');
    grid.position.y = 0.02;
    scene.add(grid);

    const objectsGroup = new THREE.Group();
    scene.add(objectsGroup);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = false;
    orbit.maxPolarAngle = Math.PI * 0.48;

    const tControls = new TransformControls(camera, renderer.domElement);
    scene.add(tControls.getHelper());

    let renderPending = false;
    const requestRender = () => {
      if (renderPending) return;
      renderPending = true;
      window.requestAnimationFrame(() => {
        renderPending = false;
        renderer.render(scene, camera);
      });
    };

    orbit.addEventListener('change', requestRender);
    tControls.addEventListener('dragging-changed', (ev) => {
      isDraggingGizmoRef.current = Boolean(ev.value);
      orbit.enabled = !ev.value;
    });
    tControls.addEventListener('objectChange', () => {
      const attached = tControls.object;
      if (!attached) return;
      const objId = attached.userData.editorObjectId as string;
      setDraftScene((prev) => ({
        ...prev,
        objects: prev.objects.map((o) =>
          o.id === objId
            ? {
                ...o,
                x: Number(attached.position.x.toFixed(2)),
                y: Number(attached.position.y.toFixed(2)),
                z: Number(attached.position.z.toFixed(2)),
                rotationY: Number(attached.rotation.y.toFixed(2)),
              }
            : o,
        ),
      }));
      requestRender();
    });

    const meshById = new Map<string, THREE.Group>();

    const attachTransform = () => {
      tControls.setMode(modeRef.current);
      const targetMesh = meshById.get(selectedIdRef.current);
      if (targetMesh) {
        tControls.attach(targetMesh);
      } else {
        tControls.detach();
      }
      requestRender();
    };
    attachTransformRef.current = attachTransform;

    const syncPositions = () => {
      if (isDraggingGizmoRef.current) return;
      let changed = false;
      for (const obj of draftRef.current.objects) {
        const mesh = meshById.get(obj.id);
        if (!mesh) continue;
        mesh.position.set(obj.x, obj.y, obj.z);
        mesh.rotation.y = obj.rotationY;
        mesh.scale.set(obj.scaleX, obj.scaleY, obj.scaleZ);
        changed = true;
      }
      if (changed) requestRender();
    };
    syncPositionsRef.current = syncPositions;

    const rebuild = () => {
      tControls.detach();
      objectsGroup.clear();
      meshById.clear();
      const prodMap = Object.fromEntries(products.map((p) => [p.id, p]));
      for (const obj of draftRef.current.objects) {
        const grp = createStoreObjectMesh(obj, prodMap, walnutTex, isSoftwareGl, darkMarble);
        grp.userData.editorObjectId = obj.id;
        objectsGroup.add(grp);
        meshById.set(obj.id, grp);
      }
      attachTransform();
    };
    rebuildRef.current = rebuild;
    rebuild();

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(objectsGroup.children, true);
      if (hits.length > 0) {
        let curr: THREE.Object3D | null = hits[0].object;
        while (curr && !curr.userData.editorObjectId) curr = curr.parent;
        if (curr?.userData.editorObjectId) {
          setSelectedObjId(curr.userData.editorObjectId);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    return () => {
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      tControls.dispose();
      orbit.dispose();
      envTex.dispose();
      darkMarble.map.dispose();
      darkMarble.roughnessMap.dispose();
      darkMarble.bumpMap.dispose();
      walnutTex.dispose();
      upperRefMat.dispose();
      renderer.dispose();
    };
  }, []);

  const objectsStructureKey = `${draftScene.id}::${draftScene.objects
    .map(
      (o) =>
        `${o.id}:${o.type}:${o.productIds.join(',')}:${
          o.mirrorConfig
            ? `${o.mirrorConfig.width ?? ''}_${o.mirrorConfig.height ?? ''}_${o.mirrorConfig.frameStyle ?? ''}_${o.mirrorConfig.enabled ?? true}`
            : ''
        }`,
    )
    .join('|')}`;

  useEffect(() => {
    rebuildRef.current();
  }, [objectsStructureKey]);

  useEffect(() => {
    syncPositionsRef.current();
  }, [draftScene.objects]);

  useEffect(() => {
    attachTransformRef.current();
  }, [selectedObjId, transformMode]);

  const updateSelectedObject = (patch: Partial<StoreSceneObject>) => {
    if (!selectedObjId) return;
    setDraftScene((prev) => ({
      ...prev,
      objects: prev.objects.map((o) => (o.id === selectedObjId ? { ...o, ...patch } : o)),
    }));
  };

  const updateSelectedMirrorConfig = (patch: Partial<StoreMirrorConfig>) => {
    if (!selectedObjId) return;
    setDraftScene((prev) => ({
      ...prev,
      objects: prev.objects.map((o) =>
        o.id === selectedObjId
          ? {
              ...o,
              mirrorConfig: {
                width: 1.4,
                height: 2.35,
                frameStyle: 'bronze',
                reflectionProfile: 'medium',
                enabled: true,
                ...o.mirrorConfig,
                ...patch,
              },
            }
          : o,
      ),
    }));
  };

  const handleAddObject = (type: StoreObjectType, floorY = 0) => {
    const isMirror = type === 'mirror';
    const newObj: StoreSceneObject = {
      id: `obj-${type}-${Date.now().toString().slice(-4)}`,
      type,
      labelFa: isMirror ? 'آینه قدی جدید' : `آیتم جدید (${type})`,
      zoneId: floorY > 2 ? 'zone-mezzanine' : draftScene.zones[0]?.id || 'zone-island',
      x: 0,
      y: floorY,
      z: floorY > 2 ? -11.5 : 7.5,
      rotationY: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      collidable: true,
      productIds: !isMirror && products[0] ? [products[0].id] : [],
      ...(isMirror
        ? {
            mirrorConfig: {
              width: 1.45,
              height: 2.35,
              frameStyle: 'bronze',
              reflectionProfile: 'medium',
              enabled: true,
              roomZoneId: floorY > 2 ? 'zone-mezzanine' : 'zone-fitting-room',
            },
          }
        : {}),
    };
    setDraftScene((prev) => ({ ...prev, objects: [...prev.objects, newObj] }));
    setSelectedObjId(newObj.id);
  };

  const handleUpdateArtwork = (panelId: string, patch: Partial<StoreArtworkPanel>) => {
    setDraftScene((prev) => ({
      ...prev,
      artworkPanels: (prev.artworkPanels || DEFAULT_ARTWORK_PANELS).map((ap) =>
        ap.id === panelId ? { ...ap, ...patch } : ap,
      ),
    }));
  };

  const handleValidate = () => {
    const ep = draftScene.entryPoint;
    const blockingEntry = draftScene.objects.some(
      (o) => o.collidable && o.y < 1 && Math.hypot(o.x - ep.x, o.z - ep.z) < 1.8,
    );
    if (blockingEntry) {
      setValidationMsg('هشدار: یکی از اشیاء همکف خیلی نزدیک به نقطه ورود مشتری قرار دارد.');
      return false;
    }
    const blockingStairs = draftScene.objects.some(
      (o) => o.collidable && o.y < 1 && o.x >= -14.0 && o.x <= -11.0 && o.z >= -2.5 && o.z <= -0.4,
    );
    if (blockingStairs) {
      setValidationMsg('هشدار: ورودی پلکان طبقه دوم توسط یک المان مسدود شده است.');
      return false;
    }
    const outOfBounds = draftScene.objects.some(
      (o) =>
        o.x < draftScene.bounds.minX + 0.3 ||
        o.x > draftScene.bounds.maxX - 0.3 ||
        o.z < draftScene.bounds.minZ + 0.3 ||
        o.z > draftScene.bounds.maxZ - 0.3,
    );
    if (outOfBounds) {
      setValidationMsg('هشدار: یکی از اشیاء خارج از محدوده دیوارهای سالن است.');
      return false;
    }
    setValidationMsg('اعتبارسنجی صحنه دوطبقه نئو-توکیو با موفقیت انجام شد.');
    return true;
  };

  const handleSaveDraftAndPublish = async (publishImmediately: boolean) => {
    if (!handleValidate()) return;
    setSaving(true);
    try {
      const saveRes = await fetch('/api/v1/admin/store/scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draftScene),
      });
      const saved: StoreSceneVersion = await saveRes.json();
      if (!saveRes.ok) throw new Error('ذخیره پیش‌نویس ناموفق بود.');

      if (publishImmediately) {
        const pubRes = await fetch(`/api/v1/admin/store/scenes/${saved.id}/publish`, {
          method: 'POST',
        });
        if (!pubRes.ok) throw new Error('انتشار نسخه ناموفق بود.');
        pushToast('منتشر شد', 'چیدمان و نورپردازی جدید بوتیک برای همه کاربران فعال شد.', 'success');
      } else {
        pushToast('پیش‌نویس ذخیره شد', saved.label, 'info');
      }
      await refreshScene();
      await onRefreshDashboard();
    } catch (err) {
      pushToast('خطا', err instanceof Error ? err.message : 'عملیات ناموفق بود.', 'warning');
    } finally {
      setSaving(false);
    }
  };

  const handleRollback = async (sceneId: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/admin/store/scenes/${sceneId}/rollback`, { method: 'POST' });
      if (res.ok) {
        const restored: StoreSceneVersion = await res.json();
        setDraftScene(structuredClone(restored));
        await refreshScene();
        await onRefreshDashboard();
        pushToast('بازگردانی انجام شد', restored.label, 'success');
      }
    } finally {
      setSaving(false);
    }
  };

  const artworksList = draftScene.artworkPanels || DEFAULT_ARTWORK_PANELS;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[#141416]/10 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTransformMode('translate')}
            className={`flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold ${
              transformMode === 'translate' ? 'bg-[#141416] text-white border-[#141416]' : 'bg-white'
            }`}
          >
            <Move className="w-3.5 h-3.5" />
            <span>جابجایی</span>
          </button>
          <button
            type="button"
            onClick={() => setTransformMode('rotate')}
            className={`flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold ${
              transformMode === 'rotate' ? 'bg-[#141416] text-white border-[#141416]' : 'bg-white'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>چرخش</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddObject('rack', 0)}
            className="flex items-center gap-1 border border-[#141416]/20 px-2.5 py-1.5 text-xs font-medium hover:border-[#9A7B4F]"
          >
            <Plus className="w-3.5 h-3.5 text-[#9A7B4F]" />
            <span>رگال همکف</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddObject('mannequin', 0)}
            className="flex items-center gap-1 border border-[#141416]/20 px-2.5 py-1.5 text-xs font-medium hover:border-[#9A7B4F]"
          >
            <Plus className="w-3.5 h-3.5 text-[#9A7B4F]" />
            <span>مانکن</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddObject('vitrine', 0)}
            className="flex items-center gap-1 border border-[#141416]/20 px-2.5 py-1.5 text-xs font-medium hover:border-[#9A7B4F]"
          >
            <Plus className="w-3.5 h-3.5 text-[#9A7B4F]" />
            <span>ویترین شیشه‌ای</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddObject('rack', UPPER_FLOOR_Y)}
            className="flex items-center gap-1 border border-[#9A7B4F]/40 bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium hover:border-[#9A7B4F]"
          >
            <Plus className="w-3.5 h-3.5 text-[#C81E24]" />
            <span>رگال طبقه دوم</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddObject('mirror', 0)}
            className="flex items-center gap-1 border border-[#141416]/20 bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-medium hover:border-[#9A7B4F]"
          >
            <Plus className="w-3.5 h-3.5 text-[#9A7B4F]" />
            <span>آینه قدی</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleValidate}
            className="flex items-center gap-1.5 border border-[#141416]/20 px-3 py-1.5 text-xs font-semibold hover:bg-[#FAF8F5]"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
            <span>اعتبارسنجی چیدمان</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveDraftAndPublish(false)}
            className="flex items-center gap-1.5 border border-[#141416] px-3 py-1.5 text-xs font-semibold hover:bg-[#FAF8F5]"
          >
            <Save className="w-3.5 h-3.5" />
            <span>ذخیره پیش‌نویس</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveDraftAndPublish(true)}
            className="flex items-center gap-1.5 bg-[#9A7B4F] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#7E633D]"
          >
            <UploadCloud className="w-3.5 h-3.5" />
            <span>انتشار زنده در بوتیک</span>
          </button>
        </div>
      </div>

      {validationMsg && (
        <div className="border border-[#9A7B4F]/40 bg-[#F3EFEA] px-4 py-2.5 text-xs font-medium text-[#141416]">
          {validationMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 3D Editor Canvas */}
        <div className="lg:col-span-8 border border-[#141416]/15 bg-[#16171B]">
          <div ref={mountRef} className="h-[460px] w-full" data-testid="admin-3d-editor-canvas" />
        </div>

        {/* Selected Object & Atmosphere Inspector */}
        <div className="lg:col-span-4 border border-[#141416]/10 bg-white p-4 space-y-4 max-h-[460px] overflow-y-auto">
          <div>
            <label htmlFor="editor-lighting-preset" className="block text-xs font-semibold text-[#52525B] mb-1">
              نورپردازی و اتمسفر آتریوم
            </label>
            <select
              id="editor-lighting-preset"
              value={draftScene.lightingPreset}
              onChange={(e) =>
                setDraftScene((prev) => ({
                  ...prev,
                  lightingPreset: e.target.value as StoreLightingPreset,
                }))
              }
              className="w-full border border-[#141416]/20 bg-[#FAF8F5] px-2.5 py-2 text-xs font-medium"
            >
              {LIGHTING_PRESET_LABELS.map((lp) => (
                <option key={lp.id} value={lp.id}>
                  {lp.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 border-t border-[#141416]/10 pt-3">
            <label className="text-xs font-semibold text-[#52525B]" htmlFor="editor-obj-select">
              انتخاب المان صحنه ({toPersianDigits(draftScene.objects.length)})
            </label>
            <select
              id="editor-obj-select"
              value={selectedObjId}
              onChange={(e) => setSelectedObjId(e.target.value)}
              className="w-full border border-[#141416]/20 bg-[#FAF8F5] px-2.5 py-2 text-xs font-medium"
            >
              {draftScene.objects.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.labelFa} ({o.y > 2 ? 'طبقه ۲' : 'همکف'})
                </option>
              ))}
            </select>
          </div>

          {selectedObj && (
            <div className="space-y-3 border-t border-[#141416]/10 pt-3">
              <div>
                <label className="block text-[11px] text-[#52525B] mb-1">عنوان نمایشی</label>
                <input
                  type="text"
                  value={selectedObj.labelFa}
                  onChange={(e) => updateSelectedObject({ labelFa: e.target.value })}
                  className="w-full border border-[#141416]/20 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block text-[11px] text-[#52525B] mb-1">X</label>
                  <input
                    type="number"
                    step="0.2"
                    value={selectedObj.x}
                    onChange={(e) => updateSelectedObject({ x: Number(e.target.value) })}
                    className="w-full border border-[#141416]/20 px-1.5 py-1 text-xs font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52525B] mb-1">طبقه Y</label>
                  <select
                    aria-label="طبقه استقرار المان"
                    value={selectedObj.y > 2 ? String(UPPER_FLOOR_Y) : '0'}
                    onChange={(e) => updateSelectedObject({ y: Number(e.target.value) })}
                    className="w-full border border-[#141416]/20 px-1 py-1 text-[11px]"
                  >
                    <option value="0">همکف</option>
                    <option value={String(UPPER_FLOOR_Y)}>بالکن ۲</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#52525B] mb-1">Z</label>
                  <input
                    type="number"
                    step="0.2"
                    value={selectedObj.z}
                    onChange={(e) => updateSelectedObject({ z: Number(e.target.value) })}
                    className="w-full border border-[#141416]/20 px-1.5 py-1 text-xs font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#52525B] mb-1">چرخش</label>
                  <input
                    type="number"
                    step="0.1"
                    value={selectedObj.rotationY}
                    onChange={(e) => updateSelectedObject({ rotationY: Number(e.target.value) })}
                    className="w-full border border-[#141416]/20 px-1.5 py-1 text-xs font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              {selectedObj.type === 'mirror' && (
                <div className="space-y-2.5 border border-[#9A7B4F]/30 bg-[#FAF8F5] p-2.5">
                  <span className="block text-xs font-bold text-[#9A7B4F]">تنظیمات آینه بلادرنگ</span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-[#52525B] mb-0.5">عرض (متر)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0.7"
                        max="3.2"
                        value={selectedObj.mirrorConfig?.width ?? 1.4}
                        onChange={(e) => updateSelectedMirrorConfig({ width: Number(e.target.value) })}
                        className="w-full border border-[#141416]/20 bg-white px-1.5 py-1 text-xs font-mono"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#52525B] mb-0.5">ارتفاع (متر)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="1.4"
                        max="3.0"
                        value={selectedObj.mirrorConfig?.height ?? 2.35}
                        onChange={(e) => updateSelectedMirrorConfig({ height: Number(e.target.value) })}
                        className="w-full border border-[#141416]/20 bg-white px-1.5 py-1 text-xs font-mono"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#52525B] mb-0.5">نوع قاب</label>
                      <select
                        value={selectedObj.mirrorConfig?.frameStyle || 'bronze'}
                        onChange={(e) =>
                          updateSelectedMirrorConfig({ frameStyle: e.target.value as MirrorFrameStyle })
                        }
                        className="w-full border border-[#141416]/20 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="bronze">برنز لوکس</option>
                        <option value="obsidian">مشکی مات</option>
                        <option value="frameless">بدون قاب</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#52525B] mb-0.5">پروفایل بازتاب</label>
                      <select
                        value={selectedObj.mirrorConfig?.reflectionProfile || 'medium'}
                        onChange={(e) =>
                          updateSelectedMirrorConfig({
                            reflectionProfile: e.target.value as MirrorReflectionProfile,
                          })
                        }
                        className="w-full border border-[#141416]/20 bg-white px-1.5 py-1 text-[11px]"
                      >
                        <option value="high">بالا (HD)</option>
                        <option value="medium">متعادل</option>
                        <option value="low">اقتصادی</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedObj.mirrorConfig?.enabled !== false}
                        onChange={(e) => updateSelectedMirrorConfig({ enabled: e.target.checked })}
                      />
                      <span>بازتاب زنده فعال</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedObj.mirrorConfig?.isFittingMirror)}
                        onChange={(e) => updateSelectedMirrorConfig({ isFittingMirror: e.target.checked })}
                      />
                      <span>آینه اتاق پرو</span>
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[#52525B] mb-1">محصولات متصل به این استند</label>
                <div className="max-h-32 overflow-y-auto border border-[#141416]/15 p-2 space-y-1">
                  {products.map((p) => {
                    const checked = selectedObj.productIds.includes(p.id);
                    return (
                      <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextIds = e.target.checked
                              ? [...selectedObj.productIds, p.id]
                              : selectedObj.productIds.filter((id) => id !== p.id);
                            updateSelectedObject({ productIds: nextIds });
                          }}
                        />
                        <span className="truncate">{p.nameFa}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setDraftScene((prev) => ({
                    ...prev,
                    objects: prev.objects.filter((o) => o.id !== selectedObj.id),
                  }));
                  setSelectedObjId(draftScene.objects[0]?.id || '');
                }}
                className="flex w-full items-center justify-center gap-1.5 border border-red-300 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف این المان از صحنه</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Configurable Wall Artwork Panels Section */}
      <div className="border border-[#141416]/10 bg-white p-4 space-y-3">
        <h3 className="text-sm font-bold">مدیریت تابلوها و مورال‌های دیواری نئو-توکیو</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {artworksList.map((panel) => (
            <div key={panel.id} className="border border-[#141416]/12 bg-[#FAF8F5] p-3 space-y-2">
              <p className="text-xs font-bold">{panel.labelFa}</p>
              <select
                aria-label={`طرح ${panel.labelFa}`}
                value={panel.preset}
                onChange={(e) =>
                  handleUpdateArtwork(panel.id, { preset: e.target.value as ArtworkPresetId })
                }
                className="w-full border border-[#141416]/20 bg-white px-2 py-1.5 text-xs"
              >
                {ARTWORK_PRESET_LABELS.map((ap) => (
                  <option key={ap.id} value={ap.id}>
                    {ap.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={panel.titleText || ''}
                placeholder="عنوان مهر/برچسب تابلو"
                onChange={(e) => handleUpdateArtwork(panel.id, { titleText: e.target.value })}
                className="w-full border border-[#141416]/20 bg-white px-2 py-1 text-xs"
                dir="ltr"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Scene Version History & Rollback */}
      <div className="border border-[#141416]/10 bg-white p-4 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <History className="w-4 h-4 text-[#9A7B4F]" />
          <span>تاریخچه نسخه‌های صحنه و بازگردانی (Rollback)</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {scenes.map((sc) => (
            <div key={sc.id} className="border border-[#141416]/12 p-3 flex flex-col justify-between gap-2 bg-[#FAF8F5]">
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">نسخه {toPersianDigits(sc.versionNumber)}</span>
                  <span className={sc.status === 'published' ? 'text-emerald-700 font-semibold' : 'text-[#71717A]'}>
                    {sc.status === 'published' ? 'منتشرشده' : sc.status === 'draft' ? 'پیش‌نویس' : 'بایگانی'}
                  </span>
                </div>
                <p className="text-xs font-medium mt-1">{sc.label}</p>
                <p className="text-[11px] text-[#71717A] mt-0.5">
                  {toJalaliDate(sc.updatedAt, true)} · {toPersianDigits(sc.objects.length)} المان
                </p>
              </div>
              {sc.status !== 'published' && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleRollback(sc.id)}
                  className="border border-[#141416]/25 bg-white py-1.5 text-xs font-semibold hover:bg-[#141416] hover:text-white transition-colors"
                >
                  بازگردانی و انتشار این نسخه
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
