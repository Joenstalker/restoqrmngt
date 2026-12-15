# Restaurant QR Digital Menu & Ordering System

## Final implementation specification

**Status:** FINALIZED business requirements; implementation baseline for review
**Project:** Single restaurant, real-world pilot in Malaybalay City, Bukidnon, Philippines
**Last updated:** 2026-12-15

## Repository and planning-package review

At the initial analysis, the repository contained no application files, commits, or planning documents. The prior planning package was provided in conversation only; this document became the first persisted specification. The frontend foundation and a clearly labeled local-only menu preview have since been scaffolded.

### Current implementation status

- Implemented in this phase: Supabase SSR/browser clients, Next.js 16 `proxy.ts` session refresh, staff login/logout/password reset, server-verified profile/role checks, protected `/admin`, `/staff`, and `/kitchen` workspaces, administrator-only staff invitation/role/activation management, staff table creation/assignment, and anonymous multi-device session enrollment using staff-generated high-entropy QR credentials.
- Guest join credentials travel in the QR URL fragment and are removed from browser history before redemption; fragments are not sent in HTTP requests or referrers. The database stores only SHA-256 token hashes.
- Added but not yet applied to the hosted project: additive RBAC/session schema migrations and the `manage-staff` Supabase Edge Function. Hosted migration history and the supplied schema export contained no existing application tables or migrations. Review and apply the migrations explicitly before using these pages against production.
- Security verification update (2026-12-15): 56 local pgTAP assertions pass. Coverage includes staff/kitchen denial of profile and employee-management writes, active-admin-only database profile changes, multi-device QR redemption, both redemption/revocation lock orderings, token expiry/revocation, and session-closure invalidation. `npm run lint`, `npm run typecheck`, and `npm run build` pass. A read-only review found no current RLS or Edge Function vulnerabilities.
- Production verification follow-up: the auth callback now validates redirect origins and has regression coverage for same-origin, external, protocol-relative, backslash, and parser-normalized destinations. This code change is local and has not been deployed. The hosted `manage-staff` endpoint returned 404, public email sign-up remains enabled, and production role/session flows were not exercised because no dedicated test accounts or authorized session token were available. No hosted settings, records, migrations, or functions were changed.
- Edge Function integration remains unverified. `manage-staff` could not be served locally: Docker reports a missing containerd overlayfs snapshot parent. The local ignored `rest-version` cache held the unavailable `v17.1` tag; the available `v16.8` tag was tested as a local override, but did not restore the Edge Runtime. Restarting Docker Desktop did not resolve the missing snapshot. No Docker cleanup or hosted deployment was performed.
- Restricted restaurant settings and payment/order tables are not implemented yet, so their role-specific write permissions cannot be integration-tested. The `manage-staff` Edge Function's admin-only provisioning and employee-management flows still require end-to-end testing against a functioning local stack.
- Still deferred: menu persistence/management, order submission and order status persistence, customer menu data from Supabase, billing/payments, table cleaning/release, audit logging, reports, and order-related Realtime subscriptions. The kitchen workspace is currently an access-controlled shell, not a live KDS.
- The hosted Supabase Auth project currently allows public email sign-up. Disable it in hosted Auth settings before the pilot. Staff self-registration is not exposed by the app, and a user without an administrator-managed active profile has no staff permissions. Anonymous Auth must be enabled in the hosted project for guest session QR enrollment. The production auth callback also needs a Vercel deployment before the local redirect hardening takes effect.

This specification incorporates the finalized decisions in the project brief. It supersedes earlier open questions about payment, multi-device access, staff permissions, table-number visibility, and restaurant settings. Those decisions are not pending.

## 1. Final Software Requirements Specification

### Purpose and scope

Build a responsive web application for one restaurant. Customers who arrive at the restaurant can view specific available table numbers, scan the table QR, join a staff-authorized active dining session, browse the digital menu, place orders, follow preparation, and view their bill. Staff assign tables, manage operations and payments, and confirm cleaning. Kitchen staff receive and advance food-preparation orders.

The MVP includes the customer website, menu and categories, tables and QR codes, dining sessions, guest multi-device access, order submission, kitchen display, customer tracking, billing and payment recording, restaurant settings, staff roles, and basic operational and sales reports.

The MVP does not include reservations, delivery, online payment processing, multi-restaurant tenancy, split/partial payments, inventory management, or automated GCash verification. Customer-uploaded payment screenshots are not proof of payment.

### Finalized business rules

1. Staff must confirm a table assignment after customers arrive. Customers cannot reserve or assign tables.
2. Customers can see available table numbers. Each table has a unique QR code.
3. A table can have at most one active dining session.
4. Multiple authorized devices may join the same active session and view its menu, orders, bill, and relevant updates.
5. Knowledge of a table number or order ID alone does not grant access to a dining session.
6. Orders from all authorized devices belong to the same dining session. Server-side idempotency prevents retried requests from creating duplicate orders.
7. Customers cannot update kitchen-controlled statuses. Kitchen staff control permitted preparation transitions.
8. Order items retain their item-name and unit-price snapshots if the menu changes.
9. One full payment is required for a dining session. Staff record the received payment as cash or manually confirmed GCash.
10. Payment state is distinct from food-preparation state. A table cannot be released until payment is recorded and staff confirms cleaning is complete.
11. Staff have operational permissions, including tables, sessions, orders, menu operations, billing, and payment recording. Staff cannot manage staff accounts or restricted system settings.
12. Admin/Owner has full system and operational access. Kitchen has order viewing and permitted preparation-status updates.
13. Restaurant settings include name, logo, address, contact details, operating hours, PHP currency, and service-charge configuration.
14. Service-charge terms are snapshotted for each dining session. Changes to settings apply to new sessions and do not rewrite existing order records or finalized bills.

### Functional requirements

- **Customer website and menu:** show restaurant information, available table numbers, active categories, available items, descriptions, images, and prices.
- **Guest session access:** accept a staff-authorized session credential; allow multiple devices to join; show only data for the authorized session; permit credential and member revocation.
- **Ordering:** support a cart and submission of item IDs and quantities; validate active session, item availability, quantities, and current database prices on the server.
- **Order tracking:** show permitted order states and deliver updates without requiring a manual refresh.
- **Kitchen display:** show incoming orders with table numbers and item snapshots; enforce allowed status transitions.
- **Tables and sessions:** allow staff to create/maintain tables, assign tables, begin checkout, start cleaning, and release tables after cleaning.
- **Menu operations:** let staff and admin manage categories, item details, prices, images, and availability. Admin also manages staff and restricted configuration.
- **Billing and payments:** show item subtotals, service charge, and full amount due; let staff record a full cash or manually confirmed GCash payment.
- **Restaurant settings:** maintain the approved restaurant details, operating hours, currency, and service-charge settings.
- **Reports:** provide basic sales and operational summaries derived from recorded orders, payments, and table/session events.

### Non-functional requirements

- Mobile-first responsive layouts usable on common Android and iOS browsers.
- Transaction-safe writes for table assignment, session joins, order submission, checkout, payment, and release.
- Role checks and authorization enforced on the server and in PostgreSQL RLS.
- Monetary values use PostgreSQL `numeric`, not floating-point arithmetic.
- Real-time messages disclose no information beyond what the subscribing user is authorized to read.
- Clear operational errors for conflicts, unavailable menu items, invalid payments, and expired/revoked access.
- Maintainable TypeScript, shared Zod schemas, database migrations, and documented policies.
- Pilot-ready logging and backups without placing guest credentials or sensitive payment data in logs.

## 2. Final system architecture

```text
Customer, staff, admin, and kitchen browsers
                    |
        Next.js App Router (Vercel)
        Pages / Server Actions / Route Handlers
          |                  |
     Supabase Auth       Server-side Zod validation
          |                  |
          +---- PostgreSQL + RLS ----+
                    |
              Supabase Realtime
```

- **Web:** Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, Lucide React.
- **Forms and validation:** React Hook Form and Zod. Browser validation improves usability; server validation is authoritative.
- **Backend:** Next.js Server Actions for application mutations and Route Handlers for guest credential exchange or public read endpoints where appropriate.
- **Data and identity:** Supabase PostgreSQL, Supabase Auth, RLS, and Supabase Realtime.
- **QR codes:** `qrcode.react`; QR URLs contain opaque identifiers/credentials only as described below.
- **Deployment:** Vercel, with source and database migrations managed through GitHub.

The browser must never receive the Supabase service-role key. By default, server operations should use the caller's authenticated context so RLS remains active, or call narrowly scoped database functions. Reserve the service-role key for server-only Auth administration and other explicitly reviewed operations; never use it as a shortcut around business authorization.

### Multi-device guest authorization

Use two distinct QR/access concepts:

1. **Permanent table QR:** identifies the table’s public locator and opens its customer page. It does not grant access to a dining session.
2. **Staff-authorized session join QR/token:** generated after staff assigns the table. It grants a customer device permission to join that one active session.

Recommended implementation:

- Generate a cryptographically random, high-entropy session credential. Store only its hash, with session ID, creation time, expiry, and revocation fields.
- Display the join QR to staff for sharing with the group. Multiple devices may redeem the credential while it is valid.
- Serialize redemption, QR revocation, and session closure by locking the dining-session row before changing token or membership rows. Revoking the QR or closing the session immediately revokes every existing device membership; an expired or revoked QR cannot add new devices.
- Use Supabase anonymous Auth for guest device identities. After server-side credential validation, associate the authenticated guest UID with the session in `dining_session_members`.
- Apply RLS to customer reads and Realtime subscriptions using active session membership. Deny guest direct writes to orders, payments, and lifecycle state.
- Support revoking the join credential and individual members/devices. Closing the session revokes all device access.
- Rate-limit token redemption and order submission. Do not log plaintext tokens. Use HTTPS, secure cookies where applicable, short-lived guest credentials, and no third-party assets on credential exchange pages.

This prevents access based only on a table number or order ID. The static table QR is a locator, not authorization.

### Service-charge calculation baseline

To make the bill deterministic, the implementation baseline is:

- Snapshot the current service-charge type and value when staff creates a dining session.
- Apply a percentage once to the session’s food subtotal, or a fixed amount once per session.
- Calculate using `numeric`, round the charge to two decimal places using PostgreSQL, and display subtotal, charge, and total separately.
- Freeze subtotal, charge, and total when staff begins checkout. No more orders are accepted after checkout begins.
- Require the payment amount applied to equal the frozen total.

These are calculation semantics, not a change to the approved requirement for configurable percentage or fixed service charges. They should be visible in the settings UI and confirmed with the restaurant owner during configuration.

## 3. Final ERD

```mermaid
erDiagram
    AUTH_USERS ||--o| USER_PROFILES : "staff profile"
    AUTH_USERS ||--o{ DINING_SESSION_MEMBERS : "guest device"
    RESTAURANT_TABLES ||--o{ DINING_SESSIONS : hosts
    USER_PROFILES ||--o{ DINING_SESSIONS : assigns
    DINING_SESSIONS ||--o{ DINING_SESSION_MEMBERS : authorizes
    DINING_SESSIONS ||--o{ SESSION_ACCESS_TOKENS : grants
    DINING_SESSIONS ||--o{ ORDERS : contains
    DINING_SESSIONS ||--o| PAYMENTS : settles
    CATEGORIES ||--o{ MENU_ITEMS : groups
    ORDERS ||--|{ ORDER_ITEMS : contains
    MENU_ITEMS o|--o{ ORDER_ITEMS : "source; snapshot retained"
    USER_PROFILES ||--o{ PAYMENTS : records
    AUTH_USERS ||--o{ AUDIT_EVENTS : acts

    USER_PROFILES {
        uuid id PK
        text role
        text full_name
        boolean is_active
    }
    CATEGORIES {
        uuid id PK
        text name
        text slug UK
        boolean is_active
    }
    MENU_ITEMS {
        uuid id PK
        uuid category_id FK
        text name
        numeric price
        boolean is_available
    }
    RESTAURANT_TABLES {
        uuid id PK
        text table_number UK
        text public_qr_code UK
        text status
    }
    DINING_SESSIONS {
        uuid id PK
        uuid table_id FK
        uuid assigned_by FK
        text status
        text service_charge_type_snapshot
        numeric service_charge_value_snapshot
    }
    DINING_SESSION_MEMBERS {
        uuid session_id PK,FK
        uuid auth_user_id PK,FK
        timestamptz joined_at
        timestamptz revoked_at
    }
    SESSION_ACCESS_TOKENS {
        uuid id PK
        uuid session_id FK
        text token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
    }
    ORDERS {
        uuid id PK
        uuid dining_session_id FK
        uuid submitted_by_auth_user_id FK
        text status
        uuid client_submission_id
    }
    ORDER_ITEMS {
        uuid id PK
        uuid order_id FK
        uuid menu_item_id FK
        text item_name_snapshot
        numeric unit_price_snapshot
        integer quantity
    }
    PAYMENTS {
        uuid id PK
        uuid dining_session_id FK,UK
        uuid recorded_by FK
        text method
        numeric amount_due_snapshot
        numeric amount_received
    }
    RESTAURANT_SETTINGS {
        smallint id PK
        text restaurant_name
        text currency
        text timezone
        jsonb operating_hours
    }
    AUDIT_EVENTS {
        uuid id PK
        uuid actor_user_id FK
        text action
        timestamptz created_at
    }
```

`AUTH_USERS` is Supabase Auth’s `auth.users`; application-owned staff profiles live in `public.user_profiles`. Anonymous guest identities are Auth users without a staff profile.

## 4. Database schema and constraints

Use UUID primary keys, `timestamptz` timestamps, and `numeric(10,2)` for currency. Add `created_at` and `updated_at` to mutable records. Use soft deactivation for categories and menu items; do not hard-delete records referenced by orders.

| Table | Required fields and rules |
|---|---|
| `user_profiles` | `id` PK/FK to `auth.users`; `full_name`, unique case-insensitive email, role enum `admin`, `staff`, `kitchen`, active flag, and created/updated timestamps. Role changes are admin-only and never accepted from a self-editable profile request. |
| `categories` | Name, unique slug, sort order default `0`, active default `true`; timestamps. |
| `menu_items` | Category FK, name, optional description/image URL, price `> 0`, availability default `true`, active flag; timestamps. Index category and availability. FK deletion behavior is `RESTRICT`; archive instead. |
| `restaurant_tables` | Unique table number, unique non-secret QR locator, status enum `available`, `occupied`, `cleaning`; timestamps. |
| `dining_sessions` | Table FK, assigning staff FK, status enum `active`, `checkout`, `cleaning`, `closed`; timestamps for assignment, checkout, cleaning, close; service-charge type/value snapshots; finalized subtotal, service-charge amount, total, and finalization timestamp. |
| `dining_session_members` | Composite PK `(session_id, auth_user_id)`; FKs to session and `auth.users`; joined/revoked timestamps; one device identity may join a session once. |
| `session_access_tokens` | Session FK, unique token hash, expiry, revocation timestamp, created-by staff FK, creation timestamp. Store no plaintext credential. |
| `orders` | Session FK, submitting guest Auth UID FK, status enum `pending`, `accepted`, `preparing`, `ready`, `served`, `completed`; unique `(dining_session_id, client_submission_id)` idempotency key; created/updated timestamps. |
| `order_items` | Order FK; menu item FK (nullable only if archival/deletion policy requires); immutable item name and unit-price snapshots; quantity `> 0`; server-calculated line subtotal. |
| `payments` | Unique session FK (one full payment per session); method enum `cash`, `gcash`; status `paid`; amount-due snapshot; amount received; change given; optional GCash transaction reference; recorded-by staff FK; recorded timestamp. Require `amount_received >= amount_due_snapshot`, `change_given = amount_received - amount_due_snapshot`, and positive due. For GCash, require received amount exactly equal to due and capture the transaction reference when supplied. Add a partial unique index on non-null external references. |
| `restaurant_settings` | Singleton `id=1`; restaurant name, optional logo/address/contact fields, operating-hours JSON, timezone default `Asia/Manila`, currency constrained to `PHP`, service-charge type `none`, `percentage`, or `fixed`, service-charge value `>= 0`; updated-by staff FK and timestamps. |
| `audit_events` | Actor, action, entity type/ID, timestamp, and safe metadata for sensitive operational changes (assignment, payment, role/config changes, release). Never store credentials or payment secrets. |

### Status enums and allowed transitions

- **Table:** `available → occupied → cleaning → available`. A table is not made available directly from occupied.
- **Dining session:** `active → checkout → cleaning → closed`. A session enters cleaning only after payment; it closes only when staff confirms cleaning is complete.
- **Order:** `pending → accepted → preparing → ready → served → completed`. Kitchen/admin transition permissions are enforced server-side and in database functions/policies.
- **Payment:** payment row is created only for a successfully recorded full payment and has status `paid`. An unpaid session has no payment row. Payment state is therefore independent of order state and can be derived from the session’s payment record.

### Important indexes and invariants

- Unique `restaurant_tables.table_number`, QR locator, `categories.slug`, and `session_access_tokens.token_hash`.
- Partial unique index on `dining_sessions(table_id) WHERE status <> 'closed'`, ensuring one non-closed session per table.
- Unique `(dining_session_id, client_submission_id)` on orders.
- Unique `payments.dining_session_id` and partial unique non-null payment transaction reference.
- Index orders by `(dining_session_id, created_at)` and `(status, created_at)`; order items by `order_id`; sessions by `(status, table_id)`; memberships by `auth_user_id`; payments by `recorded_at`.
- Check positive item quantities/prices and non-negative service-charge values.
- Keep snapshot columns immutable after insert except finalized bill fields set once by the checkout transaction.

## 5. User roles and permission matrix

| Capability | Customer guest | Kitchen | Staff | Admin/Owner |
|---|---:|---:|---:|---:|
| Read public restaurant/menu/table availability | Yes | Yes | Yes | Yes |
| Read joined session, its orders, and bill | Own active/authorized session | No customer bill | Operational need | Full |
| Submit an order | Joined session only | No | Operational support only | Full |
| Update preparation status | No | Yes, permitted transitions | No | Yes |
| View kitchen queue | No | Yes | Yes | Yes |
| Assign table / manage session / cleaning | No | No | Yes | Yes |
| Manage menu/categories | No | No | Yes | Yes |
| Record payment | No | No | Yes | Yes |
| Manage restaurant settings | No | No | Operational settings only, as configured; no restricted system settings | Yes |
| Manage staff accounts and roles | No | No | No | Yes |
| View basic reports | No | No | Operational reports | Yes |

Enforce the stated role boundary consistently in UI visibility, server actions, database functions, and RLS. Hiding a button is not authorization.

## 6. Workflows and lifecycles

### Table and dining-session lifecycle

1. Customer arrives and views available table numbers.
2. Staff locks/selects an available table and confirms assignment. A database transaction verifies availability, creates the session, snapshots service-charge configuration, marks the table occupied, and issues a hashed session join credential.
3. Customer scans the permanent table QR, then uses the staff-authorized session QR/token. Each device authenticates anonymously and is enrolled as a session member only after token validation.
4. Devices share the session’s menu, order list, bill, and permitted realtime updates.
5. Staff begins checkout. The session becomes `checkout`; order submission is rejected. The server calculates and freezes the session bill.
6. Staff records full payment. Only after payment exists may staff start cleaning; table/session state becomes `cleaning`.
7. Staff confirms cleaning is complete. A transaction verifies payment, sets the table `available`, closes the session, and revokes the join credential and all device memberships. Audit the actor and timestamps.

Every lifecycle operation uses a row lock and checks current state before changing it. Conflicting or repeated requests return a clear conflict or the already-completed result where idempotent.

### Order workflow

1. An authorized member submits item IDs, quantities, and a client-generated idempotency UUID.
2. The server verifies session membership and `active` state, validates quantities and item availability, and loads prices from PostgreSQL.
3. In a transaction locked against checkout, insert the order and item-name/price snapshots. A repeated idempotency key returns the existing order.
4. Kitchen staff see the new pending order through a membership/role-protected realtime subscription.
5. Kitchen staff advance the order through allowed states. Customers receive only updates for their authorized session.

### Billing and payment workflow

1. Staff begins checkout after dining; the server blocks new orders and computes the subtotal from immutable item snapshots.
2. Apply the session’s service-charge snapshot once to the session subtotal (percentage) or as one fixed session amount. Freeze subtotal, service charge, and total.
3. Staff selects cash or GCash and enters the amount received. GCash is manually confirmed by staff; an uploaded screenshot alone is never accepted as proof.
4. The payment transaction locks the session, verifies checkout state and exact full balance, validates method-specific amount/change/reference rules, creates the unique paid payment row, and writes an audit event.
5. Payment does not complete kitchen orders or release the table. Staff separately starts and confirms cleaning.

## 7. API / Server Action specification

All mutation inputs use shared Zod schemas and server-side authorization. Responses should return typed success or explicit validation/authorization/conflict errors; no mutation trusts client prices, totals, roles, or status transitions.

| Operation | Access | Purpose and key checks |
|---|---|---|
| `GET /api/public/restaurant` | Public | Return approved public restaurant fields only. |
| `GET /api/public/menu` | Public | Return active categories and available active items; never expose administrative fields. |
| `GET /api/public/tables` | Public | Return available table numbers/status only, not session IDs or credentials. |
| `POST /api/guest/join` | Anonymous Auth user + valid join credential | Hash/verify credential, check expiry/revocation/session state, enroll device, return scoped session information. Rate-limit. |
| `POST createOrder` | Active session member | Validate item IDs/quantities/idempotency key; database prices and snapshots; transactionally reject checkout/closed session. |
| `GET /api/guest/sessions/:id` | Active member | Return only that session’s permitted orders, status, and bill. Membership is mandatory; ID alone is insufficient. |
| `POST assignTable` | Staff/admin | Lock table, verify available, create session and settings snapshot, mark occupied, create join credential, audit. |
| `POST revokeSessionAccess` | Staff/admin | Revoke/rotate join credential; optionally revoke a specific member; audit. |
| `POST beginCheckout` | Staff/admin | Lock session, transition active to checkout, reject if already closed, compute/freeze bill snapshot. |
| `POST recordPayment` | Staff/admin | Validate full payment, method, received amount, change/reference; idempotent and unique per session. |
| `POST startCleaning` | Staff/admin | Require recorded payment; transition table/session into cleaning. |
| `POST releaseTable` | Staff/admin | Require cleaning state and staff confirmation; close session and set table available atomically. |
| `POST updateOrderStatus` | Kitchen/admin | Enforce allowed transition and actor permission; publish authorized realtime change. |
| `POST updateMenuItem` / `updateCategory` | Staff/admin | Validate fields and constraints; preserve order snapshots. |
| `POST updateRestaurantSettings` | Admin/Owner | Validate extended settings; change applies to new sessions only; audit. |
| Staff account/role actions | Admin/Owner | Invite/deactivate staff and set roles through trusted server-side Supabase Auth/admin operations. |

Reports should use server-side queries or restricted views with role checks and aggregate only the data the requesting role may access.

## 8. Security and RLS policy plan

### Authentication and authorization

- Supabase Auth is mandatory for staff; support anonymous Auth for guest device identities.
- Store staff role in `user_profiles` (and/or trusted Auth app metadata) and verify active role on every server mutation.
- Role assignment and staff invitations use privileged server-only code. Users cannot promote themselves.
- Use narrowly scoped server-side Supabase clients. Staff provisioning is isolated in a Supabase Edge Function with a platform-provided service-role key, an explicit origin allowlist, and database-side last-active-admin protection. The browser never receives that key.

### RLS policy outline

- **Public/anon:** read only safe public views of active restaurant details, active categories, available items, and available table numbers. No direct public reads of sessions, orders, payments, guest memberships, staff profiles, or access-token hashes.
- **Guest authenticated identity:** read menu plus only session/order/bill rows for which a non-revoked membership exists and the session is within its permitted access period. Realtime applies the same membership checks.
- **Guest writes:** deny direct writes to orders, order items, payments, table/session lifecycle, settings, and role data. Order creation is through the validated server transaction.
- **Kitchen:** read kitchen-required orders/items and update only allowed order status fields/transitions; no payment, guest membership, staff, or settings access.
- **Staff:** operational access to tables, sessions, orders, menu operations, and payment recording; deny staff-account/role management and restricted system settings.
- **Admin/Owner:** full application-level access, still subject to validation and database invariants.
- Use safe security-definer helper functions only when needed; set a fixed `search_path`, grant execute narrowly, and avoid recursive RLS patterns.

### Abuse and privacy controls

- Use high-entropy join credentials, hashed at rest, expiring and revocable; do not authorize by table number, order ID, or UUID.
- Rate-limit join, order, and payment endpoints. Make order submission idempotent.
- Use HTTPS, secure/same-site cookies where used, and prevent credential-bearing URLs from being sent as referrers or to third parties.
- Minimize customer data; do not collect customer names/phone numbers unless a later approved requirement needs them.
- Do not log plaintext tokens, authentication credentials, or unnecessary order/customer content.
- Treat GCash transaction references as operational records; do not store payment credentials or treat uploaded images as verified transactions.
- Review RLS with negative tests for anonymous, unrelated guest, kitchen, staff, and admin roles.

## 9. UI page and component inventory

### Customer

- Restaurant landing/table availability page.
- Category and menu browsing page.
- Cart drawer/page and order confirmation.
- Session join/access page (staff-authorized QR/token).
- Active session order tracking and bill page.
- Reusable: restaurant header, available-table list, category navigation, menu item card, quantity control, cart summary, order status timeline, bill breakdown.

### Staff/admin

- Sign-in and protected dashboard layout with sidebar.
- Overview dashboard and operational alerts.
- Tables board with available/occupied/cleaning states and assignment controls.
- Session detail, join-QR presentation/revocation, checkout, payment, and cleaning controls.
- Orders list/detail and operational filters.
- Menu/category management forms and availability controls.
- Restaurant settings, staff/role management (admin only), reports.
- Reusable: status badges, data tables, confirmation dialogs, validated forms, audit/activity panels.

### Kitchen

- Full-screen incoming/pending order queue.
- Large order cards with table number, item snapshots, elapsed time, and permitted action buttons.
- Filter by preparation status; minimal navigation and visual distraction.

Use Tailwind and shadcn/ui for consistent responsive layouts; `qrcode.react` renders permanent table and staff-authorized session QR codes; Lucide React supplies icons. Ensure keyboard accessibility and non-color status labels.

## 10. Development roadmap

1. **Foundation and threat model:** initialize Next.js/TypeScript, Tailwind/shadcn, environments, Supabase project, migrations, typed database access, test setup.
2. **Auth, profiles, RLS:** staff invitations, role checks, protected layouts, anonymous guest Auth, policy tests. Initial role/session access-control foundation is implemented locally; hosted migration and Edge Function deployment remain pending.
3. **Settings, menu, and tables:** restaurant settings, categories/items, availability, table CRUD, permanent QR locator, public safe reads.
4. **Table/session lifecycle and multi-device access:** transactional assignment, join token hashing/revocation, membership enrollment, protected Realtime, cleaning/release.
5. **Customer menu and ordering:** responsive menu/cart, server pricing, snapshots, idempotency, kitchen realtime queue.
6. **Kitchen and tracking:** status transition rules, kitchen display, customer status timeline and realtime policies.
7. **Billing and payments:** settings snapshots, checkout/final bill calculation, cash/GCash manual recording, idempotency, reports.
8. **Admin/operational reports:** staff management, protected settings, basic sales/table/order reports.
9. **Pilot readiness:** end-to-end/mobile testing, accessibility pass, deployment, QR printing, staff training, backup/restore and incident drills.

Each phase includes migration review, focused tests, and acceptance sign-off before the next phase. This is a planning sequence, not authorization to begin application development.

## 11. Testing plan and acceptance criteria

### Automated testing

- **Database:** constraints, partial unique active-session index, status transitions, service-charge snapshots, payment uniqueness, transaction concurrency, RLS negative and positive cases. The access-control tests cover role-gated table assignment, reusable QR redemption by multiple devices, concurrent redemption and revocation, expiry, session closure, membership invalidation, and member-only session reads.
- **Server operations:** Zod validation, staff/guest authorization, server-derived prices, idempotency, duplicate payment rejection, checkout/order race, transaction-reference uniqueness, cash change and GCash exact amount.
- **Realtime:** authorized members receive relevant updates; unrelated guest, anonymous, and revoked member receive none.
- **End-to-end:** table assignment, token join from two devices, order submission, kitchen status progression, bill, payment, cleaning, and release.
- **UI:** responsive layouts on representative Android/iOS viewport sizes; keyboard and screen-reader labels for core interactions.

### Pilot acceptance criteria

1. Customers see the actual available table numbers; customers cannot create assignments.
2. Staff assignment creates exactly one active session; simultaneous attempts cannot double-assign a table.
3. Permanent table QR locates a table but does not reveal a session. Only a valid staff-authorized credential joins it.
4. Two or more authorized devices join the same session, see the same menu/orders/bill, and their orders share the same session ID.
5. Replaying a submission idempotency key does not create another order.
6. Altering prices/totals in a client request cannot alter the server-computed order or bill.
7. Kitchen receives a new order and a customer sees a permitted status update without manual refresh (pilot target: within 5 seconds on a healthy network).
8. Customers cannot mutate kitchen states; kitchen cannot access payment or staff-management operations.
9. Menu edits do not change existing order-item snapshots or the active session’s service-charge terms.
10. Cash and GCash payments can be recorded only for the full frozen balance; duplicate payment submissions do not create multiple records.
11. A table cannot be released before payment and staff’s cleaning-complete confirmation.
12. The system works on common Android/iOS mobile browsers with the restaurant’s actual QR codes.

## 12. Pilot deployment and maintenance checklist

### Before deployment

- Configure production Supabase and Vercel projects with separate development/production credentials.
- Apply reviewed migrations; verify RLS is enabled on every exposed table and view.
- Add environment variables in the deployment platform; verify no service-role key is present in client bundles.
- Configure Supabase Auth staff access and anonymous guest sign-in protections/rate limits.
- Configure HTTPS domain, allowed redirect URLs, and Realtime policies.
- Enter restaurant identity, PHP currency, address/contact details, operating hours, and approved service-charge settings.
- Create staff accounts and test least-privilege roles.
- Generate and physically label each permanent table QR; test locator-to-table mapping.
- Test session QR/token issuance, multi-device joining, revocation, and token expiry.
- Confirm GCash manual verification and cash/change procedures with staff.
- Verify backups and perform a restore test appropriate to the selected Supabase plan.
- Train staff on assignment, checkout, payment, cleaning, release, and recovery procedures.

### During and after pilot

- Monitor application errors, database availability, auth failures, Realtime health, and failed transactions.
- Review payment and session audit events; reconcile manually recorded GCash transactions against the restaurant’s records.
- Keep dependency and security updates current; rotate credentials if exposed.
- Test migration rollback/forward procedures before production schema changes.
- Maintain a documented outage process (paper order/payment records and later reconciliation) approved by the owner.
- Review pilot feedback and operational metrics before expanding scope; do not add multi-tenant features for this single-restaurant pilot.

## 13. Technical risks and implementation notes

- **Guest-token sharing:** session QR is a bearer credential. High entropy, expiration, staff-controlled display, revocation, and audit reduce risk; the restaurant must avoid posting the active-session QR publicly.
- **Anonymous Auth abuse:** rate-limit guest sign-in, joining, and ordering; monitor unexpected account creation.
- **Concurrent checkout/order:** order insertion and checkout must lock the same session row so an order cannot slip in after checkout freezes the bill.
- **Realtime authorization:** policy tests must cover both initial reads and subscription events; a successful REST policy alone is not sufficient.
- **Settings changes:** snapshot service-charge settings at assignment, and final amounts at checkout; never recompute an old bill using current settings.
- **Payment reconciliation:** staff entry is not payment-processor verification. Preserve method, amount, staff actor, time, and optional GCash transaction reference.
- **QR rotation and printing:** permanent table QR and active session join credential have different lifetimes; label and explain them separately.
- **Order corrections/cancellations and refunds:** no cancellation, refund, or payment-void policy is defined in the approved scope. Do not add a customer cancel action; establish an owner-approved staff exception procedure before implementing such behavior.
- **Service-charge semantics:** the baseline in this document applies percentage to session food subtotal and fixed amount once per session. Confirm this calculation with the owner while configuring the pilot.
- **Operating-hours behavior:** settings store hours for display/reporting. The brief does not say to block table assignments or orders outside those hours; do not enforce such blocking without approval.

## 14. Remaining technical details

No approved business decision is pending. The following implementation details should be confirmed during setup, without reopening finalized requirements:

- Exact operating-hours format, timezone display, contact fields, and logo asset requirements.
- Final service-charge formula confirmation and decimal rounding presentation.
- Guest membership read-only receipt access duration after a session closes; default plan is revoke access at session closure unless the owner requires a receipt window.
- GCash reference format and whether staff must enter a transaction reference for every GCash record.
- Selected Supabase plan’s backup retention, recovery objectives, and Realtime limits for the pilot.

## Final status

The business requirements are marked **FINALIZED** and this document remains the implementation specification baseline. Frontend stack setup and a static customer-menu preview are in place; backend APIs and Supabase integration are intentionally deferred until the frontend is reviewed.
