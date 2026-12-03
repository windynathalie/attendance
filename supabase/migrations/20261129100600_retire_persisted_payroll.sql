begin;

drop function public.admin_build_payroll_period(date);
drop function public.admin_lock_payroll_period(uuid);
drop function public.admin_update_attendance_absences(date);
drop function public.admin_correct_attendance_times(uuid,timestamp without time zone,timestamp without time zone,text);
drop function public.admin_save_site_settings(date,text,double precision,double precision,integer,integer,text,time,time,integer,integer,jsonb,bigint,bigint);

drop table public.payroll_adjustments;
drop table public.payroll_lines;
drop table public.payroll_periods;

alter table public.email_recipients drop column correction_request_id;
drop view public.correction_requests_public;
drop table public.correction_requests;

alter table public.attendance_days
  drop column schedule_version_id,
  drop column wage_rate_version_id,
  drop column daily_wage_rupiah_snapshot,
  drop column scheduled_payable_minutes_snapshot,
  drop column counted_payable_seconds,
  drop column below_minimum,
  drop column earned_rupiah;

drop table public.schedule_breaks;
drop table public.schedule_versions;
drop table public.wage_rate_versions;
drop function private.validate_schedule_payable_minutes();

alter table public.site_config_versions
  drop column effective_from,
  drop column effective_to;

commit;
