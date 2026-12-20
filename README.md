# Restaurant QR Digital Menu & Ordering System

Full-stack single-restaurant QR menu, dine-in ordering, kitchen display, reception billing, and admin management system built with Next.js App Router and Supabase.

## Implemented features

- **Customer digital menu & live floor plan (`/`, `/menu`)**: Dynamic branding, weekly open/closed schedule, featured dishes carousel, live table status board, menu search and category filtering (empty categories hidden), dish detail modal, persistent shortlist/cart drawer, and cross-browser QR scanner (`BarcodeDetector` + `jsQR` fallback for Safari/iOS and Firefox).
- **Table QR guest ordering (`/menu?table=...`, `/table`)**: Anonymous Supabase guest sessions, idempotent order submission, staggered `"Serve later"` dish timing, live order tracking, pending-order cancellation, and itemized bill summary with Cash, Card, and GCash payment guidance.
- **Kitchen display (`/kitchen`)**: Real-time order queue (active orders loaded independently of historical completed/cancelled orders), live elapsed wait timers with overdue highlighting, and stage/item progression gated by RBAC permissions.
- **Reception desk (`/staff`)**: Table CRUD, printable table QR codes, idle expiry auto-release, order confirmation/cancellation, payment recording (Cash/Card/GCash), and printable receipts.
- **Admin portal (`/admin`, `/admin/menu`, `/admin/staff`, `/admin/settings`, `/admin/reports`)**: Overview dashboard, menu/category/photo management, staff invitations and granular RBAC permissions, restaurant settings and weekly schedule, and sales/audit reports with Excel/CSV export.
- **Security & Auth**: Supabase SSR auth with `proxy.ts`, role/permission guards backed by Postgres RLS, `manage-staff` Edge Function, and HTTP security headers (`nosniff`, `DENY` framing, `no-referrer`, scoped camera `Permissions-Policy`).

## Run locally

Requirements: Node.js and npm.

```powershell
npm install
npm run dev
```

Copy `.env.example` to `.env.local` and configure your Supabase project URL and publishable key. Open [http://localhost:3000](http://localhost:3000).

## Validation

```powershell
npm run lint
npm run typecheck
npm run test:auth-redirect
npm run build
```

See the [implementation specification](./docs/implementation-specification.md) and [Supabase setup notes](./supabase/README.md) for schema, migration, and deployment details.
