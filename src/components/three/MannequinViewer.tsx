import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Info, RotateCcw, Ruler, Shirt, ShoppingBag, Sparkles } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import type { Product } from '../../types/domain';
import { createDressedMannequin } from '../../three/boutiqueModels';
import { applyStudioEnvironment, detectSoftwareWebGL } from '../../three/softwareGl';
import { calculateDiscountedUnitPrice } from '../../utils/commerce';
import type { OutfitSelection } from '../../utils/outfit';
import { formatToman } from '../../utils/persian';

type OutfitSlot = 'outerwear' | 'top' | 'bottom' | 'footwear';

export const MannequinViewer: React.FC = () => {
  const {
    products,
    mannequinOutfit,
    equipOnMannequin,
    equipOutfitOnAvatar,
    addToCart,
    setCartDrawerOpen,
  } = useStore();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  const [selectedColorMap, setSelectedColorMap] = useState<Record<string, string>>({});

  // Build dressed products list with selected color overrides
  const activeOutfitList = useMemo(() => {
    const raw = [
      mannequinOutfit.outerwear,
      mannequinOutfit.top,
      mannequinOutfit.bottom,
      mannequinOutfit.footwear,
    ].filter(Boolean) as Product[];

    return raw.map((prod) => {
      const overrideColorId = selectedColorMap[prod.id];
      const colorObj = prod.colors.find((c) => c.id === overrideColorId);
      if (!colorObj) return prod;
      return {
        ...prod,
        garment3d: {
          ...prod.garment3d,
          baseColorHex: colorObj.hex,
        },
      };
    });
  }, [mannequinOutfit, selectedColorMap]);

  const outfitRef = useRef(activeOutfitList);
  outfitRef.current = activeOutfitList;

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const rebuildMannequinRef = useRef<() => void>(() => {});

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) return;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || 640, mount.clientHeight || 540);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#131418');
    const envTex = applyStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(
      42,
      (mount.clientWidth || 640) / (mount.clientHeight || 540),
      0.1,
      40,
    );
    camera.position.set(0.45, 1.48, 3.15);
    cameraRef.current = camera;

    const hemi = new THREE.HemisphereLight('#F3EFE6', '#3A281E', 0.92);
    const key = new THREE.DirectionalLight('#FFEAD0', 1.8);
    key.position.set(3, 5.5, 4);
    const rim = new THREE.PointLight('#C81E24', 1.4, 8, 1.5);
    rim.position.set(-2.2, 2.4, -2.2);
    scene.add(hemi, key, rim);

    const floorDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.55, 0.08, 8),
      new THREE.MeshStandardMaterial({ color: '#14151A', roughness: 0.28, metalness: 0.2 }),
    );
    floorDisk.position.y = -0.04;
    floorDisk.rotation.y = Math.PI / 8;
    scene.add(floorDisk);

    const ledRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.46, 0.015, 6, 8),
      new THREE.MeshStandardMaterial({
        color: '#FFF5E0',
        emissive: '#FFB86B',
        emissiveIntensity: 1.4,
      }),
    );
    ledRing.rotation.x = Math.PI / 2;
    ledRing.rotation.z = Math.PI / 8;
    ledRing.position.y = 0.005;
    scene.add(ledRing);

    const mannequinHolder = new THREE.Group();
    scene.add(mannequinHolder);

    let renderPending = false;
    const requestRender = () => {
      if (renderPending) return;
      renderPending = true;
      window.requestAnimationFrame(() => {
        renderPending = false;
        renderer.render(scene, camera);
      });
    };
    requestRenderRef.current = requestRender;

    const rebuild = () => {
      mannequinHolder.clear();
      const built = createDressedMannequin(outfitRef.current);
      mannequinHolder.add(built);
      requestRender();
    };
    rebuildMannequinRef.current = rebuild;
    rebuild();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.6;
    controls.maxDistance = 5.0;
    controls.maxPolarAngle = Math.PI * 0.52;
    controls.update();
    controls.addEventListener('change', requestRender);
    controlsRef.current = controls;

    const onResize = () => {
      if (!mount) return;
      const w = mount.clientWidth || 640;
      const h = mount.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      controls.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    rebuildMannequinRef.current();
  }, [activeOutfitList]);

  const setCameraPreset = (x: number, y: number, z: number) => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(x, y, z);
    controlsRef.current.target.set(0, 1.0, 0);
    controlsRef.current.update();
    requestRenderRef.current();
  };

  const slotLabels: Array<{ slot: OutfitSlot; title: string }> = [
    { slot: 'outerwear', title: 'پالتو، کت و کاپشن' },
    { slot: 'top', title: 'بافت و پیراهن' },
    { slot: 'bottom', title: 'شلوار و جین' },
    { slot: 'footwear', title: 'کفش و بوت' },
  ];

  const totalOutfitToman = activeOutfitList.reduce(
    (sum, p) => sum + calculateDiscountedUnitPrice(p.priceToman, p.discountPercent),
    0,
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#141416]/10 pb-4">
        <div>
          <span className="font-latin text-[11px] uppercase tracking-[0.22em] text-[#9A7B4F]">
            VIRTUAL ATELIER MANNEQUIN
          </span>
          <h1 className="text-2xl font-bold mt-1">پرو مجازی و ست‌چینی روی مانکن سه‌بعدی</h1>
        </div>
        <button
          type="button"
          onClick={() => setSizeGuideOpen(true)}
          className="flex items-center gap-1.5 border border-[#141416]/20 bg-white px-4 py-2 text-xs font-semibold hover:border-[#9A7B4F]"
        >
          <Ruler className="w-4 h-4 text-[#9A7B4F]" />
          <span>جدول راهنمای سایز</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 3D Mannequin Viewport */}
        <div className="lg:col-span-7 border border-[#141416]/12 bg-[#EFEAE2] flex flex-col">
          <div ref={mountRef} className="h-[460px] sm:h-[540px] w-full" data-testid="mannequin-3d-canvas" />

          {/* Camera Angle Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#141416]/10 bg-white px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCameraPreset(0, 1.35, 3.1)}
                className="border border-[#141416]/15 px-3 py-1.5 text-xs font-medium hover:bg-[#FAF8F5]"
              >
                نمای روبرو
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset(2.4, 1.4, 2.0)}
                className="border border-[#141416]/15 px-3 py-1.5 text-xs font-medium hover:bg-[#FAF8F5]"
              >
                نمای سه‌رخ
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset(3.1, 1.3, 0)}
                className="border border-[#141416]/15 px-3 py-1.5 text-xs font-medium hover:bg-[#FAF8F5]"
              >
                نمای کنار
              </button>
              <button
                type="button"
                onClick={() => setCameraPreset(0, 1.35, -3.1)}
                className="border border-[#141416]/15 px-3 py-1.5 text-xs font-medium hover:bg-[#FAF8F5]"
              >
                نمای پشت
              </button>
            </div>
            <button
              type="button"
              onClick={() => setCameraPreset(0.4, 1.45, 3.1)}
              className="flex items-center gap-1 text-xs text-[#52525B] hover:text-[#141416]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازنشانی دوربین</span>
            </button>
          </div>
        </div>

        {/* Outfit Slot Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="border border-[#9A7B4F]/35 bg-[#F3EFEA] p-3.5 flex items-start gap-2.5 text-xs text-[#52525B]">
            <Info className="w-4 h-4 text-[#9A7B4F] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              پیش‌نمایش مانکن برای بررسی هماهنگی رنگ و لایه‌بندی استایل طراحی شده است و جایگزین اندازه‌گیری دقیق جدول سایز برای تن‌خور فیزیکی نیست.
            </p>
          </div>

          <div className="space-y-3">
            {slotLabels.map(({ slot, title }) => {
              const slotProducts = products.filter((p) => p.garment3d.slot === slot);
              const current = mannequinOutfit[slot];

              return (
                <div key={slot} className="border border-[#141416]/10 bg-white p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#141416] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#9A7B4F]" />
                      {title}
                    </span>
                    {current && (
                      <span className="text-xs font-semibold text-[#9A7B4F] tabular-nums">
                        {formatToman(calculateDiscountedUnitPrice(current.priceToman, current.discountPercent))}
                      </span>
                    )}
                  </div>

                  <select
                    aria-label={`انتخاب ${title}`}
                    value={current?.id || ''}
                    onChange={(e) => {
                      const found = slotProducts.find((p) => p.id === e.target.value);
                      if (found) equipOnMannequin(found);
                    }}
                    className="w-full border border-[#141416]/15 bg-[#FAF8F5] px-3 py-2 text-xs font-medium"
                  >
                    {slotProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nameFa}
                      </option>
                    ))}
                  </select>

                  {current && (
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-1.5">
                        {current.colors.map((c) => {
                          const activeColor = (selectedColorMap[current.id] || current.colors[0]?.id) === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                setSelectedColorMap((prev) => ({ ...prev, [current.id]: c.id }))
                              }
                              title={c.nameFa}
                              aria-label={`رنگ ${c.nameFa} برای ${current.nameFa}`}
                              className={`h-5 w-5 rounded-full border ${
                                activeColor ? 'ring-2 ring-[#9A7B4F] ring-offset-1 border-[#141416]' : 'border-black/20'
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          addToCart(current, current.sizes[0] || 'L', selectedColorMap[current.id] || current.colors[0]?.id);
                        }}
                        className="text-xs font-semibold text-[#141416] underline hover:text-[#9A7B4F]"
                      >
                        + افزودن این مورد
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="border border-[#141416]/15 bg-[#141416] p-5 text-[#FAF8F5] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span>مجموع ارزش ست فعلی روی مانکن:</span>
              <strong className="text-[#C7A97E] tabular-nums">{formatToman(totalOutfitToman)}</strong>
            </div>
            <button
              type="button"
              onClick={() => {
                const nextOutfit: OutfitSelection = {};
                for (const p of activeOutfitList) {
                  const s = p.garment3d.slot === 'accessory' ? 'top' : p.garment3d.slot;
                  nextOutfit[s] = p;
                }
                equipOutfitOnAvatar(nextOutfit, { navigateToStore3D: true });
              }}
              className="flex w-full items-center justify-center gap-2 bg-[#C81E24] py-3 text-sm font-bold text-white hover:bg-[#991B1B] transition-colors"
            >
              <Shirt className="w-4 h-4" />
              <span>پوشیدن این ست روی کاراکتر در بوتیک سه‌بعدی</span>
            </button>
            <button
              type="button"
              onClick={() => {
                activeOutfitList.forEach((p) =>
                  addToCart(p, p.sizes[0] || 'L', selectedColorMap[p.id] || p.colors[0]?.id, 1),
                );
                setCartDrawerOpen(true);
              }}
              className="flex w-full items-center justify-center gap-2 bg-[#9A7B4F] py-3 text-sm font-bold text-white hover:bg-[#7E633D] transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>افزودن کل ست به سبد خرید</span>
            </button>
          </div>
        </div>
      </div>

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="جدول سایز">
          <div className="w-full max-w-lg bg-[#FAF8F5] p-6 border border-[#141416]/15 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#141416]/10 pb-2">
              <h2 className="text-base font-bold">جدول راهنمای سایز پوشاک مردانه آرمان استودیو</h2>
              <button type="button" onClick={() => setSizeGuideOpen(false)} aria-label="بستن جدول سایز">✕</button>
            </div>
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#141416]/15 bg-[#F3EFEA]">
                  <th className="p-2 text-right">سایز</th>
                  <th className="p-2 text-right">دور سینه (سانتی‌متر)</th>
                  <th className="p-2 text-right">عرض شانه</th>
                  <th className="p-2 text-right">دور کمر</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141416]/10 tabular-nums">
                <tr><td className="p-2 font-bold">S / ۴۶</td><td className="p-2">۹۲ – ۹۶</td><td className="p-2">۴۳</td><td className="p-2">۷۸ – ۸۲</td></tr>
                <tr><td className="p-2 font-bold">M / ۴۸</td><td className="p-2">۹۷ – ۱۰۱</td><td className="p-2">۴۵</td><td className="p-2">۸۳ – ۸۷</td></tr>
                <tr><td className="p-2 font-bold">L / ۵۰</td><td className="p-2">۱۰۲ – ۱۰۶</td><td className="p-2">۴۷</td><td className="p-2">۸۸ – ۹۲</td></tr>
                <tr><td className="p-2 font-bold">XL / ۵۲</td><td className="p-2">۱۰۷ – ۱۱۲</td><td className="p-2">۴۹</td><td className="p-2">۹۳ – ۹۸</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
