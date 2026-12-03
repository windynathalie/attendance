import { loadSubmittedCorrections } from "@/app/actions/submitted-corrections";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { SubmittedCorrectionsList } from "@/components/admin/submitted-corrections-list";
import { requireAdmin } from "@/lib/auth/guards";

export default async function SubmittedCorrectionsPage() {
  await requireAdmin();
  const corrections = await loadSubmittedCorrections(1);

  return <main className="admin-page">
    <AdminNavigation back={{ href: "/admin/attendance/pending-approval", label: "Back to Pending Approval" }} />
    <div className="admin-content">
      <SubmittedCorrectionsList initialPage={corrections.page} initialError={corrections.error} />
    </div>
  </main>;
}
