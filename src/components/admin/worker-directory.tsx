"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RegistrationDecisionForms } from "@/components/admin/registration-decision-forms";
import { WorkerManagementForm, WorkerReactivationForm } from "@/components/admin/worker-management-form";

const workerStatusGroups = [
  { status: "active", label: "Active workers" },
  { status: "pending", label: "Pending approval" },
  { status: "deactivated", label: "Deactivated" },
  { status: "rejected", label: "Rejected" },
  { status: "deleted", label: "Removed" },
] as const;

type WorkerStatus = typeof workerStatusGroups[number]["status"];
type Worker = {
  id: string;
  full_name: string;
  normalized_email: string;
  status: WorkerStatus;
  worker_type: string | null;
  created_at: string;
};
type WorkerPage = {
  status: WorkerStatus;
  page: number;
  pageCount: number;
  count: number;
  workers: Worker[];
};
type Props = {
  initialPages: Record<WorkerStatus, number>;
  initialOpenStatus?: string;
  timeZone: string;
  today: string;
};

async function fetchWorkerPage(status: WorkerStatus, page: number): Promise<WorkerPage> {
  const response = await fetch(`/api/admin/workers/${status}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page }),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Could not load workers.");
  return result as WorkerPage;
}

export function WorkerDirectory({ initialPages, initialOpenStatus, timeZone, today }: Props) {
  const pages = useMemo(() => ({ ...initialPages }), [
    initialPages.active,
    initialPages.pending,
    initialPages.deactivated,
    initialPages.rejected,
    initialPages.deleted,
  ]);
  const [groups, setGroups] = useState<Partial<Record<WorkerStatus, WorkerPage>>>({});
  const [loading, setLoading] = useState<Partial<Record<WorkerStatus, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<WorkerStatus, string>>>({});

  useEffect(() => {
    let cancelled = false;
    for (const { status } of workerStatusGroups) {
      setLoading((current) => ({ ...current, [status]: true }));
      fetchWorkerPage(status, pages[status])
        .then((result) => {
          if (!cancelled) {
            setGroups((current) => ({ ...current, [status]: result }));
            setErrors((current) => ({ ...current, [status]: undefined }));
          }
        })
        .catch((error: unknown) => {
          if (!cancelled) setErrors((current) => ({ ...current, [status]: error instanceof Error ? error.message : "Could not load workers." }));
        })
        .finally(() => {
          if (!cancelled) setLoading((current) => ({ ...current, [status]: false }));
        });
    }
    return () => { cancelled = true; };
  }, [pages]);

  const refreshPendingWorkers = useCallback(async () => {
    const page = groups.pending?.page ?? pages.pending;
    setLoading((current) => ({ ...current, pending: true }));
    try {
      const result = await fetchWorkerPage("pending", page);
      setGroups((current) => ({ ...current, pending: result }));
      setErrors((current) => ({ ...current, pending: undefined }));
    } catch (error) {
      setErrors((current) => ({ ...current, pending: error instanceof Error ? error.message : "Could not load workers." }));
    } finally {
      setLoading((current) => ({ ...current, pending: false }));
    }
  }, [groups.pending?.page, pages.pending]);

  const refreshActiveWorkers = useCallback(async () => {
    const page = groups.active?.page ?? pages.active;
    setLoading((current) => ({ ...current, active: true }));
    try {
      const result = await fetchWorkerPage("active", page);
      setGroups((current) => ({ ...current, active: result }));
      setErrors((current) => ({ ...current, active: undefined }));
    } catch (error) {
      setErrors((current) => ({ ...current, active: error instanceof Error ? error.message : "Could not load workers." }));
    } finally {
      setLoading((current) => ({ ...current, active: false }));
    }
  }, [groups.active?.page, pages.active]);

  async function changePage(status: WorkerStatus, page: number) {
    setLoading((current) => ({ ...current, [status]: true }));
    setErrors((current) => ({ ...current, [status]: undefined }));
    try {
      const result = await fetchWorkerPage(status, page);
      setGroups((current) => ({ ...current, [status]: result }));
      const url = new URL(window.location.href);
      url.searchParams.set(`${status}Page`, String(result.page));
      url.searchParams.set("open", status);
      window.history.replaceState(null, "", url);
    } catch (error) {
      setErrors((current) => ({ ...current, [status]: error instanceof Error ? error.message : "Could not load workers." }));
    } finally {
      setLoading((current) => ({ ...current, [status]: false }));
    }
  }

  return <div className="worker-status-groups">
    {workerStatusGroups.map(({ status, label }) => {
      const group = groups[status];
      const isLoading = loading[status] ?? true;
      return <details className={`worker-status-group is-${status}`} key={status} open={initialOpenStatus === status}>
        <summary className="worker-status-heading">
          <h2>{label}</h2>
          <span className="admin-count" style={status === "deleted" ? {
            backgroundColor: "rgb(130 144 139 / 10%)",
            borderColor: "rgb(130 144 139 / 30%)",
            color: "#b6c0bc",
          } : undefined}>{group ? group.count : isLoading ? "…" : "—"}</span>
          <svg className="worker-status-chevron" aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
        </summary>
        {status === "deleted" && (group?.count ?? 0) > 0 && <p className="worker-management-note">Removed access cannot be restored here.</p>}
        {errors[status] && <p className="auth-feedback auth-error" role="alert">{errors[status]}</p>}
        {isLoading && !group
          ? <p className="worker-status-empty" role="status">Loading {label.toLowerCase()}…</p>
          : group && group.count > 0 ? <ul className="registration-list worker-directory-list">
            {group.workers.map((worker) => <li className="registration-card worker-directory-card" key={worker.id}>
              <div className="registration-identity"><h3>{worker.full_name}</h3><a href={`mailto:${worker.normalized_email}`}>{worker.normalized_email}</a><div className="worker-directory-meta"><span>{worker.worker_type ? (worker.worker_type === "builder" ? "Builder" : "Laborer") : "No category"}</span></div><p className="worker-directory-date">Registered {new Date(worker.created_at).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone })}</p>
              </div>
              {status === "pending"
                ? <RegistrationDecisionForms workerId={worker.id} onSuccess={refreshPendingWorkers} />
                : status === "active"
                  ? <WorkerManagementForm key={`${worker.id}-${worker.status}-${worker.worker_type ?? "unassigned"}`} workerId={worker.id} status={worker.status} workerType={worker.worker_type} today={today} onSuccess={refreshActiveWorkers} />
                  : status === "deactivated"
                    ? <WorkerReactivationForm workerId={worker.id} />
                    : null}
            </li>)}
          </ul> : group ? <p className="worker-status-empty">No workers in this status.</p> : null}
        <nav className="worker-pagination" aria-label={`${label} pagination`}>
          <button className={`worker-page-button${!group || group.page <= 1 || isLoading ? " is-disabled" : ""}`} type="button" disabled={!group || group.page <= 1 || isLoading} onClick={() => group && changePage(status, group.page - 1)}>Previous</button>
          <span className="worker-page-summary">{group ? `Page ${group.page} of ${group.pageCount}` : "Page — of —"}</span>
          <button className={`worker-page-button${!group || group.page >= group.pageCount || isLoading ? " is-disabled" : ""}`} type="button" disabled={!group || group.page >= group.pageCount || isLoading} onClick={() => group && changePage(status, group.page + 1)}>Next</button>
        </nav>
      </details>;
    })}
  </div>;
}
