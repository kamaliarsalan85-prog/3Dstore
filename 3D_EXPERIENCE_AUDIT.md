# 3D Experience Audit — Arman Atelier (Neo-Tokyo Luxury Anime Streetwear Boutique)

## 1. Existing Architecture
- **Stack & Runtime**: React 19 (`19.2.4`), TypeScript (`5.9.3`), Vite (`8.3.0`), Tailwind CSS v4, Express (`4.21.2`) + Socket.IO (`4.8.4`) (`server.ts`), Firebase Auth + Firestore (`13.4.0`).
- **3D Engine**: Imperative Three.js (`three@^0.187.0` + `@types/three@^0.187.0`) mounted once inside a React ref (`useEffect(..., [graphicsQuality])`). React Three Fiber is **not** installed and should not be introduced unnecessarily.
- **Core 3D Modules**:
  - `src/components/three/Store3DView.tsx` — Main 3D store runtime, input/raycasting, movement loop, HUD, Quick-Inspect drawer, Wardrobe modal, Store Mini-Map.
  - `src/three/storeArchitecture.ts` — Static two-story architectural shell (31m x 31m Nero Marquina marble floor, fluted walnut slats, double-height atrium columns, suspended ceiling LED frames, upper mezzanine decks with glass railings, left architectural staircase, right proximity-activated smart escalator, crimson Japanese Maple tree, and configurable artwork panels).
  - `src/three/boutiqueModels.ts` — Sculpted avatar rig (`createAvatarRig`), realistic anatomical mannequins (`createDressedMannequin`), garment racks, glass vitrines, shelving, display tables, checkout counter, bonsai planters, and current placeholder mirrors.
  - `src/three/storeLighting.ts` — 5 lighting presets (`neo_tokyo_atrium`, `neo_tokyo_crimson`, `warm_gallery`, `evening_cinematic`, `daylight_minimal`).
  - `src/three/cinematicCamera.ts` — CatmullRom spline-based automated camera tour (`V`).
  - `src/three/softwareGl.ts` — Software WebGL detection (`SwiftShader`/`llvmpipe`), `RoomEnvironment` PMREM setup, and frame throttling helper (`scheduleAfterDraw`).
  - `src/components/three/MannequinViewer.tsx` — Standalone `/mannequin` OrbitControls product try-on view.
  - `src/components/three/StoreEditor3D.tsx` — Admin 3D scene layout & artwork editor with draft/publish/rollback.
  - `src/utils/collision3d.ts` — 2-floor collision solver, AABB object/column/balustrade colliders, stair & escalator ramp elevation solver, upper-floor walkable zone bounds.
  - `src/utils/escalator.ts` — Proximity sensor & ride progression logic for the right-wing escalator.

---

## 2. Current Rendering Pipeline
1. `WebGLRenderer` mounts into `canvasMountRef` (`antialias: !isSoftwareGl`, `ACESFilmicToneMapping`, `PCFSoftShadowMap` when hardware WebGL + quality > `low`).
2. `applyStudioEnvironment(renderer, scene)` generates a PMREM `RoomEnvironment` texture for PBR reflections.
3. Static store architecture (`shellGroup`) and dynamic scene furniture (`dynamicGroup`) are added to `scene`.
4. `localRig` (user avatar) and `remoteRigs` (multiplayer users) are added directly to `scene` on default Layer `0`.
5. Every frame (`requestAnimationFrame` on GPU or `scheduleAfterDraw` fenceSync on Software GL):
   - Updates escalator animation, player movement & collision, `animateAvatarRig`, camera position (`first_person` / `third_person` / `cinematic`), remote player interpolation, throttled HUD telemetry (`<= 10Hz`), and executes a single `renderer.render(scene, camera)` pass.

---

## 3. Existing Movement System
- **Displacement**: Instantaneous (`dx = dir * speed * dt`) with no acceleration, deceleration, momentum, or speed ramp between `idle`, `walk`, and `run`.
- **Avatar Facing**: In `Store3DView.tsx`, `localRig.root.rotation.y` snaps directly to `pState.yaw + Math.PI` with zero angular smoothing or movement-direction alignment in third-person mode.
- **Camera Behavior**:
  - `first_person`: Lerped directly to `(pState.x, pState.y + 1.68, pState.z)`.
  - `third_person`: Hard offset `-forwardVec * 3.2`, clamped only to outer `bounds` (`minX..maxX`, `minZ..maxZ`). It does **not** collide against interior walls, columns, racks, or stairs, allowing the third-person camera to clip inside solid fixtures or behind walls.
- **Animation**: `animateAvatarRig` handles `'idle' | 'walk' | 'run' | 'inspect'` with basic sinusoidal limb swing. There is no `start_walk`, `start_run`, `turn`, `stop`, or arm-raise/wave test gesture, and footstep/interaction audio does not exist yet.
- **Spatial Collision**: `resolvePlayerMovement3D` handles 2-floor elevation, stair/escalator ramps, balustrade side guards, and upper-deck guardrail confinement cleanly.

---

## 4. Existing Reflection Implementation (Root Cause Analysis)
Currently in `src/three/boutiqueModels.ts` (lines 1447–1456):
```ts
} else if (obj.type === 'mirror') {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.35, 0.08), bronzeMat);
  frame.position.y = 1.175;
  group.add(frame);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 2.2),
    new THREE.MeshStandardMaterial({ color: '#DCE3E8', roughness: 0.08, metalness: 0.88 }),
  );
  glass.position.set(0, 1.175, 0.045);
  group.add(glass);
}
```
### Why the Avatar Cannot Be Seen in Mirrors (5 Distinct Root Causes):
1. **Fake Non-Planar Reflection Material**: Mirror objects are simple `MeshStandardMaterial` metallic planes sampling only the static `RoomEnvironment` PMREM cubemap (`envMap`). Dynamic meshes—including the player avatar, nearby shoppers, moving escalator steps, and store displays—are completely absent from the reflection.
2. **First-Person Avatar Hidden**: In `Store3DView.tsx` line 692:
   ```ts
   localRig.root.visible = !isCinematic && cameraModeRef.current === 'third_person';
   ```
   When playing in `first_person` mode, `localRig.root.visible` is `false`. Even if a real `Reflector` render target were added, the player's own avatar would remain invisible in mirrors unless rendered into a dedicated mirror layer or toggled visible during mirror render passes!
3. **Missing Subtle Facial Landmarks on Avatar**: `createAvatarRig` builds a sphere head and hair cap without facial orientation cues (eyes/brows/nose bridge), making it harder to verify front vs. back reflection direction in mirrors.
4. **No Ground-Floor Mirror / Dedicated Fitting Room Bay**: Both existing mirrors (`obj-upper-mirror-vip-right`, `obj-upper-mirror-left-wing`) are on the 2nd floor (`y = 4.35`). There is no full-length ground-floor Fitting Room mirror bay easily accessible right after entering the store.
5. **No Mirror-to-Mirror Recursion Prevention**: Standard Three.js `Reflector` hides only *itself* (`scope.visible = false`) during its `onBeforeRender`, not *other* active mirrors, risking nested multi-mirror recursion or blank textures if two mirrors face each other.

---

## 5. Identified Bugs & UX Gaps
1. **Mirrors are purely static metallic surfaces** — no real-time planar reflection of avatar, clothes, movement, or store environment.
2. **Product raycasting ignores walls/distance occlusion** (`Store3DView.tsx` lines 523–537): `raycaster.intersectObjects(interactableMeshesRef.current, true)` skips architectural shell walls/columns/floors, so clicking toward a wall or across the atrium can select an occluded display far away or on another floor.
3. **Mirrors are non-interactive** (`productIds: []` & ignored by `E` / click prompt) — there is no "Press E to use Fitting Mirror" / in-store Fitting Room inspection camera & outfit try-on workflow.
4. **Third-person camera clips through architectural columns/shelves/balcony edges** when backing near walls or furniture.
5. **Abrupt start/stop motion & snapping avatar rotation** instead of realistic human inertia, turn smoothing, and stride blending.
6. **Entry & Loading Experience**: `AvatarSelectorModal` jumps straight into an active WebGL mount without hardware/capability guidance, mirror/quality readiness feedback, or a clean loading progress transition.
7. **HUD & Controls**: Top-left bar has many buttons wrapping across narrow/tablet screens, lacks an audio mute button and mirror/raise-arm action, and mobile navigation relies on tiny D-pad buttons rather than a smooth touch joystick + dedicated contextual action button.
8. **Admin 3D Editor lacks Mirror Configuration**: Admins can place a `mirror`, `x/y/z`, and `rotationY`, but cannot configure mirror dimensions, frame style, reflection quality/profile, enable/disable toggle, or zone assignment.

---

## 6. Performance Bottlenecks & Risks
- Adding multiple real-time `Reflector` render targets (`render scene per mirror per frame`) can multiply draw calls and GPU fill-rate—especially on Software WebGL (`SwiftShader`) or mobile devices.
- Mitigation plan:
  - Adaptive `Reflector` render-target resolution (`high: 1024`, `medium: 512`, `low / mobile / isSoftwareGl: 256` clamped to `renderer.capabilities.maxTextureSize`).
  - Distance + facing + frustum culling + throttled update cadence for secondary/distant mirrors (every 2–4 frames when >9m away or oblique, 60fps live when facing & near).
  - Single-level recursion guard (`isRenderingMirror`) hiding all mirror planes during any mirror pass.
  - Strict `renderTarget.dispose()`, `material.dispose()`, `geometry.dispose()` on dynamic rebuilds and unmount.
- Static shadow map size & draw call count remain bounded; runtime telemetry collector (`fps`, `frameTimeMs`, `drawCalls`, `geometries`, `textures`, `activeMirrors`) tracks efficiency internally and supports adaptive quality downgrade if sustained FPS drops.

---

## 7. Required Improvements
1. **Phase 2**: Implement real-time planar mirror subsystem (`src/three/mirrorSystem.ts`) using `THREE.Reflector`, neutral-silver fashion mirror shader, `MIRROR_ONLY_LAYER` (Layer 2) so first-person avatars reflect cleanly without clipping the main first-person camera, recursion guard, adaptive resolution, ground-floor Virtual Fitting Room zone with full-length mirrors, and upgraded 2nd-floor mirrors.
2. **Phase 3**: Implement frame-rate-independent movement physics + smoothing (`src/utils/movementController.ts`), smooth 3rd-person velocity turning, 3rd-person camera occlusion solver against walls/fixtures, richer `animateAvatarRig` (`idle`, `start_walk`, `walk`, `start_run`, `run`, `turn`, `stop`, `inspect`, `wave`), facial landmarks on avatars, and muteable procedural Web Audio footsteps/clicks (`src/utils/storeAudio.ts`).
3. **Phase 4**: Distance + line-of-sight occluded raycasting (`src/utils/interaction3d.ts`), contextual `Press E` prompt for products AND mirrors/fitting room, dedicated interactive Fitting Room mirror mode (orbit/angle presets `Front / Side / Back / Free`, arm-raise mirror test `H`, instant outfit swap while watching live reflection).
4. **Phase 5 & 6**: Architectural polish inside Fitting Room bay, hardware/capability/quality entry card + staged WebGL initialization progress overlay, streamlined HUD, mobile touch virtual joystick + contextual action button.
5. **Phase 7**: Optional `mirrorConfig` on `StoreSceneObject` + mirror controls in `StoreEditor3D.tsx` + new "Add Mirror" admin action.
6. **Phase 8 & 9**: Performance verification, unit tests (`movementController.test.ts`, `interaction3d.test.ts`), `compile_applet`, `lint_applet`, and headless Chromium visual/functional testing.

---

## 8. Files That Need Modification or Creation
- **New Files**:
  - `src/three/mirrorSystem.ts` — Real-time planar `Reflector` manager, adaptive resolution, layer/first-person visibility, recursion guard, disposal.
  - `src/utils/movementController.ts` & `src/utils/movementController.test.ts` — Smooth velocity/inertia, turn interpolation, animation state machine, camera occlusion helper.
  - `src/utils/interaction3d.ts` & `src/utils/interaction3d.test.ts` — Ray/line-of-sight wall occlusion & distance-gated product/mirror targeting.
  - `src/utils/storeAudio.ts` — Lightweight procedural Web Audio synthesizer for footsteps & UI interactions with mute toggle.
  - Documentation deliverables: `3D_EXPERIENCE_AUDIT.md`, `MIRROR_IMPLEMENTATION.md`, `MOVEMENT_SYSTEM.md`, `UX_IMPROVEMENTS.md`, `PERFORMANCE_REPORT.md`, `TEST_REPORT.md`, `PROJECT_STATUS.md`.
- **Modified Files**:
  - `src/types/domain.ts` — Optional `mirrorConfig` on `StoreSceneObject`, extended avatar animation states (`start_walk`, `start_run`, `turn`, `stop`, `wave`) mapped safely for multiplayer compatibility.
  - `src/data/seedCatalog.ts` — Ground-floor Virtual Fitting Room zone (`zone-fitting-room`) + full-length mirrors + upgraded mirror metadata on existing mirrors.
  - `src/three/boutiqueModels.ts` — Subtle avatar facial landmarks, smooth multi-state `animateAvatarRig` + arm-raise/wave motion, framed mirror construction delegation.
  - `src/three/storeArchitecture.ts` — Fitting room architectural alcove framing & lighting accents.
  - `src/components/three/Store3DView.tsx` — Integrated mirror system, `MIRROR_ONLY_LAYER` camera mask, smooth movement/camera collision, LOS interaction, Fitting Room mirror mode UI, staged loading overlay, streamlined HUD, audio toggle, mobile joystick.
  - `src/components/three/AvatarSelectorModal.tsx` — Hardware/WebGL capability & quality preset selector integrated cleanly into entry flow.
  - `src/components/three/StoreEditor3D.tsx` — Mirror creation & `mirrorConfig` inspector controls (width, height, frame style, reflection profile, enabled, roomZoneId).

---

## 9. Potential Compatibility Problems & Mitigations
1. **Multiplayer Schema Compatibility**: `MultiplayerPlayer.animState` is typed `'idle' | 'walk' | 'run' | 'inspect'` on the Socket.IO server (`server/socketManager.ts`). We will map rich local animation states (`start_walk`, `turn`, `stop`, `wave`) cleanly to network-safe coarse states (`walk`, `run`, `inspect`, `idle`) when calling `emitPlayerMove`, preserving zero server breaking changes.
2. **Reflector + `ACESFilmicToneMapping` + `SRGBColorSpace`**: `THREE.Reflector` renders to a `HalfFloatType` target and runs `#include <tonemapping_fragment>` + `#include <colorspace_fragment>` in its shader, while its default `blendOverlay` darkens shadows/highlights. Replacing `blendOverlay` with calibrated linear mirror tint (`vec3(0.95, 0.96, 0.98)`) preserves crisp true-to-life garment colors.
3. **Reflector `getReflectionCamera` Layer Sync**: `Reflector` clones `camera` once per camera instance in `_reflectionCameras`. If we switch between `first_person` and `third_person` on the same `camera`, the cached `reflectionCamera` retains old layers unless we explicitly sync `reflectionCamera.layers.mask = (camera.layers.mask | (1 << MIRROR_ONLY_LAYER))` before `Reflector.onBeforeRender` runs!
4. **Software WebGL (`SwiftShader`)**: High MSAA (`samples: 4`) or huge `1024x1024` render targets can slow down or fail MSAA on some software contexts. Setting `multisample: isSoftwareGl || quality === 'low' ? 0 : 2` and `textureWidth/Height = 256` on `isSoftwareGl` keeps Chromium rendering both fast and visually accurate.
