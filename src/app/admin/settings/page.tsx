import { AdminNavigation } from "@/components/admin/admin-navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { dateInTimeZone } from "@/lib/dates/site-local";
import { SiteSettingsForm, type SettingsFormValues } from "@/components/admin/site-settings-form";

type EffectiveVersion = { effective_from: string; effective_to: string | null };

function effectiveOn<T extends EffectiveVersion>(versions: T[] | null | undefined, date: string) {
  return versions?.find((version) => version.effective_from <= date
    && (!version.effective_to || version.effective_to > date)) ?? null;
}

function addOneDay(date: string) {
  const next = new Date(`${date}T00:00:00.000Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function formatTime(value: string) {
  return value.slice(0, 5);
}

function formatSettingsDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00.000Z`));
}

function formatMinutes(value: number) {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
}

function formatRupiah(value: number) {
  return `Rp ${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)}`;
}

export default async function AdminSettingsPage() {
  const { client } = await requireAdmin();
  const [{ data: sites }, { data: schedules }, { data: wages }] = await Promise.all([
    client.from("site_config_versions")
      .select("id,site_name,latitude,longitude,effective_from,effective_to,timezone,allowed_radius_meters,max_gps_accuracy_meters")
      .order("effective_from", { ascending: false }).limit(50),
    client.from("schedule_versions")
      .select("id,starts_at_local,ends_at_local,scheduled_payable_minutes,minimum_hours_minutes,effective_from,effective_to")
      .order("effective_from", { ascending: false }).limit(50),
    client.from("wage_rate_versions")
      .select("id,worker_type,daily_wage_rupiah,effective_from,effective_to")
      .is("worker_id", null).order("effective_from", { ascending: false }).limit(100),
  ]);

  const now = new Date();
  const currentSite = sites?.find((site) => {
    const localToday = dateInTimeZone(now, site.timezone);
    return site.effective_from <= localToday && (!site.effective_to || site.effective_to > localToday);
  }) ?? null;
  const today = dateInTimeZone(now, currentSite?.timezone ?? "Asia/Jakarta");
  const currentSchedule = effectiveOn(schedules, today);
  const currentBuilderWage = (wages ?? []).find((wage) => wage.worker_type === "builder" && wage.effective_from <= today
    && (!wage.effective_to || wage.effective_to > today)) ?? null;
  const currentLaborerWage = (wages ?? []).find((wage) => wage.worker_type === "laborer" && wage.effective_from <= today
    && (!wage.effective_to || wage.effective_to > today)) ?? null;
  const { data: currentBreaks } = currentSchedule
    ? await client.from("schedule_breaks").select("label,starts_at_local,ends_at_local,is_paid")
      .eq("schedule_version_id", currentSchedule.id).order("sort_order", { ascending: true })
    : { data: [] };

  const openVersionDates = [...(sites ?? []), ...(schedules ?? []), ...(wages ?? [])]
    .filter((version) => !version.effective_to)
    .map((version) => version.effective_from)
    .sort();
  const latestOpenDate = openVersionDates.at(-1);
  const effectiveFrom = latestOpenDate && latestOpenDate >= today ? addOneDay(latestOpenDate) : today;

  const settings: SettingsFormValues = {
    site: currentSite ? {
      siteName: currentSite.site_name,
      latitude: Number(currentSite.latitude),
      longitude: Number(currentSite.longitude),
      radiusMeters: currentSite.allowed_radius_meters,
      maxAccuracyMeters: currentSite.max_gps_accuracy_meters,
      timezone: currentSite.timezone,
    } : null,
    schedule: currentSchedule ? {
      start: formatTime(currentSchedule.starts_at_local),
      end: formatTime(currentSchedule.ends_at_local),
      payableMinutes: currentSchedule.scheduled_payable_minutes,
      minimumMinutes: currentSchedule.minimum_hours_minutes,
    } : null,
    breaks: (currentBreaks ?? []).map((breakItem) => ({
      label: breakItem.label,
      start: formatTime(breakItem.starts_at_local),
      end: formatTime(breakItem.ends_at_local),
      isPaid: breakItem.is_paid,
    })),
    wages: {
      builder: currentBuilderWage ? Number(currentBuilderWage.daily_wage_rupiah) : null,
      laborer: currentLaborerWage ? Number(currentLaborerWage.daily_wage_rupiah) : null,
    },
  };

  const otherSites = (sites ?? []).filter((site) => site.id !== currentSite?.id);
  const otherSchedules = (schedules ?? []).filter((schedule) => schedule.id !== currentSchedule?.id);
  const otherWages = (wages ?? []).filter((wage) => wage.id !== currentBuilderWage?.id && wage.id !== currentLaborerWage?.id);

  return <main className="admin-page">
    <AdminNavigation />
    <section className="admin-content" aria-labelledby="settings-title">
      <h1 id="settings-title">Settings</h1>
      <p className="admin-intro">Current site rules, work schedule and daily rates. Changes apply from the effective date and do not alter saved attendance.</p>

      <section className="current-settings" aria-labelledby="current-settings-title">
        <div className="settings-section-heading">
          <div><h2 id="current-settings-title">Currently in effect</h2><p>Values used for new attendance records today.</p></div>
          <span className="settings-effective-date">As of {formatSettingsDate(today)}</span>
        </div>
        <div className="current-settings-grid">
          <details className="current-settings-card">
            <summary>Location rules<svg className="settings-disclosure-icon" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m3.5 6 4.5 4 4.5-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg></summary>
            {currentSite ? <dl className="settings-values">
              <div><dt>Site</dt><dd>{currentSite.site_name}</dd></div>
              <div><dt>Coordinates</dt><dd>{Number(currentSite.latitude).toFixed(5)}, {Number(currentSite.longitude).toFixed(5)}</dd></div>
              <div><dt>Geofence radius</dt><dd>{currentSite.allowed_radius_meters} m</dd></div>
              <div><dt>Maximum GPS error</dt><dd>{currentSite.max_gps_accuracy_meters} m</dd></div>
              <div><dt>Time zone</dt><dd>{currentSite.timezone}</dd></div>
            </dl> : <p className="settings-unconfigured">No location rules are currently saved.</p>}
          </details>
          <details className="current-settings-card">
            <summary>Work schedule<svg className="settings-disclosure-icon" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m3.5 6 4.5 4 4.5-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg></summary>
            {currentSchedule ? <dl className="settings-values">
              <div><dt>Working hours</dt><dd>{formatTime(currentSchedule.starts_at_local)}–{formatTime(currentSchedule.ends_at_local)}</dd></div>
              <div><dt>Breaks</dt><dd>{currentBreaks?.length ? currentBreaks.map((item) => `${item.label}: ${formatTime(item.starts_at_local)}–${formatTime(item.ends_at_local)}${item.is_paid ? " (paid)" : " (unpaid)"}`).join("; ") : "No breaks"}</dd></div>
              <div><dt>Minimum work time</dt><dd>{formatMinutes(currentSchedule.minimum_hours_minutes)}</dd></div>
              <div><dt>Payable time</dt><dd>{formatMinutes(currentSchedule.scheduled_payable_minutes)}</dd></div>
            </dl> : <p className="settings-unconfigured">No work schedule is currently saved.</p>}
          </details>
          <details className="current-settings-card">
            <summary>Daily wages<svg className="settings-disclosure-icon" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m3.5 6 4.5 4 4.5-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg></summary>
            {currentBuilderWage || currentLaborerWage ? <dl className="settings-values">
              <div><dt>Builder</dt><dd>{currentBuilderWage ? formatRupiah(Number(currentBuilderWage.daily_wage_rupiah)) : "Not configured"}</dd></div>
              <div><dt>Laborer</dt><dd>{currentLaborerWage ? formatRupiah(Number(currentLaborerWage.daily_wage_rupiah)) : "Not configured"}</dd></div>
            </dl> : <p className="settings-unconfigured">No daily wages are currently saved.</p>}
          </details>
        </div>
      </section>

      <SiteSettingsForm today={today} effectiveFrom={effectiveFrom} initialSettings={settings} />

      {(otherSites.length > 0 || otherSchedules.length > 0 || otherWages.length > 0) && <details className="settings-previous-versions">
        <summary>Other saved versions</summary>
        {otherSites.length > 0 && <section><h3>Location rules</h3><ul>{otherSites.map((site) => <li key={site.id}><strong>{site.site_name}</strong> · {site.effective_from}{site.effective_to ? ` through ${site.effective_to}` : " onward"} · {site.timezone} · {site.allowed_radius_meters} m radius</li>)}</ul></section>}
        {otherSchedules.length > 0 && <section><h3>Work schedules</h3><ul>{otherSchedules.map((schedule) => <li key={schedule.id}>{schedule.effective_from}{schedule.effective_to ? ` through ${schedule.effective_to}` : " onward"} · {formatTime(schedule.starts_at_local)}–{formatTime(schedule.ends_at_local)} · {formatMinutes(schedule.scheduled_payable_minutes)} payable</li>)}</ul></section>}
        {otherWages.length > 0 && <section><h3>Daily wages</h3><ul>{otherWages.map((wage) => <li key={wage.id}>{wage.worker_type}: {formatRupiah(Number(wage.daily_wage_rupiah))} · {wage.effective_from}{wage.effective_to ? ` through ${wage.effective_to}` : " onward"}</li>)}</ul></section>}
      </details>}
    </section>
  </main>;
}
