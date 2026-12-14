# Restaurant QR Digital Menu & Ordering System

Frontend foundation for a single-restaurant QR menu and ordering pilot.

## Current scope

- Next.js App Router, TypeScript, Tailwind CSS, and shadcn/ui are configured.
- The home page is a static customer-facing preview with sample menu items and a local-only cart.
- The sample menu, prices, and artwork are not restaurant data.
- No APIs, Supabase connection, authentication, or order submission are implemented yet.
- `.env.example` contains blank Supabase placeholders; add real values to an ignored `.env.local` during backend setup.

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

Supabase clients, authentication, persistence, and API routes will be added after the frontend is reviewed. See the [implementation specification](./docs/implementation-specification.md) for the approved project baseline.
