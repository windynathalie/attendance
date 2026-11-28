import Link from "next/link";

const adminLinks = [
  ["Registrations", "/admin/registrations"],
  ["Workers", "/admin/workers"],
  ["Attendance", "/admin/attendance"],
  ["Payroll", "/admin/payroll"],
  ["Settings", "/admin/settings"],
  ["Worker view", "/worker"],
] as const;

export function AdminNavigation({ currentPath }: { currentPath: string }) {
  return (
    <header className="admin-header">
      <Link className="wordmark" href="/admin/registrations" aria-label="Workforce Attendance admin home">
        <span className="wordmark-mark" aria-hidden="true">W</span>
        <span>WORKFORCE <span className="wordmark-light">ATTENDANCE</span></span>
      </Link>
      <nav aria-label="Administrator">
        {adminLinks.map(([label, href]) => {
          const isCurrent = currentPath === href;
          return <Link aria-current={isCurrent ? "page" : undefined} className={`nav-link${isCurrent ? " is-current" : ""}`} href={href} key={href}>{label}</Link>;
        })}
      </nav>
    </header>
  );
}
