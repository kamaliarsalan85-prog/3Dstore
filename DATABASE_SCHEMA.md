# Database & Persistence Schema

## 1. Firebase Firestore Collections (`firebase-blueprint.json` & `firestore.rules`)
- **`users/{uid}`**: Private user account profile (`uid`, `email`, `fullName`, `phone`, `avatarId`, `cameraMode`, `hideOnlineStatus`, `addresses[]`, `updatedAt`). Owner read/write + Admin read.
- **`publicProfiles/{uid}`**: Multiplayer-safe public projection (`uid`, `displayName`, `avatarId`, `hideOnlineStatus`, `updatedAt`).
- **`carts/{uid}`**: Persistent user cart (`uid`, `items[]`, `discountCode`, `updatedAt`). Owner read/write.
- **`products/{productId}`**: Publicly readable catalog documents; admin-only writes.
- **`orders/{orderId}`**: Customer orders (`userId`, `trackingCode`, `status`, `items[]`, `totalToman`, shipping snapshot); owner/admin read.
- **`reviews/{reviewId}`**: Product reviews with moderation status (`pending`, `approved`, `rejected`).
- **`discounts/{code}`**, **`shippingMethods/{id}`**, **`storeScenes/{sceneId}`**, **`groupSessions/{sessionId}`**, **`auditLogs/{logId}`**, **`roles/{uid}`**: Domain entities protected by `firestore.rules` RBAC checks (`isAdmin()`, `isOwner()`).

## 2. Backend Authoritative Entities (`src/types/domain.ts`)
- **`Product` & `ProductVariantStock`**: `id`, `sku`, `slug`, `nameFa`, `brandName`, `categorySlug`, `priceToman` (integer), `discountPercent`, `variants[]` (`size`, `colorId`, `stock`, `skuSuffix`), `garment3d` (`slot`, `style`, `baseColorHex`, `roughness`, `metalness`).
- **`Order` & `OrderItemSnapshot`**: Immutable line-item price/color/size snapshot at purchase time, `trackingCode`, `paymentRef`, `shipmentTrackingNumber`, `status`.
- **`StoreSceneVersion`**: `versionNumber`, `status` (`draft` | `published` | `archived`), `bounds`, `entryPoint`, `zones[]`, `objects[]` (`type`, `x`, `y`, `z`, `rotationY`, `scaleX/Y/Z`, `collidable`, `productIds[]`).
- **`AdminRole` (9 Roles)**: `super_admin`, `general_admin`, `product_manager`, `inventory_manager`, `order_manager`, `shipping_manager`, `content_manager`, `support`, `moderator`.
