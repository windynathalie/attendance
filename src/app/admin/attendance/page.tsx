import { redirect } from "next/navigation";
import { AdminAreaLinks } from "@/components/admin/admin-area-links";
import { AdminNavigation } from "@/components/admin/admin-navigation";

const attendanceAreas = [
  {
    title: "Pending Approval",
    description: "Review pending attendance and evidence.",
    href: "/admin/attendance/pending-approval",
  },
  {
    title: "Attendance Correction",
    description: "Find incomplete attendance and request corrections.",
    href: "/admin/attendance/corrections",
  },
];

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if ((await searchParams).tab === "corrections")
    redirect("/admin/attendance/corrections");

  return (
    <main className="admin-page admin-home-page">
      <AdminNavigation />
      <section
        className="admin-content admin-home-content"
        aria-labelledby="attendance-title"
      >
        <h1 id="attendance-title">Attendance</h1>
        <AdminAreaLinks areas={attendanceAreas} label="Attendance views" />
      </section>
    </main>
  );
}
