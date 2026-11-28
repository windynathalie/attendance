# Work Dependency Map

**Status:** Initial discovery · 2026-11-28

```mermaid
flowchart TD
  P[Product requirements analysis] --> X[UX handoff]
  P --> A[Technical architecture]
  A --> D[Database schema and access policies]
  X --> U[UI system and interaction handoff]
  A --> C[API and integration contracts]
  D --> C
  X --> F[Frontend implementation]
  U --> F
  C --> F
  C --> B[Backend implementation]
  D --> B
  F --> I[End-to-end integration]
  B --> I
  I --> Q[QA validation]
  I --> S[Security review]
  Q --> R[Deployment readiness]
  S --> R
  R --> M[Maintenance and operations]
```

## Current assignments

- **DISC-PA-01:** Product requirements documentation.
- **DISC-UX-01:** UX gaps and handoff documentation, referencing existing `UX-user-flows.md`.
- **DISC-UI-01:** Visual system documentation based on supplied references and current UX handoff.
- **DISC-ARCH-DB-01:** Proposed architecture and database handoff, explicitly not implementation.

These reviews run in parallel because they read the same baseline and write to separate documentation areas. Final UI decisions depend on the UX and product reviews. Engineering implementation depends on contract review and identification of the actual application repository/runtime.

## Gates

1. G1 Requirements: Product Analyst deliverables reviewed against `final-req.md`; unresolved assumptions visible.
2. G2 UX and architecture: UX/architecture deliverables reviewed for traceability and internal consistency.
3. G3 UI and database: design tokens/component guidance and schema/security proposal reviewed.
4. G4 Implementation contracts: API, auth, errors, folder structure and coding boundaries reviewed together.
5. G5 Frontend/backend: not applicable until implementation exists; require contract-conformant code and evidence.
6. G6 Integrations: verify email, scheduled detection, storage and service interactions after implementation.
7. G7 QA/security: critical behavior and security findings resolved or explicitly accepted.
8. G8 Production: runtime, environment, migrations, rollback and release evidence reviewed.
9. G9 Operations: monitoring, incident, backup and recovery procedures prepared.

No gate is approved by this discovery baseline. Approval status is recorded in `task-status.md`.
