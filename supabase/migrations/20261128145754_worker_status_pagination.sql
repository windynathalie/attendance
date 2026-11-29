create index workers_status_created_at_id_idx
  on public.workers (status, created_at desc, id asc);
