import { AdminNavigation } from "@/components/admin/admin-navigation";
import { WorkerDirectory } from "@/components/admin/worker-directory";
import { dateInTimeZone } from "@/lib/dates/site-local";
import { requireAdmin } from "@/lib/auth/guards";

type WorkerSearchParams = Promise<Record<string, string | string[] | undefined>>;

function singleParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function getPageNumber(value: string | string[] | undefined): number {
  const parsed = Number(singleParam(value));
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export default async function AdminWorkersPage({ searchParams }: { searchParams: WorkerSearchParams }) {
  const [{ client }, query] = await Promise.all([requireAdmin(), searchParams]);
  const { data: sites } = await client.from("site_config_versions")
    .select("timezone, effective_from, effective_to")
    .order("effective_from", { ascending: false });
  const currentDate = new Date();
  const site = sites?.find((row) => row.effective_from <= dateInTimeZone(currentDate, row.timezone)
    && (!row.effective_to || row.effective_to > dateInTimeZone(currentDate, row.timezone)));
  const timeZone = site?.timezone ?? "UTC";

  return <main className="admin-page">
    <AdminNavigation />
    <section className="admin-content" aria-labelledby="workers-title">
      <div className="admin-title-row"><div><h1 id="workers-title">Worker directory</h1><p className="admin-intro">Review pending registrations and manage workers by status. Only active workers can be edited.</p></div></div>
      <WorkerDirectory
        initialPages={{
          active: getPageNumber(query.activePage),
          pending: getPageNumber(query.pendingPage),
          deactivated: getPageNumber(query.deactivatedPage),
          rejected: getPageNumber(query.rejectedPage),
          deleted: getPageNumber(query.deletedPage),
        }}
        initialOpenStatus={singleParam(query.open)}
        timeZone={timeZone}
        today={dateInTimeZone(currentDate, timeZone)}
      />
    </section>
  </main>;
}
