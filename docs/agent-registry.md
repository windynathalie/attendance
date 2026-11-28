# Agent Registry

**Status:** Initial discovery · 2026-11-28

The roles below are the user-requested responsibility model. Current platform delegation supports focused general-purpose subagents, not twelve separately configured specialist products. Assignments and reported skill use must remain explicit and truthful.

| Agent role | Responsibility | Inputs | Deliverables | Status |
|---|---|---|---|---|
| Master Orchestrator | Own source of truth, dependencies, decisions, handoffs, integration, and quality gates | All project inputs and agent reports | `docs/project-context.md`, coordination logs, final review | Active |
| Product Analyst | Requirements, business rules, stories, criteria, assumptions, traceability | `final-req.md`, UX flows | `docs/product/` | Deliverables complete; orchestrator review remains separate |
| UX Agent | Journeys, navigation, interaction states, accessibility | Product requirements, UX flows, references | `docs/ux/` | Deliverables complete; source flow correction documented |
| UI Agent | Visual language, tokens, responsive component guidance | UI references, current design system, UX handoff | `docs/ui/` | Deliverables complete; contrast and links checked |
| Technical Architect | Boundaries, contracts, stack choices, auth, errors, standards | Product and UX sources, current architecture | `docs/architecture/` | Deliverables complete; stack selected by user; implementation review ongoing |
| Database Agent | Entities, constraints, access policies, migrations, retention | Requirements, architecture | `docs/database/`, `supabase/migrations/` | Initial core migration and structural pgTAP checks drafted; no PostgreSQL execution or remote application |
| Backend Agent | APIs, domain services, authorization, persistence, tests | Approved architecture/database/API contracts | `src/lib/`, `src/app/actions/`, `docs/backend/` | Auth, recovery callbacks, server-checked worker status, and pure domain helpers implemented; operational commands pending |
| Frontend Agent | Pages, components, API connections, responsive/accessibility behavior | Approved UX/UI/API contracts | `src/app/`, `docs/frontend/` | Landing, auth/recovery, and worker status UI implemented; admin and attendance UI pending |
| Integration Agent | Internal/external connections, email, jobs, retries, tests | Architecture, contracts, implemented services | `src/integrations/`, `docs/integrations/` | Pending; providers/runtime not selected |
| QA Agent | Test plan, acceptance coverage, integration/regression validation | Requirements, implementation, security findings | `docs/qa/` | Pending; unit/UI test harness exists; DB/E2E coverage awaits flows and local service |
| Security Agent | Auth, RLS, API, storage, secrets, threat review | Approved architecture and implementation | `docs/security/` | Auth slice reviewed; remaining system review pending schema and features |
| Deployment Agent | Environments, CI/CD, migrations, rollout/rollback | Implementation, security and QA results | `deployment/`, `docs/deployment/` | Pending; host and CI/CD undecided |
| Maintenance Agent | Monitoring, incident response, recovery, maintenance | Production architecture and release evidence | `docs/maintenance/` | Pending; production operations not defined |

## Skills discovered

Available and used for this discovery: `using-superpowers`, `brainstorming`, `writing-plans`, `dispatching-parallel-agents`, `database-design`, `ui-ux-pro-max`, and Supabase skill instructions. The exact requested names `anthropic-best-practices` and generic `superpowers` were not found in the installed project skill directory. Specific `superpowers` workflow skills are present; do not report the generic name as invoked.

## Assignment protocol

Every assignment should identify source documents, scope, out-of-scope edits, deliverables, acceptance criteria, skill use, and handoff. An agent may report a deliverable complete but cannot self-approve an upstream quality gate. The orchestrator records validation and review status separately.
