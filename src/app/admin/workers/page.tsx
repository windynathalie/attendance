import Link from "next/link";
import { dateInTimeZone } from "@/lib/dates/site-local";
import { requireAdmin } from "@/lib/auth/guards";
import { WorkerManagementForm } from "@/components/admin/worker-management-form";

export default async function AdminWorkersPage() {
  const { client } = await requireAdmin();
  const [{ data: workers, error }, { data: sites }] = await Promise.all([
    client.from("workers").select("id, full_name, normalized_email, status, worker_type, created_at, approved_at").order("created_at", { ascending: false }),
    client.from("site_config_versions").select("timezone, effective_from, effective_to").order("effective_from", { ascending: false }),
  ]);
  const currentDate = new Date();
  const site = sites?.find((row) => row.effective_from <= dateInTimeZone(currentDate, row.timezone)
    && (!row.effective_to || row.effective_to > dateInTimeZone(currentDate, row.timezone)));
  const timeZone = site?.timezone ?? "UTC";
  const today = dateInTimeZone(currentDate, timeZone);
  const workerIds = workers?.map((worker) => worker.id) ?? [];
  const { data: categoryHistory } = workerIds.length
    ? await client.from("worker_category_history").select("worker_id, worker_type, effective_from, effective_to, change_reason").in("worker_id", workerIds).order("effective_from", { ascending: false })
    : { data: [] };
  const historyByWorker = new Map<string, typeof categoryHistory>();
  for (const change of categoryHistory ?? []) {
    const entries = historyByWorker.get(change.worker_id) ?? [];
    entries.push(change);
    historyByWorker.set(change.worker_id, entries);
  }

  return <main className="admin-page">
    <header className="admin-header">
      <Link className="wordmark" href="/admin/workers" aria-label="Workforce Attendance administrator"><span className="wordmark-mark" aria-hidden="true">W</span><span>WORKFORCE <span className="wordmark-light">ATTENDANCE</span></span></Link>
      <nav aria-label="Administrator"><Link className="nav-link" href="/admin/registrations">Registrations</Link><Link className="nav-link" href="/admin/attendance">Attendance review</Link><Link className="nav-link" href="/admin/payroll">Payroll</Link><Link className="nav-link" href="/admin/settings">Settings</Link></nav>
    </header>
    <section className="admin-content" aria-labelledby="workers-title">
      <p className="auth-kicker">Administrator</p>
      <div className="admin-title-row"><div><h1 id="workers-title">Worker directory</h1><p className="admin-intro">Review worker status and category history. Changes are audited and do not rewrite attendance snapshots.</p></div><span className="admin-count">{workers?.length ?? 0} workers</span></div>
      {error ? <p className="auth-feedback auth-error" role="alert">We could not load the worker directory. Refresh the page to try again.</p> : workers?.length ? <ul className="registration-list">
        {workers.map((worker) => <li className="registration-card" key={worker.id}>
          <div className="registration-identity"><h2>{worker.full_name}</h2><a href={`mailto:${worker.normalized_email}`}>{worker.normalized_email}</a><p>Status: <strong>{worker.status.replaceAll("_", " ")}</strong>{worker.worker_type ? ` · ${worker.worker_type === "builder" ? "Builder" : "Laborer"}` : " · No category"}</p><p>Registered {new Date(worker.created_at).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone })}</p>
            {(historyByWorker.get(worker.id) ?? []).length > 0 && <details><summary>Category history</summary><ul>{historyByWorker.get(worker.id)?.map((change) => <li key={`${change.worker_type}-${change.effective_from}`}>{change.effective_from}{change.effective_to ? ` to ${change.effective_to}` : " onward"}: {change.worker_type} {change.change_reason ? `· ${change.change_reason}` : ""}</li>)}</ul></details>}
          </div>
          <WorkerManagementForm workerId={worker.id} status={worker.status} workerType={worker.worker_type} today={today} />
        </li>)}
      </ul> : <div className="admin-empty-state"><span className="admin-empty-mark" aria-hidden="true">—</span><h2>No workers yet</h2><p>Worker accounts will appear here after registration and approval.</p></div>}
    </section>
  </main>;
}
