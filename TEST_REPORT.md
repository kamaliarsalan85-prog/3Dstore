# Verification & Test Report (`TEST_REPORT.md`)

## 1. Automated Unit Tests (`node:test` via `tsx --test src/utils/*.test.ts`)
- **Total Suites / Cases**: **35 passed, 0 failed**
  - `collision3d.test.ts` (8 tests): rack slide collision, room bounds, staircase ascent/descent, balcony guardrail retention, floor-isolated colliders, right escalator ascent & void prevention.
  - `escalator.test.ts` (4 tests): idle standby, ground/2nd-floor proximity activation, full bidirectional automated conveyance.
  - `movementController.test.ts` (4 tests): angle normalization, exponential locomotion acceleration/braking, `walk`/`run`/`stop`/`wave` transitions, footstep cadence events, 3rd-person velocity-aligned turning, camera occlusion pullback against columns/walls.
  - `interaction3d.test.ts` (2 tests): 3D slab ray-AABB occlusion (`hasLineOfSight` blocking tall walls while permitting low plinths), contextual distance + LOS + facing alignment across products and mirrors.
  - `commerce.test.ts` (3 tests), `deviceDetection.test.ts` (3 tests), `firebaseConfig.test.ts` (4 tests), `outfit.test.ts` (3 tests), `persian.test.ts` (4 tests).

## 2. Static Typechecking & Production Build
- `npm run lint` (`tsc --noEmit`): **Passed (0 errors)**
- `compile_applet` (Vite client + production bundle): **Passed**

## 3. Live Headless Chromium End-to-End Verification (`playwright-cli`)
Verified against live Express + Vite server (`http://localhost:3000`):
1. **Entry Flow (`r1-entry.png`)**: `AvatarSelectorModal` displays 6 avatar profiles, WebGL/device capability detection, and quality selector (`پایه / متعادل / بالا`).
2. **1st-Person Mirror Reflection (`r4-mirror-fp-fixed.png`)**: Standing in front of `obj-fitting-mirror-ground`, `MIRROR_ONLY_LAYER` renders the dressed avatar's body, face, outfit, raised right arm (`KeyH`), and full store interior live in the mirror without camera clipping.
3. **Virtual Fitting Room Studio (`r5-fitting-studio-outfit.png` & `r8-fitting-drawer-clean.png`)**: `contextual-interact-btn` opens `fitting-mirror-panel` cleanly below the top bar; equipping a Charcoal Overcoat (`پرو`), toggling 1st/3rd person (`C`), rotating body angles, and waving (`H`) update immediately inside the live mirror.
4. **2nd-Floor VIP Balcony & Signage (`r6-upper-vip.png` & `r9-upper-vip-sign.png`)**: Teleporting to `zone-upper-vip-right` lands on the 2nd floor (`y = 4.35`) with glass balustrades, mannequins, VIP mirror, and forward-readable dual-sided Persian zone signage.
5. **Mobile Responsive Layout (`r10-mobile-clean.png`)**: At `390x844`, the circular touch joystick (`mobile-joystick`) and bottom-left `ToastContainer` stay cleanly separated without overlap.
6. **Multi-Page Routes**: `/shop`, `/mannequin` (WebGL `<canvas>` active), and `/admin` all rendered cleanly.
7. **Console & Network**: **0 console errors, 0 warnings, and 0 HTTP 4xx/5xx responses** across `/api/v1/*` and Firestore channels.
