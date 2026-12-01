# ARMAN ATELIER — Project Overview

**ARMAN ATELIER (آرمان استودیو)** is a full-stack, Persian RTL (with English extensibility) interactive 3D men's fashion e-commerce platform combining a Three.js walkthrough boutique with a classic 2D e-commerce storefront, real-time Socket.IO multiplayer & chat, virtual 3D mannequin try-on, collaborative group shopping, RBAC administration, and a visual 3D store layout editor.

## Core Capabilities
1. **Interactive 3D Boutique (`/`)**:
   - Six predefined selectable avatars (3 male, 3 female) stored in user preferences.
   - First-Person default camera and Third-Person toggle (`C`), `WASD`/Arrow movement, `Shift` sprint, `E` product inspection, `Tab` store map, `ESC` escape, and mobile touch controls.
   - Raycast click and proximity prompt inspection opening a live Product Quick-Inspect Drawer connected to the shared cart, mannequin viewer, and multiplayer room recommendations.
   - Automatic WebGL support detection with graceful fallback to the Classic 2D Storefront and software-WebGL performance pacing.
2. **Classic 2D Storefront (`/shop`, `/product/:slug`)**:
   - Editorial menswear landing, 9 product categories, 12 curated menswear items, Persian/Arabic character-normalized search, multi-attribute filters, sorting, favorites, recently viewed history, reviews, and Schema.org JSON-LD metadata.
3. **Virtual 3D Mannequin Try-On (`/mannequin`)**:
   - Real-time layered garment switching (`outerwear`, `top`, `bottom`, `footwear`), color swatch updates, camera angle presets, size guide modal, explicit visual fit disclaimer, and whole-outfit cart additions.
4. **Multiplayer, Chat & Collaborative Group Shopping (`/group-shopping`)**:
   - Real-time Socket.IO player synchronization and room chat with emoji quick-actions.
   - Shareable invite-code group sessions, item voting, automatic group discount, and unified checkout.
5. **Commerce, Simulated Payments & Shipping (`/checkout`, `/orders/track`)**:
   - Guest and authenticated checkout, server-verified totals, atomic stock reservation, discount code validation, manual shipping selection, and `MockPaymentProvider` (Sandbox) with idempotent callback verification and order tracking.
6. **Administration Dashboard & Visual 3D Store Editor (`/admin`)**:
   - Role-Based Access Control (9 admin roles), KPI analytics, product & inventory CRUD, order status/refund management, discount & shipping controls, review moderation, customer restriction, audit logging, and an interactive Three.js `TransformControls` scene editor with draft/validate/publish/rollback versioning.
