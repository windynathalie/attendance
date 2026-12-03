import { loadPendingAttendance } from "@/app/actions/pending-attendance";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { PendingAttendanceList } from "@/components/admin/pending-attendance-list";
import { requireAdmin } from "@/lib/auth/guards";

export default async function PendingClocksPage() {
  await requireAdmin();
  const attendance = await loadPendingAttendance(1);

  return <main className="admin-page">
    <AdminNavigation back={{ href: "/admin/attendance/pending-approval", label: "Back to Pending Approval" }} />
    <div className="admin-content">
      <PendingAttendanceList initialPage={attendance.page} initialError={attendance.error} />
    </div>
  </main>;
}
