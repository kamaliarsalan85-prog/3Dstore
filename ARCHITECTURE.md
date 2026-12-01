# System Architecture

## Overview
ARMAN ATELIER runs as a unified Node.js + Express + Socket.IO + Vite full-stack application listening on port `3000`. Both the 3D boutique and the 2D classic storefront consume the same REST APIs, real-time WebSocket events, cart state, and Firebase user/cart persistence.

```
[ React 19 + Tailwind CSS v4 + Three.js Frontend ]
   ├── StoreContext (Cart, Auth, Route, Socket.IO, 3D Preferences)
   ├── 3D Layer: Store3DView / MannequinViewer / StoreEditor3D
   └── 2D Commerce & Admin: ClassicStoreView / CheckoutView / AdminDashboardView
          │                                │
          ▼ REST (/api/v1/*) + Socket.IO   ▼ Firebase Web SDK
[ Express + Socket.IO Backend (server.ts) ]   [ Firebase Auth + Firestore ]
   ├── storeState (Catalog, Stock Locks, Orders, RBAC, 3D Scene Versions)
   ├── MockPaymentProvider (Idempotent Sandbox Gateway)
   ├── DevelopmentOtpProvider (Iranian Mobile OTP Hash & Rate Limit)
   └── socketManager (Presence, Movement Validation, Room Chat, Scene Sync)
```

## Key Architectural Decisions
- **Server-Authoritative Totals & Inventory**: Client submissions never dictate product prices, discounts, shipping fees, or final totals; `server/storeState.ts` recalculates totals using `calculateServerTotals` and atomically reserves/restores variant stock.
- **Provider Abstractions**:
  - `PaymentProvider` (`MockPaymentProvider` active) isolates currency conversion (Toman → Rial) and idempotent transaction verification.
  - `OtpProvider` (`DevelopmentOtpProvider` active) abstracts SMS gateway integration.
  - `ObjectStorageProvider` (`LocalStorageProvider` active, S3/GCS ready) and `RateLimiter` (`InMemoryRateLimiter` with `REDIS_URL` support).
- **3D Rendering & Software WebGL Resilience**: Dedicated React mount refs keep WebGL contexts isolated from React HUD re-renders; `detectSoftwareWebGL()` automatically disables heavy shadows/antialiasing and paces frames via `scheduleAfterDraw()` on CPU renderers while preserving lighting and `RoomEnvironment` PBR reflections.
- **Asset Strategy**: Six predefined avatars (`AVATAR_PROFILES`) use articulated procedural composite 3D rigs (`procedural_fallback_v1`) structured with stable IDs for straightforward GLB/glTF replacement.
