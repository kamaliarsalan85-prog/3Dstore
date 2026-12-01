# Project Status — آرمان استودیو (ARMAN ATELIER)

## Summary
All core full-stack, 3D boutique, virtual mannequin, real-time multiplayer, collaborative group shopping, Persian RTL commerce, RBAC administration, and visual 3D scene editor features are implemented, compiled, linted, unit-tested, and visually verified in headless Chromium.

---

## Implemented & Verified Capabilities

| Area | Status | Notes |
| --- | --- | --- |
| Persian RTL Boutique & Bilingual-Ready Locale | Complete | Full RTL layout, Jalali calendar formatting, Persian numerals, Toman formatting, Arabic/Persian character normalization (`ي`/`ك` → `ی`/`ک`, half-space & diacritic normalization). |
| 3D Interactive Boutique (`Store3DView`) | Complete | Procedural travertine/walnut/bronze architecture, 6 selectable predefined avatars (3 male, 3 female), First-Person (`اول‌شخص`) and Third-Person (`سوم‌شخص`) camera toggle (`C`), `WASD`/Arrow + pointer-drag/touch D-pad movement, AABB collision + slide, raycast product quick-inspect drawer (`E`/click), mini-map (`Tab`), quality presets, and SwiftShader software-WebGL detection. |
| Virtual 3D Mannequin Preview (`MannequinViewer`) | Complete | `OrbitControls` turntable inspection, slot switching (jacket, shirt, trousers, coat, shoes, accessories), live color swatch switching, camera angle presets, size guide modal, and clear physical-fit disclaimer. |
| Classic 2D E-Commerce (`ClassicStoreView`, `ProductDetailView`) | Complete | Normalized search, category/fit/price/in-stock filtering, variants (size/color/stock/SKU), favorites, ratings & moderated reviews, and JSON-LD product metadata. |
| Cart, Checkout & Order Tracking | Complete | Unified backend cart shared between 2D and 3D views, guest and authenticated checkout, server-recalculated totals, coupon validation (e.g. `VELOUR20`), order tracking (`ARM-...`), and inventory deduction on confirmed payment. |
| Multiplayer & Group Shopping | Complete | Socket.IO presence broadcast (with self-avatar filtering), zone tracking, real-time text & emoji chat, active shopper list, collaborative group shopping sessions with invite codes (`GRP-...`), voting, item recommendations, and shared group discount rules. |
| RBAC Administration & 3D Scene Editor | Complete | 9-tab Persian RTL admin dashboard supporting Super Admin, Store Manager, Content/Catalog Admin, Support Admin, and Finance/Operations roles; product/order/review/discount/shipping/role management plus `StoreEditor3D` (`TransformControls` translate/rotate, validation, draft/publish/rollback). |
| Technical SEO & Security Foundations | Complete | `robots.txt`, dynamic `sitemap.xml`, OpenGraph/Twitter meta tags, Product JSON-LD, Zod input validation, security headers, and server-side rate limiting. |

---

## Sandboxed / Development-Mode Integrations (Honest Disclosure)

Per project constraints where external production credentials were not supplied:

1. **Payment Gateway (`MockPaymentProvider`)**:
   - Uses a working server-side `MockPaymentProvider` implementing the `PaymentProvider` interface with idempotency keys and Toman-to-Rial conversion.
   - No real bank card details are collected or stored; ready to plug in Zarinpal/Saman/IDPay adapters behind the same interface.
2. **Mobile OTP (`DevelopmentOtpProvider`)**:
   - Validates Iranian mobile formats (`09...` / `+98...`), stores hashed OTPs with TTL and attempt tracking, and logs/exposes sandbox verification flows without calling a paid SMS gateway.
3. **Shipping Providers**:
   - Implements manual shipping methods, dynamic free-shipping thresholds, and admin status updates alongside a `ShippingProvider` interface ready for Postex/Tipax/Iran Post integrations.
4. **3D Character & Garment Models**:
   - Uses modular procedural Three.js rigs (`boutiqueModels.ts`) rather than external `.glb` downloads so the 3D store works reliably offline/sandboxed; designed for clean `.glb` asset replacement in future drops.
5. **Firebase / Firestore Persistence**:
   - Provisioned with Firebase Auth + Firestore (`firebase-applet-config.json`, `firestore.rules`, `firebase-blueprint.json`) under client-SDK + Express in-memory/REST architecture; `kamaliarsalan85@gmail.com` is bootstrapped as Super Admin in both `firestore.rules` and `server/storeState.ts`, alongside sandbox key `ARMAN-ADMIN-2026` for immediate testing.
