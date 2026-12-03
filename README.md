# AniGlass

A YouTube-style anime streaming web application built with **React**, **Vite**, **TypeScript**, **Tailwind CSS v4**, **TanStack Query**, and **Supabase** (Auth, Postgres, Storage, Row Level Security, and Edge Functions).

> **Content Policy:** Upload only videos you own, have a license for, or that are public domain.

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Create `.env`** from `.env.example`:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
   VITE_MAX_VIDEO_UPLOAD_MB=50
   ```
   > Never place `SUPABASE_SERVICE_ROLE_KEY` in `.env` or any frontend file.

3. **Run locally**
   ```bash
   npm run dev
   ```

---

## Database Migrations (Run in Order)

Run the following SQL files in **Supabase Dashboard → SQL Editor** in exact order:

1. `supabase/migrations/202612030001_schema.sql` — Core tables, foreign keys, unique constraints, and indexes
2. `supabase/migrations/202612030002_rls_and_auth.sql` — RLS policies, `is_admin()`, and `handle_new_user()` signup trigger
3. `supabase/migrations/202612030003_storage_and_signed_urls.sql` — `videos` (private), `posters`, `avatars`, and `banners` buckets & policies
4. `supabase/migrations/202612030004_admin_panel.sql` — `get_admin_dashboard_stats()` RPC and `videos`/`posters` bucket limits
5. `supabase/migrations/202612030005_discovery_and_genres.sql` — Default genres seed and `anime_with_stats` view (`security_invoker = true`)
6. `supabase/migrations/202612030006_watch_page_and_security.sql` — `record_episode_view()`, `get_episode_like_count()`, `get_episode_comments()`, and comment length limit
7. `supabase/migrations/202612030007_watch_history_pause_enforcement.sql` — Database-level `history_paused` RLS enforcement
8. `supabase/migrations/202612030008_profile_constraints_and_buckets.sql` — Profile length checks, safe OAuth display name truncation, and 2 MB `avatars`/`banners` limits
9. `supabase/migrations/202612030009_sub_admin_role_management.sql` — `sub_admin` role support and admin-only `get_admin_users()` / `set_user_role()` RPCs
10. `supabase/migrations/202612030010_episode_ads_config.sql` — Per-episode `max_ads` setting (`0` to `10`, default `2`)

---

## Create Your Admin Account

Sign up normally in the app, then run `supabase/make_admin.sql` in **Supabase Dashboard → SQL Editor**:

```sql
UPDATE public.user_roles
SET role = 'admin'
WHERE user_id = (
  SELECT id FROM auth.users WHERE email = 'your-email@example.com' LIMIT 1
);
```

---

## Deploy Edge Function (`delete-account`)

```bash
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy delete-account
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically into Supabase Edge Functions.

---

## Vercel Deployment

1. Push this repository to GitHub/GitLab/Bitbucket and import it in **Vercel**.
2. Framework preset: **Vite** (`npm run build`, output directory `dist`).
3. Add **Environment Variables** in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_MAX_VIDEO_UPLOAD_MB` (e.g. `50`)
4. Deploy. `vercel.json` handles SPA rewrites so refreshing deep links like `/watch/:episodeId` works without 404.
5. In **Supabase Dashboard → Authentication → URL Configuration**:
   - **Site URL**: `https://your-app.vercel.app`
   - **Redirect URLs**:
     - `https://your-app.vercel.app/`
     - `https://your-app.vercel.app/login`
     - `https://your-app.vercel.app/reset-password`
6. **Google OAuth**:
   - In Google Cloud Console, add `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback` to Authorized Redirect URIs.
   - In **Supabase Dashboard → Authentication → Providers → Google**, enable Google with your Client ID and Client Secret.

---

## Verification Commands

```bash
npm run build
npm run lint
npm audit
node supabase/tests/rls_security_test.mjs
```
