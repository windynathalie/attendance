# Technology Stack

**Status:** Application stack selected; deployment provider choices remain open.

## Requirements-fixed choices

| Area | Constraint |
|---|---|
| Identity | Supabase Auth; workers use email/password, email confirmation, and recovery |
| Database | Supabase PostgreSQL with RLS |
| Currency | Whole Rupiah stored/calculated as integer values, not floating point |
| Photos | Private object storage; authorized short-lived reads |
| Application | Next.js App Router and TypeScript (user-selected 2026-11-28) |
| UI | Tailwind CSS with accessible Radix/shadcn patterns (project recommendation, adopted for scaffold) |
| Client | Mobile-friendly browser UI with live camera and geolocation APIs |

The existing prototype is plain HTML/CSS/JavaScript and requires no build step. It is a visual prototype only. The production application uses Next.js App Router and TypeScript. The current official Next.js installation guide lists Node.js 20.9 as the minimum; this environment has Node.js 24.22.3. Supabase SSR documentation recommends cookie-backed `@supabase/ssr` for SSR frameworks such as Next.js and currently labels it beta, so keep the adapter surface small and versions pinned.

## Decisions required

- Hosting provider and regions/data residency needs.
- Scheduled job mechanism and delivery retry strategy.
- Email provider and webhook support.
- CI environment and production runtime limits.
- Expected user volume, peak clock-in load, uptime expectations, and recovery objectives.

The application scaffold now uses Next.js App Router and TypeScript with pinned dependencies. Do not configure production providers or credentials until deployment decisions are made. See [`../implementation-plan.md`](../implementation-plan.md) for the execution sequence.
