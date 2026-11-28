begin;

-- Consolidate equivalent SELECT scopes into one policy per table/action.
drop policy workers_read_self on public.workers;
drop policy workers_read_by_admin on public.workers;
create policy workers_read_self_or_admin on public.workers for select to authenticated using (
  auth_user_id=(select auth.uid()) or exists(select 1 from public.admin_memberships am where am.user_id=(select auth.uid()) and am.revoked_at is null)
);
drop policy worker_category_history_read_self on public.worker_category_history;
drop policy worker_category_history_read_by_admin on public.worker_category_history;
create policy worker_category_history_read_self_or_admin on public.worker_category_history for select to authenticated using (
  exists(select 1 from public.workers w where w.id=worker_category_history.worker_id and w.auth_user_id=(select auth.uid()))
  or exists(select 1 from public.admin_memberships am where am.user_id=(select auth.uid()) and am.revoked_at is null)
);
drop policy attendance_days_read_self on public.attendance_days;
drop policy attendance_days_read_by_admin on public.attendance_days;
create policy attendance_days_read_self_or_admin on public.attendance_days for select to authenticated using (
  exists(select 1 from public.workers w where w.id=attendance_days.worker_id and w.auth_user_id=(select auth.uid()))
  or exists(select 1 from public.admin_memberships am where am.user_id=(select auth.uid()) and am.revoked_at is null)
);
drop policy attendance_events_read_self on public.attendance_events;
drop policy attendance_events_read_by_admin on public.attendance_events;
create policy attendance_events_read_self_or_admin on public.attendance_events for select to authenticated using (
  exists(select 1 from public.workers w where w.id=attendance_events.worker_id and w.auth_user_id=(select auth.uid()))
  or exists(select 1 from public.admin_memberships am where am.user_id=(select auth.uid()) and am.revoked_at is null)
);
drop policy attendance_photo_metadata_read_self on public.attendance_photo_metadata;
drop policy attendance_photo_metadata_read_admin on public.attendance_photo_metadata;
create policy attendance_photo_metadata_read_self_or_admin on public.attendance_photo_metadata for select to authenticated using (
  exists(select 1 from public.workers w where w.id=attendance_photo_metadata.worker_id and w.auth_user_id=(select auth.uid()))
  or exists(select 1 from public.admin_memberships am where am.user_id=(select auth.uid()) and am.revoked_at is null)
);
drop policy correction_requests_read_self on public.correction_requests;
drop policy correction_requests_read_admin on public.correction_requests;
create policy correction_requests_read_self_or_admin on public.correction_requests for select to authenticated using (
  exists(select 1 from public.workers w where w.id=correction_requests.worker_id and w.auth_user_id=(select auth.uid()))
  or exists(select 1 from public.admin_memberships am where am.user_id=(select auth.uid()) and am.revoked_at is null)
);

-- Index foreign-key columns that are not already covered by a leading index.
create index admin_memberships_granted_by_idx on public.admin_memberships(granted_by);
create index admin_memberships_revoked_by_idx on public.admin_memberships(revoked_by);
create index attendance_days_reviewed_by_idx on public.attendance_days(reviewed_by);
create index attendance_days_schedule_version_idx on public.attendance_days(schedule_version_id);
create index attendance_days_site_config_version_idx on public.attendance_days(site_config_version_id);
create index attendance_days_wage_rate_version_idx on public.attendance_days(wage_rate_version_id);
create index attendance_events_photo_metadata_fk_idx on public.attendance_events(photo_object_key,worker_id,photo_sha256);
create index attendance_photo_metadata_day_idx on public.attendance_photo_metadata(attendance_day_id);
create index attendance_photo_metadata_owner_idx on public.attendance_photo_metadata(owner_auth_user_id);
create index audit_events_actor_idx on public.audit_events(actor_user_id);
create index correction_requests_reviewed_by_idx on public.correction_requests(reviewed_by);
create index email_batches_created_by_idx on public.email_batches(created_by);
create index email_recipients_day_idx on public.email_recipients(attendance_day_id);
create index email_recipients_correction_idx on public.email_recipients(correction_request_id);
create index email_recipients_worker_idx on public.email_recipients(worker_id);
create index payroll_adjustments_created_by_idx on public.payroll_adjustments(created_by);
create index payroll_adjustments_worker_idx on public.payroll_adjustments(worker_id);
create index payroll_lines_attendance_day_idx on public.payroll_lines(attendance_day_id);
create index payroll_lines_worker_idx on public.payroll_lines(worker_id);
create index payroll_periods_locked_by_idx on public.payroll_periods(locked_by);
create index schedule_versions_created_by_idx on public.schedule_versions(created_by);
create index site_config_versions_created_by_idx on public.site_config_versions(created_by);
create index wage_rate_versions_created_by_idx on public.wage_rate_versions(created_by);
create index worker_category_history_changed_by_idx on public.worker_category_history(changed_by);
create index workers_approved_by_idx on public.workers(approved_by);

commit;
