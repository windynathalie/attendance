import { AdminAreaLinks } from "@/components/admin/admin-area-links";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { requireAdmin } from "@/lib/auth/guards";

const adminAreas = [
  { title: "Worker Directory", description: "Review registrations and manage worker accounts.", href: "/admin/workers" },
  { title: "Attendance", description: "Review submitted attendance records and evidence.", href: "/admin/attendance" },
  { title: "Payroll", description: "Choose a payroll period, set wage rules, and download the PDF report.", href: "/admin/payroll" },
  { title: "Settings", description: "Manage site location, GPS limits, and time zone.", href: "/admin/settings" },
] as const;

export default async function AdminHomePage() {
  const { user } = await requireAdmin();
  const adminName = user.fullName ?? user.email?.split("@")[0] ?? "Admin";

  return <main className="admin-page admin-home-page">
    <AdminNavigation isHomepage />
    <section className="admin-content admin-home-content" aria-labelledby="admin-home-title">
      <h1 id="admin-home-title">Hi, <span>{adminName}</span></h1>
      <p className="admin-intro">Choose an area to manage.</p>
      <AdminAreaLinks areas={adminAreas} label="Administrator areas" />
    </section>
    <footer className="admin-home-footer">
      © {new Date().getFullYear()} Workforce Attendance
    </footer>
  </main>;
}
