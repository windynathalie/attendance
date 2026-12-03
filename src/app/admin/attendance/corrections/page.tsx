import { AdminNavigation } from "@/components/admin/admin-navigation";
import { AttendanceCorrectionQueue } from "@/components/admin/attendance-correction-queue";
import { requireAdmin } from "@/lib/auth/guards";
import { dateInTimeZone } from "@/lib/dates/site-local";

export default async function AttendanceCorrectionsPage() {
  const { client } = await requireAdmin();
  const { data } = await client.rpc("admin_get_location_rules");
  const rules = (data ?? []) as { is_active: boolean; timezone: string }[];
  const timeZone = rules.find((rule) => rule.is_active)?.timezone;
  const today = dateInTimeZone(new Date(), timeZone ?? "UTC");
  const previousDate = new Date(`${today}T00:00:00Z`);
  previousDate.setUTCDate(previousDate.getUTCDate() - 1);
  const latestWorkDate = previousDate.toISOString().slice(0, 10);
  return <main className="admin-page">
    <AdminNavigation back={{ href: "/admin/attendance", label: "Back to Attendance" }} />
    <section className="admin-content" aria-labelledby="attendance-title">
      <div className="admin-title-row"><h1 id="attendance-title">Attendance Correction</h1></div>
      <AttendanceCorrectionQueue timeZone={timeZone} latestWorkDate={latestWorkDate} />
    </section>
  </main>;
}
