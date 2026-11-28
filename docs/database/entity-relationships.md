# Entity Relationships (Proposed)

```mermaid
erDiagram
  AUTH_USER ||--o| WORKER : linked_by
  AUTH_USER ||--o{ ADMIN_MEMBERSHIP : granted
  WORKER ||--o{ WORKER_TYPE_HISTORY : categorized
  WORKER ||--o{ ATTENDANCE_DAY : records
  SITE_CONFIG_VERSION ||--o{ ATTENDANCE_DAY : validates
  SCHEDULE_VERSION ||--o{ ATTENDANCE_DAY : calculates
  WAGE_RATE_VERSION ||--o{ ATTENDANCE_DAY : prices
  ATTENDANCE_DAY ||--o{ ATTENDANCE_EVENT : evidenced_by
  ATTENDANCE_DAY ||--o{ CORRECTION_REQUEST : corrected_by
  CORRECTION_EMAIL_BATCH ||--o{ CORRECTION_EMAIL_DELIVERY : includes
  ATTENDANCE_DAY ||--o{ CORRECTION_EMAIL_DELIVERY : targets
  PAYROLL_PERIOD ||--o{ PAYROLL_LINE : freezes
  PAYROLL_PERIOD ||--o{ PAYROLL_ADJUSTMENT : adjusted_by
  WORKER ||--o{ PAYROLL_LINE : summarized
  AUTH_USER ||--o{ AUDIT_EVENT : acts
```

Auth user records remain owned by Supabase Auth. Each worker links to exactly one Auth user; account-deletion behavior must preserve required payroll/audit evidence. A daily attendance record references the exact site/schedule/wage versions used. Corrections and evidence are separate history entities rather than overwrites. Avoid loose polymorphic target foreign keys unless a reviewed integrity strategy is supplied.
