# Real-Time Planar Mirror Implementation (`MIRROR_IMPLEMENTATION.md`)

## 1. Architecture Summary
All boutique mirrors (`StoreSceneObject.type === 'mirror'`) render true live planar reflections using `THREE.Reflector` (`three/examples/jsm/objects/Reflector.js`), managed centrally by `/src/three/mirrorSystem.ts` (`createMirrorSystemManager`). No cube maps, static screenshots, or metallic placeholder planes are used in the live 3D store.

## 2. Why Mirrors Reflect Local Avatars in Both 1st-Person and 3rd-Person
Prior to V2, `localRig.root.visible` was forced to `false` in `first_person` mode so the local head/torso would not clip the first-person camera, which also hid the local avatar from mirrors.

V2 resolves this cleanly using Three.js camera layer masks:
- `MIRROR_ONLY_LAYER = 2` is exported from `/src/three/mirrorSystem.ts`.
- In `Store3DView.tsx`, the main viewer `PerspectiveCamera` enables Layer `0` and disables `MIRROR_ONLY_LAYER`.
- When `cameraMode === 'first_person'`, `localRig.root.visible` stays `true` and `setObjectLayerRecursive(localRig.root, MIRROR_ONLY_LAYER)` moves the dressed avatar onto Layer 2.
- Inside each mirror's `reflector.onBeforeRender` hook, the planar `reflectionCam` receives `reflectionCam.layers.mask = cameraRef.layers.mask | (1 << MIRROR_ONLY_LAYER)`, rendering both Layer `0` (world, racks, mannequins, remote shoppers) AND Layer `2` (the local user avatar, face landmarks, worn garments, and raised-arm `wave` animation).
- When `cameraMode === 'third_person'`, `localRig.root` is set to Layer `0` so both the main camera and all mirrors render it.

## 3. Linear Calibrated Fashion Mirror Shader
Three.js's built-in `ReflectorShader` uses `blendOverlay`, which crushes dark streetwear fabrics and introduces sepia contrast clipping under `ACESFilmicToneMapping`. `FASHION_MIRROR_SHADER` in `/src/three/mirrorSystem.ts` samples `texture2DProj(tDiffuse, vUv)` linearly (`reflected = clamp(base.rgb * color, 0.0, 5.0)`) and chains `<tonemapping_fragment>` + `<colorspace_fragment>` for accurate fabric tone reproduction.

## 4. Recursion Prevention, Culling & Lifecycle Disposal
- **Recursion Guard**: A manager-wide `isRenderingMirror` flag prevents nested mirror passes. While any active mirror renders, every other registered `Reflector` is temporarily hidden (`other.visible = false`) inside `try/finally`, eliminating mirror-into-mirror infinite loops.
- **Distance & Back-Face Culling**: Mirrors behind the viewer (`tempToCam.dot(tempNormal) <= 0.02`) or beyond range (`22m` for fitting mirrors, `17m` for decorative mirrors) skip their reflection pass. Secondary mirrors beyond `8.5m` step at half cadence (`minCadence = 2`).
- **Adaptive Render Target Sizing**: `resolveRenderTargetSize` clamps dimensions to `renderer.capabilities.maxTextureSize` (`1024x1382` on High, `512x691`–`768x1037` on Medium, `256x346`–`384x518` on Low, `256x358`–`320x448` with `multisample: 0` on Software WebGL).
- **GPU Disposal**: `mirrorManager.disposeAll()` calls `reflector.dispose()` and frees all mirror plinth/border/LED geometries before every dynamic scene rebuild and on component unmount.

## 5. Store Mirrors & Virtual Fitting Studio
Seeded real-time mirrors in `/src/data/seedCatalog.ts`:
- `obj-fitting-mirror-ground`: Hero Fitting Studio Mirror (`1.95m x 2.42m`) in the ground-floor Virtual Fitting Room Alcove (`zone-fitting-room`, `x: -14.3, z: 9.6`).
- `obj-ground-mirror-right`: Ground-floor Casual Wing full-length mirror (`x: 14.3, z: 7.4`).
- `obj-upper-mirror-vip-right` & `obj-upper-mirror-left-wing`: Two 2nd-floor balcony mirrors (`y = 4.35`).
- Admins can also add, resize, restyle (`bronze | obsidian | frameless`), toggle, and configure reflection profiles in `StoreEditor3D.tsx`.
