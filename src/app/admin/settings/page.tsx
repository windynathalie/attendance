import { AdminNavigation } from "@/components/admin/admin-navigation";
import { SiteSettingsForm, type LocationRules } from "@/components/admin/site-settings-form";
import { requireAdmin } from "@/lib/auth/guards";

export default async function AdminSettingsPage() {
  const { client } = await requireAdmin();
  const { data, error } = await client.rpc("admin_get_location_rules");
  const versions = (data ?? []) as LocationRules[];
  const active = versions.find((rule) => rule.is_active);
  const scheduled = versions.find((rule) => !rule.is_active);

  return <main className="admin-page">
    <AdminNavigation />
    <section className="admin-content" aria-labelledby="settings-title">
      <div className="admin-title-row">
        <h1 id="settings-title">Location Rules</h1>
      </div>
      {error ? <p className="auth-feedback auth-error" role="alert">Location rules could not be loaded. Refresh to try again.</p> : <>
        <section className="current-settings-card" aria-labelledby="active-rules-title">
          <div className="settings-section-heading">
            <h2 id="active-rules-title">Active location rules</h2>
          </div>
          {active ? <dl className="settings-values">
            <div><dt>Site</dt><dd>{active.site_name}</dd></div>
            <div><dt>Coordinates</dt><dd>{active.latitude}, {active.longitude}</dd></div>
            <div><dt>Time zone</dt><dd>{active.timezone}</dd></div>
            <div><dt>Geofence radius</dt><dd>{active.allowed_radius_meters} m</dd></div>
            <div><dt>Maximum GPS error</dt><dd>{active.max_gps_accuracy_meters} m</dd></div>
          </dl> : <p className="settings-unconfigured">Set up a location to enable attendance.</p>}
        </section>
        {scheduled && <p className="admin-intro" role="status">Scheduled changes take effect {new Date(scheduled.effective_at).toLocaleString("en-GB", {
          timeZone: active?.timezone ?? scheduled.timezone,
          dateStyle: "medium",
          timeStyle: "short",
        })} ({active?.timezone ?? scheduled.timezone}).</p>}
        <SiteSettingsForm initialSettings={scheduled ?? active} />
      </>}
    </section>
  </main>;
}
