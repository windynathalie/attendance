import { AdminAreaLinks } from "@/components/admin/admin-area-links";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { requireAdmin } from "@/lib/auth/guards";

const approvalAreas = [
  {
    title: "Attendance Pending Approval",
    description: "Review clock-ins, clock-outs, and their evidence.",
    href: "/admin/attendance/pending-approval/clocks",
  },
  {
    title: "Submitted Worker Corrections",
    description: "Review attendance corrections submitted by workers.",
    href: "/admin/attendance/pending-approval/submitted-corrections",
  },
];

export default async function PendingApprovalPage() {
  await requireAdmin();

  return <main className="admin-page admin-home-page">
    <AdminNavigation back={{ href: "/admin/attendance", label: "Back to Attendance" }} />
    <section className="admin-content admin-home-content" aria-labelledby="pending-approval-title">
      <h1 id="pending-approval-title">Pending Approval</h1>
      <AdminAreaLinks areas={approvalAreas} label="Pending approval views" />
    </section>
  </main>;
}
