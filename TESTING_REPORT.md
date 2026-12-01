# Testing Report — آرمان استودیو (ARMAN ATELIER)

## 1. Automated Unit Tests (`node:test`)
- **Runner**: `npx --yes tsx --test src/utils/persian.test.ts src/utils/commerce.test.ts src/utils/collision3d.test.ts`
- **Status**: **10 / 10 passed (0 failed, 0 skipped)** after latest code edits.
- **Coverage**:
  - `src/utils/collision3d.test.ts`:
    - `resolvePlayerMovement` blocks rack penetration and slides along the unblocked axis.
    - `resolvePlayerMovement` clamps player bounds inside showroom walls.
    - `findNearestInteractable` selects the closest fixture within interaction radius.
  - `src/utils/commerce.test.ts`:
    - `calculateDiscountedUnitPrice` computes exact integer Toman pricing.
    - `calculateServerTotals` verifies subtotal, coupon, group discount, and free-shipping threshold math.
    - `calculateServerTotals` blocks overselling when variant stock is insufficient.
  - `src/utils/persian.test.ts`:
    - `normalizePersianText` normalizes Arabic forms (`ي`/`ك`), diacritics, and half-spaces.
    - `formatToman` formats integer amounts with Persian digits.
    - `isValidIranianMobile` validates and normalizes `09...` and `+98...` numbers.
    - `toJalaliDate` converts Gregorian dates accurately to Jalali strings.

---

## 2. Build & Static Type Checks
- **TypeScript (`npm run lint` / `tsc --noEmit`)**: Passed (`exit code 0`, zero errors) after final code edits.
- **Production Bundle (`compile_applet` / `vite build`)**: Passed after final code edits.

---

## 3. Headless Chromium Visual & Functional Verification (`playwright-cli`)

### Round 1 — Core Journeys (1440×900)
- **Avatar Selection Gate**: Verified 6 selectable avatar cards (3 male, 3 female) render cleanly in Persian RTL modal (`r1-avatar-gate.png`).
- **3D Boutique Entry**: Verified travertine floor, central runway carpet, brass/walnut clothing racks, hero mannequins, signage, and zero console/network errors (`r1-3d-boutique.png`).
- **Classic 2D Storefront**: Verified editorial hero, 12 menswear product cards, normalized search & category filtering, and zero console errors (`r1-classic-shop.png`).
- **Virtual 3D Mannequin**: Verified `OrbitControls` mannequin viewer and garment/color controls (`r1-mannequin.png`).
- **Checkout & Simulated Payment**: Verified coupon application (`VELOUR20`), `MockPaymentProvider` redirect, payment confirmation, and order receipt generation (`ARM-767710-775`, `r1-gateway.png`, `r1-receipt.png`).
- **Admin Dashboard & 3D Scene Editor**: Verified sandbox login (`ARMAN-ADMIN-2026`), KPI dashboard, and interactive `TransformControls` inside `StoreEditor3D` (`r1-admin.png`, `r1-admin-3d-editor.png`).

### Round 2 — Group Shopping, Responsive Mobile & Defect Discovery
- **Group Shopping (`/group-shopping`)**: Created session `"ست مهمانی پاییزه"`, verified invite code generation (`GRP-C03NN`), and added recommendation item `"پالتو پشمی ذغالی دوخت آتلیه"`.
- **Mobile Layout (390×844)**: Verified classic shop viewport responsiveness (`scrollWidth === 390`, `innerWidth === 390`, zero horizontal overflow, zero console errors; `r2-mobile-shop.png`).
- **Defect Caught & Fixed**: Caught `KeyC` Third-Person camera toggle tearing down the WebGL context and showing a duplicate local avatar (`r2-3d-boutique.png`). Fixed in `src/store/StoreContext.tsx` and `src/components/three/Store3DView.tsx` using stable `useRef` callbacks, `mySocketId` filtering, and initial `entryPoint` camera placement, plus back-wall signage fitting in `src/three/proceduralTextures.ts`.

### Round 3 — Post-Fix Verification (1440×900 on `?autostart=1`)
- **First-Person 3D Walkthrough**: Walked forward with `KeyW`; verified crisp `"آرمان استودیو · ARMAN ATELIER"` back-wall sign (no clipping), clear aisle, zone banners, and `۱ آنلاین` HUD indicator (`r3-3d-firstperson.png`).
- **Third-Person Camera Toggle (`KeyC`)**: Verified smooth transition without WebGL reload; confirmed single local avatar centered on the boutique runway facing `-Z` mannequins and checkout counter, and HUD label toggled cleanly to `سوم‌شخص (C)` (`r3-3d-thirdperson.png`).
- **Console / Runtime Health**: Verified `Errors: 0, Warnings: 0` across browser sessions.
