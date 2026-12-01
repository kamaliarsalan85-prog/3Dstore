# Environment Setup & Deployment Guide

## Prerequisites
- Node.js 20+ and npm
- Firebase project configured in `firebase-applet-config.json` (already provisioned for this workspace)

## Environment Variables (`.env.example`)
- `PORT`: Defaults to `3000` (required for AI Studio runtime).
- `APP_URL`: Public URL of the deployed application.
- `OTP_PROVIDER`: `development` (default sandbox OTP provider; swap for production SMS provider).
- `PAYMENT_PROVIDER`: `mock` (default `MockPaymentProvider`; swap for live gateway implementation).
- `STORAGE_PROVIDER`: `local` (default local assets; supports `s3` / `gcs` extension).
- `REDIS_URL`: Optional Redis connection string for multi-instance Socket.IO/rate-limit scaling.

## Scripts
```bash
npm install          # Install dependencies
npm run dev          # Start Express + Socket.IO + Vite dev server on port 3000
npm test             # Run Node test suites via tsx
npm run lint         # Run TypeScript typecheck (tsc --noEmit)
npm run build        # Build production Vite bundle (dist/)
npm run start        # Run production Express server (tsx server.ts)
```

## Demo / Sandbox Access Notes
- **Admin Console (`/admin`)**: Sign in with the Super Admin Google account (`kamaliarsalan85@gmail.com`) or enter the sandbox admin access key `ARMAN-ADMIN-2026`.
- **Sample Discount Codes**: `VELOUR20` (20% off, min 4,000,000 Toman), `ARMAN500` (500,000 Toman off), `GROUP15` (15% off inside active group sessions).
- **Simulated Payments & OTP**: `MockPaymentProvider` handles checkout transactions without real bank cards; `DevelopmentOtpProvider` returns a dev preview code in the auth modal for testing.
