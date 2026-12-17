# Performance & Rendering Optimization Report (`PERFORMANCE_REPORT.md`)

## 1. Real-Time Mirror Budget & Culling
- **Planar `Reflector` Optimization**:
  - Back-face culling (`tempToCam.dot(tempNormal) <= 0.02`) immediately skips mirrors facing away from the viewer.
  - Range culling skips secondary mirrors beyond `17m` (`22m` for primary Fitting Room mirrors).
  - Far secondary mirrors (`> 8.5m`) automatically render on alternating frames (`minCadence = 2`) with staggered frame parity (`(currentFrame + mirrorIdx) % 2`).
  - Global `isRenderingMirror` lock hides sibling mirrors during any mirror reflection pass, capping mirror passes to <= 1 recursive depth (strictly 0 mirror-in-mirror loops).
- **Adaptive Render Target Resolution**:
  - Software WebGL (SwiftShader/llvmpipe): `256x358`–`320x448`, `multisample: 0`, DPR `1.0`, shadows disabled, `scheduleAfterDraw` paced loop.
  - Hardware GPU `high`: `1024x1382`, `medium`: `512x691`–`768x1037`, `low`: `256x346`–`384x518` (all clamped by `renderer.capabilities.maxTextureSize`).

## 2. Geometry, Texture & Render Loop Discipline
- **Single-Mount WebGL Context**: `Store3DView.tsx` mounts one `THREE.WebGLRenderer` keyed solely by `[graphicsQuality]` with explicit `.dispose()` cleanup on unmount and `mirrorManager.disposeAll()` before every scene rebuild.
- **Zero-Allocation Loop**: Pre-allocated scratch `Vector3`/`Quaternion` instances inside `stepFrame` and `mirrorSystem.ts` eliminate per-frame GC spikes.
- **Automatic Hardware DPR Fallback**: Tracks sustained frame time on hardware GPUs (`slowFramesStreak > 40` at `rawDtSec > 0.055s`) and automatically steps `renderer.setPixelRatio(1)` cleanly without unmounting the scene.
- **Layer Mask Filtering**: Toggles `setObjectLayerRecursive(localRig.root, ...)` only on `cameraMode` or avatar/outfit transitions rather than traversing the rig every frame.
- **No `backdrop-blur` Over WebGL**: HUD overlays and drawers use crisp solid/translucent rgba surfaces avoiding compositor blur passes over `<canvas>`.

## 3. Verified Runtime Telemetry
In headless Chromium (SwiftShader software WebGL) at `1440x900`:
- Viewport state reached `running` reliably on entry.
- Active mirrors rendered inside the Virtual Fitting Room with zero frame crashes or memory leaks across multi-teleport, garment-swap, and route navigation flows.
- Zero external audio/asset 404s (`storeAudio.ts` synthesizes effects via Web Audio API).
