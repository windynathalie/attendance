import Link from "next/link";
import { AdminNavigation } from "@/components/admin/admin-navigation";
import { requireAdmin } from "@/lib/auth/guards";

const adminAreas = [
  { title: "Worker Directory", description: "Review registrations and manage worker accounts.", href: "/admin/workers" },
  { title: "Attendance", description: "Review submitted attendance records and evidence.", href: "/admin/attendance" },
  { title: "Payroll", description: "Build, review, and lock weekly payroll periods.", href: "/admin/payroll" },
  { title: "Settings", description: "Manage site location, schedule, and wage settings.", href: "/admin/settings" },
] as const;

export default async function AdminHomePage() {
  const { user } = await requireAdmin();
  const adminName = user.fullName ?? user.email?.split("@")[0] ?? "Admin";

  return <main className="admin-page admin-home-page">
    <AdminNavigation isHomepage />
    <section className="admin-content admin-home-content" aria-labelledby="admin-home-title">
      <h1 id="admin-home-title">Hi, <span>{adminName}</span></h1>
      <p className="admin-intro">Choose an area to manage.</p>
      <nav className="admin-area-list" aria-label="Administrator areas">
        {adminAreas.map((area) => <Link className="admin-area-link" href={area.href} key={area.href}>
          <span><strong>{area.title}</strong><small>{area.description}</small></span>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m7 4 6 6-6 6" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
        </Link>)}
      </nav>
    </section>
    <footer className="admin-home-footer">
      © {new Date().getFullYear()} Workforce Attendance
    </footer>
  </main>;
}
