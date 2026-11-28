# Initial administrator bootstrap

There is no public admin registration or bootstrap endpoint. Run the bootstrap only from the trusted Supabase SQL editor or a direct database session as the project owner after applying and validating the migrations.

1. Confirm the administrator has an Auth account and has verified its email.
2. Resolve that account's UUID from `auth.users` using its exact, lowercased email. Do not accept a UUID from a public form or worker profile metadata.
3. In one transaction, insert that UUID into `public.admin_memberships` with `granted_by = NULL`. The null actor records the one-time project-owner bootstrap. Confirm exactly one row was inserted, then commit.
4. Record who authorized the bootstrap and when in the organization's deployment log. Keep access to the SQL editor restricted to project owners.
5. To revoke access, set `revoked_at` and `revoked_by` on the membership in a privileged SQL session. Preserve the row for audit history; do not delete it.

Example transaction (replace the placeholder with a verified account email before running):

```sql
begin;
insert into public.admin_memberships (user_id, granted_by)
select id, null
from auth.users
where lower(email) = lower('admin@example.com')
  and email_confirmed_at is not null;
-- Verify the insert affected exactly one row before committing.
commit;
```

This SQL is an operator procedure, not an application route. The admin membership table has no client insert/update grant. Once an authenticated admin interface is implemented, normal grants/revocations must use an admin-authorized transactional command that writes an audit event.

Do not enable `WORKER_PROFILE_TRIGGER_READY=true` until the profile trigger, RLS, and database tests have passed in the target environment.
