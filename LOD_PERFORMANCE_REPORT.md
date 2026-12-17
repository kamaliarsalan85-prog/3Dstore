# Adaptive Three-Level LOD Performance Report
**Arman Atelier — Neo-Tokyo Two-Story 3D Fashion Boutique**

---

## 1. Architecture Summary

The boutique's Three.js rendering pipeline (`BoutiqueLodManager` in `src/three/lodManager.ts` paired with pure deterministic scheduling and hysteresis math in `src/utils/lodSystem.ts`) enforces an adaptive **3-level Level of Detail (LOD)** system across all **33 store scene objects** (hanging racks, mannequins, glass vitrines, shelves, display tables, folded stacks, footwear/belts, bonsai planters, and counters) while preserving exact store layout, positions, rotations, scales, product IDs, lighting, and interactive raycasting.

### LOD Tier Specifications

| Tier | Target Role | Geometry & Silhouette | Materials & Textures | Simulation / Shadows / Interaction |
|---|---|---|---|---|
| **LOD 0 (High Detail)** | Nearby objects, interaction zone (`<= 2.75m`), active contextual target (`KeyF`), & inspected/selected items | Full sculpted 3D anatomy, `rSegs=18–22` / `ySegs=8` contoured draped garments, seams, collars, hoods, lapels, buttons, kangaroo/cargo pockets, trouser cuffs, welt stitches, bronze buckles | `MeshPhysicalMaterial` (HW) / `MeshStandardMaterial` (SW) with procedural micro-weave `normalMap`, `roughnessMap`, subtle `sheen`, and high-res diffuse print `map` | Shadow casting/receiving enabled (HW), damped-pendulum cloth sway active on racks (`stepClothPhysics`), full raycast & click/`KeyF` picking |
| **LOD 1 (Medium Detail)** | Mid-distance objects | Optimized 3D geometry (`rSegs=12, ySegs=4` torso drape, simplified sleeves, primary collars/hoods/lapels retained, tiny rivets/buttons/LED strips omitted) | `MeshStandardMaterial` keeping essential diffuse fabric colors & print `map`, omitting `normalMap`, `roughnessMap`, and `sheen` | Cloth sway physics & shadows disabled, zero-popping silhouette preservation, full raycast & interaction preserved |
| **LOD 2 (Low Detail)** | Distant objects & initial startup mount | Lightweight **3D** contoured models (`rSegs=8, ySegs=2` sculpted torso + 3D angled sleeves + 3D hanger frame, chamfered extruded folded stacks, low-poly sculpted boots/belts/mannequins — **zero flat rectangles**) | Fast `MeshLambertMaterial` preserving authentic colorway, material contrast, and hanging orientation | Cloth sway & shadows disabled, minimal vertex/fragment cost, instant startup mount |

### Key Pipeline Guarantees

1. **Lazy Startup & Nearest-First Asset Streaming**: Only lightweight 3D `LOD 2` subtrees mount initially (`Register -> LOD 2`). Missing `LOD 0`/`LOD 1` representations stream nearest-first within a per-frame device/quality budget (`maxStreamsPerFrame`), keeping the existing tier mounted until replacement is built so zero blank popping occurs.
2. **Priority Pinning**: Selected objects (`inspectObject`), active `inspect` products, contextual `KeyF` targets, and anything within `2.75m` of the shopper are immediately promoted and pinned at `LOD 0`. Isolated 3D Inspection (`createIsolatedInspectProductMesh`) always renders `LOD 0`.
3. **Hysteresis & Floor Penalty**: Separate enter/exit thresholds (`lod1Exit < lod1Enter`, `lod2Exit < lod2Enter`) prevent threshold flickering, while objects on the opposite floor (`|dy| > 2.45m`) incur a `+4.2m` distance penalty.
4. **Mirror-Safe Frustum Culling & Persistent Reflectors**: Off-screen objects beyond `14.5m` (not priority) are frustum-culled (`lodRoot.visible = false`), while behind-camera objects within `14.5m` stay active so real-time planar `Reflector` mirrors in the Fitting Room continue reflecting the boutique interior accurately. Mirror meshes retain a single persistent `Reflector` so `WebGLRenderTarget` allocations are never recreated or orphaned.
5. **Safe Shared Cache + LRU GPU Disposal + Dynamic Device Resize**: Shared geometries and pooled materials carry `userData.sharedResource = true`. Idle cold `LOD 0` subtrees exceeding `maxLod0Cache` (after 15s idle) dispose only instance-owned GPU resources via `disposeInstanceSubtree()`, window resizes dynamically adapt `deviceCategory` thresholds (`setDeviceCategory`), and unmount invokes full cache cleanup (`disposeBoutiqueSharedGeometries`, `disposeGarmentAssetsCache`, `disposeFabricMaterialsCache`).

---

## 2. Measured Frame Time & GPU Workload (Before vs After)

Measured in Headless Chromium (`1440x900` desktop & dynamic resize to `390x844` mobile) against the live running application with `renderer.info.autoReset = false` summing full frame draw calls and triangles across main + mirror passes:

- **Before (Baseline)**: `http://localhost:3000/?autostart=1&lod=off` — All 33 scene objects built at `LOD 0` on startup (`builtLod0 = 33`), no adaptive tier reduction, no frustum culling.
- **After (Adaptive 3-Level LOD)**: `http://localhost:3000/?autostart=1` — Streaming `LOD 2` startup, distance/hysteresis tiering, priority pinning, and frustum culling active.

### A. Continuous Avatar Walk & Viewport Resize (`KeyW` -> `KeyA` -> Mobile Resize)

| Walk Stage | Metric | Before (`lod=off`) | After (Adaptive LOD) | Reduction / Delta | Active LOD Split (`0 / 1 / 2` · Culled) |
|---|---|---:|---:|---:|---|
| **1. Atrium Entry** (`0, 0, 11.4`) | Draw Calls | 822 | **578** | **-29.7%** | `4 / 3 / 26` · 13 culled |
| | Triangles | 118,310 | **27,354** | **-76.9%** | `builtLod0: 4` (vs 33 baseline) |
| | Geometries | 586 | **390** | **-33.4%** | |
| | CPU Frame / Render Time | 31.8 ms / 26.4 ms | **8.5 ms / 7.7 ms** | **-73.3% CPU / -70.8% Render** | Software WebGL paced loop |
| | Loop Frame Delta (`frameTimeMs`) | 5,817.65 ms *(startup stall)* | **862.40 ms** | **-85.2%** | |
| **2. Mid-Walk Forward** (`KeyW` -> `0, 0, 10.57`) | Draw Calls | 822 | **561** | **-31.8%** | `4 / 5 / 24` · 13 culled |
| | Triangles | 118,310 | **28,372** | **-76.0%** | `LOD 1` streamed `3 -> 5` cleanly |
| **3. Walk Toward Left Racks** (`KeyA` -> `-0.67, 0, 10.4`) | Draw Calls | 840 | **554** | **-34.0%** | `4 / 6 / 23` · 13 culled |
| | Triangles | 121,866 | **28,690** | **-76.5%** | `LOD 1` streamed `5 -> 6` cleanly |
| | CPU Frame / Render Time | 25.9 ms / 25.1 ms | **10.3 ms / 9.3 ms** | **-60.2% CPU / -62.9% Render** | |
| **4. Dynamic Resize to Mobile** (`390x844`, `deviceCategory: 'mobile'`) | Draw Calls | 840 *(desktop ref)* | **247** | **-70.6%** | `4 / 0 / 29` · 15 culled |
| | Triangles | 121,866 *(desktop ref)* | **10,954** | **-91.0%** | Live threshold switch to mobile |
| | CPU Frame / Render Time | 25.9 ms / 25.1 ms | **3.8 ms / 3.3 ms** | **-85.3% CPU / -86.9% Render** | |

### B. Multi-Zone Store Distance Sampling (`1440x900`, Balanced Quality)

| Store Viewpoint | Metric | Before (`lod=off`) | After (Adaptive LOD) | Reduction / Delta | Active LOD Split (`0 / 1 / 2` · Culled) |
|---|---|---:|---:|---:|---|
| **Casual Rack Close-up** (`zone-casual`) | Draw Calls | 776 | **521** | **-32.9%** | `5 / 2 / 26` · 10 culled |
| | Triangles | 122,308 | **29,234** | **-76.1%** | `builtLod0: 5` |
| | Geometries | 614 | **423** | **-31.1%** | |
| **Footwear & Accessory Vitrine** (`zone-footwear`) | Draw Calls | 811 | **548** | **-32.4%** | `5 / 2 / 26` · 9 culled |
| | Triangles | 130,612 | **29,180** | **-77.7%** | `builtLod0: 5` |
| | Geometries | 643 | **438** | **-31.9%** | |
| **Fitting Room Mirror Active** (`zone-fitting-room`) | Draw Calls | 1,052 | **467** | **-55.6%** | `5 / 0 / 28` · 21 culled |
| | Triangles | 164,630 | **34,602** | **-79.0%** | Mirror pass reflects behind-camera room |
| | Geometries | 841 | **621** | **-26.2%** | |
| | Mirror Render Time | 1,770.9 ms | **445.1 ms** *(swGL)* | **-74.9%** | |

---

## 3. Adaptive Distance Thresholds (`src/utils/lodSystem.ts`)

Base thresholds (for `garment` category) plus hysteresis band and per-frame build/cache budgets:

| Profile | `lod1Exit` / `lod1Enter` | `lod2Exit` / `lod2Enter` | Max Streams / Frame | Max Cold `LOD 0` Cache |
|---|---:|---:|---:|---:|
| Desktop High (`hardware GL`) | 6.13m / 7.08m | 13.33m / 14.28m | 3 | 26 |
| Desktop Balanced (`medium`, `hardware GL`) | 4.95m / 5.85m | 10.95m / 11.85m | 2 | 18 |
| Desktop Balanced (`medium`, `software GL`) | 4.55m / 5.45m | 10.35m / 11.25m | 2 | 18 |
| Tablet | 4.20m / 5.00m | 9.60m / 10.40m | 1 | 14 |
| Mobile / Low Quality | 3.43m / 4.18m | 8.03m / 8.78m | 1 | 12 |

*Category distance multipliers*: `footwear` & `accessory` use `0.86x`, `mannequin` uses `1.05x`, and `furniture` uses `1.12x`. Objects on the opposite story floor (`|dy| > 2.45m`) add `+4.2m` effective distance penalty.

---

## 4. Verification Summary

- **Unit Tests**: `npx --yes tsx --test src/utils/*.test.ts` — **45/45 tests passing**, including 6 dedicated `lodSystem.test.ts` specs covering adaptive threshold scaling, hysteresis non-flicker, priority pinning, floor distance penalty, streaming budget ordering, and cold LRU cache eviction.
- **TypeScript & Build**: `tsc --noEmit` (`lint_applet`) and Vite production bundle (`compile_applet`) passed with zero errors.
- **Live Browser Walk & Visual Audit (`playwright-cli`)**:
  - Zero console errors or warnings across entry walk (`KeyW`/`KeyA`), zone navigation, product `KeyF` inspection, Fitting Room mirror mode, and live desktop-to-mobile resize.
  - Visual inspection confirmed 3D contoured silhouettes at `LOD 2` (zero flat rectangles), crisp fabric/stitch detail at `LOD 0`, intact behind-camera reflection in Fitting Room mirrors, and full preservation of store layout and Persian UX.
