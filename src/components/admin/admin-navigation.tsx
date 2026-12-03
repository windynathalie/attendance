import { AdminQuickAccess } from "@/components/admin/admin-quick-access";
import { BrandMark } from "@/components/brand-mark";

export function AdminNavigation({ isHomepage = false, back }: { isHomepage?: boolean; back?: { href: string; label: string } }) {
  return (
    <>
      <header className="admin-header">
        <div className="admin-brand">
          <span className="wordmark-mark" role="img" aria-label="Workforce Attendance"><BrandMark /></span>
        </div>
        <div className="admin-account-area">
          <span className="admin-role-label">Administrator</span>
        </div>
      </header>
      <AdminQuickAccess isHomepage={isHomepage} back={back} />
    </>
  );
}
