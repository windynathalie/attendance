# Decision Log

**Status:** Initial discovery · 2026-11-28

| ID | Decision | Reason / source | Alternatives | Affected roles | Approval |
|---|---|---|---|---|---|
| D-001 | Treat `final-req.md` as product authority and preserve it unchanged. | Explicit project source-of-truth instruction. | None for this project. | All | Approved by user-provided project brief |
| D-002 | Treat `ui-reference/` and `ui/` as visual references; prototype behavior is not production evidence. | `ui/README.md` says service features are visual prototypes only. | None. | UX, UI, frontend, QA | Approved by project sources |
| D-003 | Supabase Auth, PostgreSQL, RLS, and private photo storage are the required platform capabilities. | `final-req.md` sections 3 and 10. | No alternative in current product requirements. | Architect, DB, backend, security | Approved by product requirements |
| D-004 | Use Next.js App Router with TypeScript for the production application. Use Tailwind CSS with Radix/shadcn patterns for the responsive interface. | User selected the recommended stack after review; the repository had no production app. Existing UI documentation recommends React/TypeScript and Radix/Tailwind. | A different SSR framework would require rewriting the app boundary. | Architect, frontend, backend, QA | Approved by user on 2026-11-28 |
| D-005 | Proposed schedule/site/token defaults remain configurable proposals, not production policy. | `final-req.md` section 12 explicitly labels them proposed. | Confirm business values before operation. | Product, backend, UX, operations | Open |
| D-006 | Retention/deletion rules, correction resend policy, registration rejection reason policy, and manual edit policy remain open. | `final-req.md` and UX flows identify these as unsettled. | Must be decided by product owner. | Product, security, maintenance | Open |
| D-007 | Do not apply schema changes to a live Supabase project during local implementation. | No project reference or credentials are configured; no remote target was authorized. | Create and test local migrations; apply only through an explicitly selected deployment workflow. | DB, backend, deployment | Active constraint |
| D-008 | Keep hosting provider, production email vendor, and scheduled-job deployment target configurable until deployment constraints and accounts are known. | User approved the application stack but did not specify provider accounts or hosting constraints. | Choose providers when preparing deployment; maintain adapter boundaries in the meantime. | Integration, deployment, maintenance | Open |

When decisions change, add a new row rather than silently rewriting accepted decisions. Record effective dates and downstream handoffs for changes to shared contracts.
