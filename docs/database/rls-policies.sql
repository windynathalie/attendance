-- PROPOSED POLICY NOTES ONLY — NOT EXECUTABLE OR DEPLOYED.
-- Initial SELECT-only RLS policies are in
-- supabase/migrations/20261128000100_core_schema.sql. This file remains a
-- conceptual policy summary, not an applyable policy migration.

-- Required policy intent:
-- 1. Enable RLS on every public application table exposed through the Data API.
-- 2. Workers can SELECT only their linked profile and attendance rows.
-- 3. Workers cannot directly mutate lifecycle, review, payroll, audit, or config fields.
-- 4. Admin reads/writes require an active server-controlled admin_memberships row.
-- 5. Attendance and correction mutations go through narrow server commands/RPCs;
--    do not grant broad table UPDATE to authenticated workers.
-- 6. Service-role use is server-only and is not a substitute for auditing.
-- 7. Any SECURITY DEFINER helper must be narrowly scoped, verify caller identity,
--    and have explicit EXECUTE grants.

-- Illustrative ownership predicate only; requires schema-specific policy design:
-- USING (exists (
--   select 1 from public.workers w
--   where w.id = attendance_days.worker_id
--     and w.auth_user_id = (select auth.uid())
-- ))

-- No CREATE POLICY statements are supplied because final role/read/write rules
-- and the command surface must be confirmed before policy SQL is safe to apply.
