# Authentication and Authorization Architecture

**Status:** Proposed logical model; no auth configuration or policies are deployed here.

Supabase Auth owns credentials, confirmation, sessions, and recovery. Registration creates or associates exactly one `workers` row by Auth user ID, with normalized name/email, `pending` state, and null category. Email must be confirmed before attendance access. Admin approval atomically assigns `builder` or `laborer`, activates the worker, records approver/time, audits the decision, and enqueues notification.

## Authorization rules

- Admin rights come from a server-controlled membership/role record, never email domain or user-editable `user_metadata`.
- Worker identity is resolved server-side by the verified session subject. Do not accept worker IDs supplied by client requests.
- Only confirmed, active, approved linked workers can submit attendance.
- Workers may read only their permitted profile, attendance/history, and correction state.
- Worker commands cannot edit category, authoritative times, GPS results, decisions, payroll, or audit data.
- Admin permissions are checked on every sensitive server operation and reflected in database policies.
- RLS is enabled on exposed application tables. `TO authenticated` alone is insufficient; policies need ownership/admin predicates.
- Service-role credentials never reach the browser. Treat RLS as defense in depth even when server commands are the only write path.

## Tokenized correction access

Correction URLs use cryptographically random single-use tokens. Persist only a secure token hash and expiry. The token grants access only to its correction context/submit action. Redact token path/query values from application, proxy, analytics, and provider logs. Consume the token atomically with submission.

## Photo access

Store photos in a private bucket under opaque object keys. Only authorized admins and, if required by product policy, the owning worker can obtain short-lived signed reads. Retention and worker access policy remain undecided.

See the account-based worker design and [`../database/rls-policies.sql`](../database/rls-policies.sql). The policy file is illustrative and must be reviewed against actual schema, Postgres version, and current Supabase documentation before use.
