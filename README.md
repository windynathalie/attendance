# Workforce Attendance

Workforce Attendance is a mobile-friendly website for tracking attendance at a construction site. Workers clock in and out with a photo and GPS location. Admins approve registrations, review attendance, and prepare payroll reports.

The website is built with Next.js and Supabase.

## Clone and run locally

You'll need Git, Node.js 24, and pnpm 11.

```powershell
git clone --branch dev https://github.com/windynathalie/attendance.git
cd attendance
pnpm install
Copy-Item .env.example .env.local
```

In `.env.local`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` using your Supabase project settings. For local development, set `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.

To use the attendance features, set up the database using the [Supabase migration guide](docs/database/migration-strategy.md). Set `WORKER_PROFILE_TRIGGER_READY=true` after applying and verifying the migration that creates the worker profile trigger.

```powershell
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).
