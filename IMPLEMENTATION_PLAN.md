# Implementation Plan

## Phase 1: Domain Foundation & Localization Utilities
- Defined shared TypeScript domain models (`src/types/domain.ts`) covering products, variants, orders, payments, shipping, discounts, 6 avatars, RBAC roles, multiplayer presence, group sessions, and versioned 3D scenes.
- Implemented Persian RTL utilities (`src/utils/persian.ts`), server-authoritative pricing & stock math (`src/utils/commerce.ts`), and 2D/3D AABB sliding collision math (`src/utils/collision3d.ts`) backed by `node:test` unit suites.

## Phase 2: Backend Services, Database & Real-Time Layer
- Provisioned Firebase Firestore and Firebase Authentication (`firebase-applet-config.json`, `firestore.rules`, `firebase-blueprint.json`, `src/lib/firebase.ts`).
- Implemented Express `/api/v1/*` APIs (`server.ts`, `server/storeState.ts`) with Zod request validation, SEO endpoints (`/robots.txt`, `/sitemap.xml`), `MockPaymentProvider`, `DevelopmentOtpProvider`, `ObjectStorageProvider`, and Socket.IO multiplayer/chat rooms (`server/socketManager.ts`).

## Phase 3: 3D Boutique, Mannequin & Visual Scene Editor
- Built procedural PBR textures (`src/three/proceduralTextures.ts`), articulated procedural avatars and layered mannequin/furniture builders (`src/three/boutiqueModels.ts`), and software-WebGL detection/pacing (`src/three/softwareGl.ts`).
- Implemented `AvatarSelectorModal`, `Store3DView`, `MannequinViewer`, and `StoreEditor3D`.

## Phase 4: E-Commerce Storefront, Checkout, Social & Admin UI
- Implemented `ClassicStoreView`, `ProductDetailView`, `CartDrawer`, `CheckoutView`, `OrderTrackView`, `AccountView`, `GroupShoppingView`, `AuthModal`, `ChatAndGroupDrawer`, and `AdminDashboardView`.

## Phase 5: Verification & Documentation
- Executed unit tests (`npx --yes tsx --test`), TypeScript lint (`npm run lint`), Vite production build (`npm run build`), and multi-round headless Chromium browser verification via `playwright-cli`.
