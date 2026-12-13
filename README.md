# Proxii HUB

A responsive, dark-mode website directory built with React, Vite, TypeScript, Tailwind CSS, and Supabase.

## Features

- Public approved website directory with search and category filters
- Public website submissions with logo uploads
- Pending/approved submission workflow
- Password-protected admin dashboard
- Add, edit, approve, reject, and delete websites
- Supabase table and public storage bucket setup

## Setup

### 1. Install dependencies

```powershell
npm install
```

### 2. Create a Supabase project

1. Open your Supabase project and go to **SQL Editor**.
2. Paste the contents of `supabase_schema.sql` and run it.
3. Go to **Project Settings > API** and copy your Project URL and `anon` public key.

### 3. Configure environment variables

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Edit `.env`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_ADMIN_PASSWORD=choose_a_secure_password
```

Restart the Vite server after changing `.env`.

### 4. Run locally

```powershell
npm run dev
```

Open `http://localhost:5173`. The admin dashboard is at `http://localhost:5173/admin`.

## Production build

```powershell
npm run build
npm run preview
```

## Security note

The admin password is a frontend configuration option for this simple implementation. For production, replace it with Supabase Auth and authenticated RLS policies instead of relying only on a browser-side password gate.

## Authentication setup

1. Run `supabase_schema.sql` in the Supabase SQL Editor.
2. In Supabase Authentication settings, disable email confirmation only if you want username accounts to activate immediately.
3. Create the administrator account in Supabase Authentication.
4. Copy the administrator UUID and allowlist it:

```sql
insert into public.app_admins (user_id)
values ('ADMIN_AUTH_USER_UUID');
```

Set `VITE_ADMIN_EMAIL` to the administrator's email. Do not put passwords or service-role keys in Vite environment variables.

Public users authenticate with username/password through Supabase Auth; the app maps usernames to private synthetic auth emails and stores public usernames in `hub_profiles`. Password verification is handled by Supabase Auth.
