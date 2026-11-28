begin;

create policy attendance_evidence_read_admin on storage.objects for select to authenticated using (
  bucket_id = 'attendance-evidence'
  and exists (select 1 from public.admin_memberships am where am.user_id = (select auth.uid()) and am.revoked_at is null)
);

commit;
