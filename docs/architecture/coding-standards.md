# Coding Standards (Proposed)

**Status:** Implementation standards to adopt after language/runtime selection.

- Treat `final-req.md` as the requirements source; link code changes to requirement sections in task records.
- Keep domain rules deterministic and testable without browser or network dependencies.
- Validate all inputs at the trusted server boundary; client validation is usability support only.
- Use explicit state transitions and typed outcomes. Never silently normalize invalid state into success.
- Use site timezone for work dates and UTC instants for timestamps. Never use browser time as authoritative.
- Use integer seconds/minutes for time calculations and integer Rupiah for money; apply one documented rounding rule.
- Use parameterized database queries and explicit transaction boundaries for decisions, attendance, locks, and token consumption.
- Use stable idempotency keys for retryable commands; return the first outcome for duplicate requests.
- Keep secrets and service-role clients in server-only modules. Never log credentials, raw correction tokens, photo bytes, or unnecessary PII.
- Use accessible semantic controls, labels, keyboard focus, responsive layouts, and textual status labels.
- Pin dependency versions and commit the selected package manager lockfile when dependencies are introduced.
- Document intentional deviations from contracts and update dependent documentation in the same change.

Language-specific formatting, lint rules, naming conventions, and commit style remain open until an implementation stack is selected.
