# Proxii HUB Desktop Administrator

A native Windows-style Tkinter application for managing the Proxii HUB Supabase database.

## Requirements

- Windows
- Python 3.10 or newer
- A Supabase administrator account in `auth.users`
- The administrator UUID inserted into `public.app_admins`

## Run

From the project root:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\desktop_app\run_admin.ps1
```

The script creates `desktop_app/.venv`, installs dependencies, and opens the desktop app.

## Configuration

The app reads these values from the project `.env`:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_publishable_key
VITE_ADMIN_EMAIL=admin@example.com
```

Enter the administrator password in the desktop login window. The password is never written to `.env`.

## Features

- Supabase Auth administrator login
- `app_admins` authorization check
- Pending submission approval and rejection
- Live website editing and deletion
- Add websites directly as approved
- Logo upload and deletion through `website-logos`

## Build as an `.exe`

```powershell
.\desktop_app\.venv\Scripts\python.exe -m pip install pyinstaller
.\desktop_app\.venv\Scripts\python.exe -m PyInstaller --onefile --windowed --name ProxiiHUBAdmin desktop_app/main.py
```
