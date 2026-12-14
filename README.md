# Restaurant QR Digital Menu & Ordering System

Frontend foundation for a single-restaurant QR menu and ordering pilot.

## Current scope

- Next.js App Router, TypeScript, Tailwind CSS, and shadcn/ui are configured.
- The home page is a static customer-facing preview with sample menu items and a local-only cart.
- The sample menu, prices, and artwork are not restaurant data.
- Supabase SSR clients, staff login/password reset, protected role dashboards, and secure guest session joining are implemented.
- The database migration and staff-management Edge Function are prepared but have not been applied/deployed to the hosted Supabase project.
- Menu persistence, order submission, kitchen order updates, billing, payments, and Realtime ordering are not implemented yet.
- `.env.example` contains blank public Supabase placeholders; add real values to an ignored `.env.local`.

## Run locally

Requirements: Node.js and npm.

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the preview.

## Validation

```powershell
npm run lint
npm run typecheck
npm run build
```

See the [implementation specification](./docs/implementation-specification.md) for the approved project baseline and [Supabase setup notes](./supabase/README.md) for migration, bootstrap, and deployment steps.
