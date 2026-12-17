# UX, Interaction & Responsive Design Improvements (`UX_IMPROVEMENTS.md`)

## 1. Hardware Capability Detection & Staged Onboarding
- **Entry Modal (`AvatarSelectorModal.tsx`)**: Detects WebGL support, Software WebGL (`SwiftShader`/`llvmpipe`) vs hardware GPU, and device category (`desktop | tablet | mobile`), recommending an optimal quality preset (`low | medium | high`) before entering the 3D boutique.
- **Staged Loading Overlay (`Store3DView.tsx`)**: Displays progress stages (`آماده‌سازی موتور رندر` -> `ساخت معماری و نورپردازی` -> `راه‌اندازی آینه‌های بلادرنگ و آواتار`) and dismisses automatically once the first frame completes.

## 2. Distance + Line-of-Sight Occluded Interaction (`/src/utils/interaction3d.ts`)
- **Slab Ray-AABB Occlusion (`hasLineOfSight`)**: Both proximity prompts (`E` / bottom center action button) and direct pointer clicks raycast against `[...interactableMeshes, arch.shellGroup]` and verify clear chest/eye-level line of sight against tall colliders (`collidersRef`), preventing accidental selection of items behind walls, pillars, or partitions.
- **Mirror + Product Contextual Awareness (`findContextualInteractable`)**: Surfaces contextual prompts for both display fixtures (`productIds.length > 0`) and live mirrors (`type === 'mirror'`) weighted by distance and camera facing alignment.

## 3. Virtual Fitting Room Mirror Studio (`Store3DView.tsx`)
- **Dedicated Alcove**: Ground-floor southwest fitting studio (`zone-fitting-room`) with fluted walnut backdrop, bronze-trimmed standing pad, overhead lighting, and `1.95m x 2.42m` live mirror.
- **Non-Obstructing Studio Panel (`fitting-mirror-panel`)**: Positioned below the top control bar (`top-16 bottom-4 left-4`) leaving the center mirror completely open. Supports:
  - Raised-arm reflection test (`KeyH` / `بالا بردن دست`)
  - Instant camera toggle (`KeyC`: 1st-person / 3rd-person inside live mirror)
  - 45° left/right body turntable rotation (`fittingSpinOffsetRef`) to inspect front, side, and back prints
  - One-click quick garment try-on (`پرو`) and direct Add-to-Cart while watching the live mirror update.

## 4. Streamlined HUD, Audio & Mobile Touch Controls
- **Single-Row Desktop Controls (`1440px`)**: Compact dark/ivory architectural buttons with zero `backdrop-blur` over `<canvas>`.
- **Procedural Audio (`storeAudio.ts`)**: Synthesizes soft marble footsteps, subtle click feedback, and fitting-room chime via Web Audio API with zero external audio fetches and a one-click mute toggle (`Volume2`/`VolumeX`).
- **Mobile Circular Touch Joystick**: Smooth pointer-captured analog joystick (`data-testid="mobile-joystick"`) in bottom-right paired with responsive toast sizing (`ToastContainer.tsx`) so alerts never collide with movement controls on `390x844` screens.
- **Dual-Sided Zone Signage**: Ground and 2nd-floor floating zone signs use opposing `FrontSide` planes so Persian typography reads cleanly from both sides.
