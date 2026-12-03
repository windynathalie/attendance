import { AdminNavigation } from "@/components/admin/admin-navigation";
import { PayrollForm } from "@/components/admin/payroll-actions";
import { requireAdmin } from "@/lib/auth/guards";
import { getPayrollToday } from "@/lib/payroll/today";

export default async function PayrollPage() {
  const { client } = await requireAdmin();
  const today = await getPayrollToday(client);
  return <main className="admin-page">
    <AdminNavigation />
    <section className="admin-content" aria-labelledby="payroll-title">
      <div className="admin-title-row"><div>
        <h1 id="payroll-title">Generate Payroll</h1>
        <p className="admin-intro">Set the payroll period and wage rules, then download the report as a PDF.</p>
      </div></div>
      <PayrollForm today={today} />
    </section>
  </main>;
}
