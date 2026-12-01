# REST API & Socket.IO Documentation

Base REST Prefix: `/api/v1`

## Health & SEO
- `GET /api/v1/health` — Returns service status, online player count, active payment & rate-limit adapters.
- `GET /robots.txt`, `GET /sitemap.xml` — Dynamic crawler rules and published product URLs.

## Catalog & Reviews
- `GET /api/v1/categories` — Lists active product categories.
- `GET /api/v1/products` — Supports `q` (Persian normalized), `category`, `brand`, `size`, `color`, `inStock`, `discountedOnly`, `minPrice`, `maxPrice`, `sort`.
- `GET /api/v1/products/search?q=...` — Dedicated normalized search endpoint.
- `GET /api/v1/products/:id` — Fetch product by ID or slug.
- `GET /api/v1/products/:id/reviews` — Fetch approved reviews.
- `POST /api/v1/products/:id/reviews` — Submit new review (`pending` moderation).

## Authentication (OTP) & Shipping / Discounts
- `POST /api/v1/auth/send-otp` — Validates Iranian mobile (`09...`), generates hashed 6-digit OTP (`DevelopmentOtpProvider`).
- `POST /api/v1/auth/verify-otp` — Verifies OTP code and returns verified phone session.
- `GET /api/v1/shipping/methods` — Lists enabled manual shipping methods.
- `POST /api/v1/discounts/validate` — Validates coupon (`VELOUR20`, `ARMAN500`, `GROUP15`) against expiry, usage cap, min order, and group rules.
- `POST /api/v1/cart/quote` — Server-authoritative cart & shipping quote.

## Orders & Simulated Payments
- `POST /api/v1/orders` — Validates cart stock, reserves inventory, creates order with unique `ARM-...` tracking code.
- `GET /api/v1/orders?userId=...` — Lists orders for a user/session.
- `GET /api/v1/orders/track/:trackingCode` — Public tracking lookup.
- `POST /api/v1/orders/:id/cancel` — Cancels eligible orders and restores stock.
- `POST /api/v1/payments/create` — Initializes idempotent `MockPaymentProvider` transaction.
- `POST /api/v1/payments/callback` — Processes `success` / `failed` / `cancelled` gateway outcome.
- `POST /api/v1/payments/verify` — Verifies transaction status.

## 3D Scenes & Group Shopping
- `GET /api/v1/store/scene` — Returns active published 3D scene version.
- `GET /api/v1/store/scenes` — Lists all scene versions.
- `POST /api/v1/group-shopping`, `GET /api/v1/group-shopping`, `POST /api/v1/group-shopping/join/:inviteCode`, `POST /api/v1/group-shopping/:id/products`, `POST /api/v1/group-shopping/:id/votes`.

## Administration & RBAC
- `POST /api/v1/admin/login` — Authenticates admin email or sandbox key (`ARMAN-ADMIN-2026`).
- `GET /api/v1/admin/dashboard` — Aggregated KPIs, orders, inventory, reviews, discounts, shipping, audit logs, and scenes.
- `POST/PATCH/DELETE /api/v1/admin/products...` — Product and stock CRUD.
- `PATCH /api/v1/admin/orders/:id` — Status progression, shipment tracking number, and refund stock restoration.
- `PATCH /api/v1/admin/reviews/:id`, `POST/PATCH /api/v1/admin/discounts...`, `PATCH /api/v1/admin/shipping/:id`.
- `GET/POST /api/v1/admin/users...`, `PATCH /api/v1/admin/customers/:uid/restrict`.
- `POST /api/v1/admin/store/scenes`, `POST /api/v1/admin/store/scenes/:id/publish`, `POST /api/v1/admin/store/scenes/:id/rollback`.

## Socket.IO Events (`/socket.io`)
- Client → Server: `player:join`, `player:updateProfile`, `player:move`, `chat:send`, `product:recommend`.
- Server → Client: `presence:state`, `player:moved`, `chat:history`, `chat:message`, `product:highlighted`, `group:updated`, `scene:updated`.
