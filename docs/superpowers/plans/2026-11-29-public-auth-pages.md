# Public and Authentication Pages Implementation Plan

> **For agentic workers:** Implement task-by-task in this session. Keep the existing local changes intact.

**Goal:** Make the landing, sign-in choice, worker/admin sign-in, registration, and password recovery clear and consistent while preserving their current flows.

**Architecture:** Keep the App Router server pages and shared client `AuthForm`. Reuse `BrandMark`, existing semantic CSS variables, and shared public page styles without adding dependencies.

**Tech Stack:** Next.js 16.4.6 App Router, React 19, TypeScript, CSS.

**Spec:** `docs/superpowers/specs/2026-11-29-public-auth-pages-design.md`

## Global Constraints

- Preserve existing server actions, destinations, notices, errors, password recovery, and registration requirements.
- Keep Administrator and other auth modes functional.
- Preserve pre-existing working tree changes; no new dependencies.
- Keep semantic labels, visible keyboard focus, responsive layout, and reduced-motion support.

## Review Focus

- Long or narrow viewport: page content remains readable and does not overflow horizontally.
- Login, register, reset, and administrator auth modes: presentation changes do not hide or rename required controls.
- Async result/error states: feedback remains visible and accessible.
- User-modified shared stylesheet and brand mark: existing unrelated styling and branding remain intact.

---

### Task 1: Simplify the landing page

**Files:** Modify `src/app/page.tsx`; adjust the landing styles in `src/app/globals.css`.

- [x] Keep `BrandMark` and existing route destinations.
- [x] Keep a one-sentence site overview and only two landing actions: Sign In and Register.
- [x] Remove process and feature sections from the first screen; keep sign-up and attendance details in the auth flow.
- [x] Keep the landing free of a header and center content horizontally and vertically; show the transparent logo above the uppercase `WORKFORCE ATTENDANCE` label with clear spacing, undistorted proportions, and accessible text.
- [x] Review the rendered structure and mobile CSS for clear hierarchy and no horizontal overflow.

### Task 2: Add sign-in type selection

**Files:** Create `src/app/(auth)/sign-in/page.tsx`; modify `src/app/(auth)/auth-form.tsx` navigation as needed.

- [x] Make the landing Sign In action open `/sign-in`.
- [x] Offer Worker (`/login`) and Admin (`/admin-sign-in`) as clear choices and include one shared Forgot Password route.
- [x] Keep both login modes and password recovery on the existing shared `AuthForm` and action implementations.
- [x] Keep recovery navigation returning to the sign-in choice page.

### Task 3: Clarify worker sign-in and registration

**Files:** Modify `src/app/(auth)/auth-form.tsx`; adjust auth styles in `src/app/globals.css`.

- [x] Keep the shared form and all auth modes/actions intact.
- [x] Simplify worker login/register copy and present each form in a consistent readable panel; keep admin and reset mode copy conditional.
- [x] Preserve visible labels, autocomplete, errors/status, disabled/loading feedback, password recovery, and links between auth routes.
- [x] Review all conditional form modes and responsive layout for legibility and keyboard focus.

### Task 4: Align shared public styling

**Files:** `src/app/globals.css` and, only if needed, a small reusable component under `src/components/`.

- [x] Reuse existing color, typography, button, focus, and `BrandMark` patterns used in Administrator pages.
- [x] Extract a component only where the public header is repeated and behavior remains unchanged.
- [x] Review affected CSS selectors against the existing local diff to avoid removing unrelated worker/admin styles.
- [x] Inspect the final diff for scope, type-level issues, mobile layout, and unchanged auth wiring. No tests will be added or run unless requested.

### Task 5: Simplify sign-in choice navigation

**Files:** Modify `src/app/(auth)/sign-in/page.tsx`, `src/app/(auth)/auth-form.tsx`, `src/components/admin/admin-quick-access.tsx`, and `src/app/globals.css`.

- [x] Remove the sign-in page's header and footer while preserving its Worker, Admin, and password recovery links.
- [x] Remove the redundant Workforce Attendance information panel and center the account-choice panel horizontally and vertically in a single column.
- [x] Add a public variant to `AdminQuickAccess` that uses the existing floating three-dot menu styling and offers Homepage (`/`), Register (`/register`), and Back (browser history, falling back to `/`). The existing X toggle closes the menu.
- [x] Use the same one-panel navigation treatment for Forgot Password, adding a Sign In action to its floating menu and concise three-step instructions inside the panel.
- [x] Render the public variant on `/sign-in`; preserve the administrator menu behavior and existing routes.
- [x] Inspect the changed files and diff for accessible action names and unchanged admin behavior. No tests were added or run.
