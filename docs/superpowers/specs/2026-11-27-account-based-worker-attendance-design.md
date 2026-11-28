# Account-Based Worker Attendance Design

## Intent
Replace selecting a worker from the active-worker list with attendance tied to the logged-in worker account. Workers register with their name, email, and password, then use email + password to sign in and clock in or out when approved.

## Goals
- A worker can register using their name and email and authenticate before accessing attendance actions.
- Attendance submissions derive worker identity from the authenticated account; the worker list selector is removed from worker attendance flows and validation requirements.
- Preserve admin review of registrations and admin assignment of Builder/Laborer. Pending, rejected, or inactive workers cannot clock in or out.
- Preserve the existing attendance safeguards, approval workflow, audit trail, and payroll rules.

## Non-goals
- Changing attendance validation, payroll, correction, admin, or worker-category policies beyond removing manual worker selection.
- Supporting multiple sites, split shifts, or additional identity verification.

## Constraints and assumptions
- Use Supabase Auth, already specified for admin authentication, and link each worker profile to its authenticated user ID.
- Workers create a password during registration and use email + password to sign in through Supabase Auth. Email confirmation and password recovery use email delivery; sign-in itself does not require sending a one-time link.
- Retain registration approval and admin category assignment from the current specification.
- Do not permit workers to submit an arbitrary worker ID; the server resolves the worker record from the authenticated identity and verifies active status.

## Approaches
1. **Supabase Auth worker accounts (selected):** Use email + password with the existing auth provider, link the worker record to its auth user ID, and resolve identity server-side. This avoids a second credential system and supports authenticated attendance ownership. Email confirmation and password recovery use email delivery.
2. **Separate custom sessions:** Build and maintain another authentication mechanism for workers. This duplicates security and session behavior already covered by Supabase Auth, so it is not recommended.

## Affected requirements
- Worker capabilities and registration lifecycle in `final-req.md`.
- Attendance prerequisites and validation: replace “selected from active worker list” with authenticated worker ownership and active/approved status checks.
- Security and privacy: worker authentication, account-to-worker linkage, and server-side identity enforcement.
- MVP exclusions/limitations: remove statements that name selection is the attendance identity mechanism.

## Open implementation choices
The repository currently contains the requirements document but no application source, database migrations, or test suite. The implementation plan must begin by identifying the eventual application components and Supabase schema/policy locations before code changes. Existing workers must be linked to accounts before they can use account-based attendance; the linking/onboarding procedure remains a project decision if no mechanism exists.

