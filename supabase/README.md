# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

## Local development

The local Auth configuration disables public email sign-up and enables anonymous guest sign-in. These settings affect only `supabase start`; they do not change the hosted project.

```powershell
npx supabase db start
npx supabase db reset
npx supabase test db
```

These commands start and reset only the local database; they do not change the hosted project. The migrations add staff profiles, least-privilege RLS, table assignment, and hashed session-join credentials. Guest QR redemption and revocation lock the dining-session row in a consistent order. The QR remains reusable for multiple devices until it expires or staff revokes it; revocation and session closure also revoke existing device memberships.

The database test suite includes separate-connection concurrency tests. Run it with Docker Desktop available and the local database on its configured port. Review migrations before applying them to the hosted database with `npx supabase db push`; do not use that command without explicit approval.

## Initial administrator

Do not enable a public staff-registration page. Create the first owner account through Supabase Auth's trusted Dashboard workflow, then insert its profile through the Supabase SQL Editor:

```sql
insert into public.user_profiles (id, full_name, email, role)
select id, 'Restaurant Owner', email, 'admin'
from auth.users
where lower(email) = lower('owner@example.com');
```

Replace the example name and email with the owner account created in Auth. The SQL Editor is a privileged administrative context; do not expose these setup steps through the application.

After applying the migration and bootstrapping the owner, deploy `manage-staff` and configure the `APP_SITE_URL` Edge Function secret to the exact production origin (for local testing, use `http://localhost:3000`). Supabase provides `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions; never add it to `.env.local`, Vercel client variables, or browser code.

The hosted Supabase Auth setting currently allows public sign-ups. Disable public email sign-ups in the hosted project's Auth settings before pilot launch. The application does not expose self-registration, and users without an administrator-created `user_profiles` row cannot enter a staff dashboard.

Run `npx supabase --help` or read the [local development guide](https://supabase.com/docs/guides/local-development) for CLI details.

[Supabase](https://supabase.com) is an open source Postgres development platform.
