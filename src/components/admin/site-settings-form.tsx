"use client";

import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { saveSiteSettings, type SettingsActionState } from "@/app/actions/admin-settings";

type BreakValue = { label: string; start: string; end: string; isPaid: boolean };

export type SettingsFormValues = {
  site: {
    siteName: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
    maxAccuracyMeters: number;
    timezone: string;
  } | null;
  schedule: { start: string; end: string; payableMinutes: number; minimumMinutes: number } | null;
  breaks: BreakValue[];
  wages: { builder: number | null; laborer: number | null };
};

const settingsTabs = [
  { id: "location", label: "Location" },
  { id: "schedule", label: "Work schedule" },
  { id: "wages", label: "Wages" },
] as const;

type TabId = typeof settingsTabs[number]["id"];
type LocationMode = "awaiting" | "requesting" | "captured" | "manual";

async function save(state: SettingsActionState, formData: FormData) {
  return saveSiteSettings(state, formData);
}

function SettingsFeedback({ state }: { state: Exclude<SettingsActionState, null> }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timeout = window.setTimeout(() => setVisible(false), 6000);
    return () => window.clearTimeout(timeout);
  }, []);

  if (!visible) return null;
  return <p className={`auth-feedback ${"success" in state ? "auth-success" : "auth-error"}`} role={"success" in state ? "status" : "alert"}>
    {"success" in state ? state.success : state.error}
  </p>;
}

function formatWage(value: number) {
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function parseWage(value: string) {
  const trimmed = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.00)?$/.test(trimmed)) return null;
  const amount = Number(trimmed.replaceAll(",", "").replace(/\.00$/, ""));
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : null;
}

function initialBreaks(settings: SettingsFormValues): BreakValue[] {
  if (settings.schedule) return settings.breaks;
  return [{ label: "Lunch", start: "12:00", end: "13:00", isPaid: false }];
}

export function SiteSettingsForm({
  today,
  effectiveFrom,
  initialSettings,
}: {
  today: string;
  effectiveFrom: string;
  initialSettings: SettingsFormValues;
}) {
  const [state, action, pending] = useActionState(save, null);
  const [activeTab, setActiveTab] = useState<TabId>("location");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const latitudeRef = useRef<HTMLInputElement>(null);
  const longitudeRef = useRef<HTMLInputElement>(null);
  const effectiveFromRef = useRef<HTMLInputElement>(null);
  const timezoneRef = useRef<HTMLInputElement>(null);
  const lastValidTimezoneRef = useRef(initialSettings.site?.timezone ?? "Asia/Jakarta");
  const [latitude, setLatitude] = useState(initialSettings.site?.latitude.toFixed(6) ?? "");
  const [longitude, setLongitude] = useState(initialSettings.site?.longitude.toFixed(6) ?? "");
  const [locationMode, setLocationMode] = useState<LocationMode>("awaiting");
  const [locationNote, setLocationNote] = useState("Request device location to update coordinates. If access is denied, you can enter them manually.");
  const [breaks, setBreaks] = useState<BreakValue[]>(initialBreaks(initialSettings));
  const [builderWage, setBuilderWage] = useState(initialSettings.wages.builder === null ? "" : formatWage(initialSettings.wages.builder));
  const [laborerWage, setLaborerWage] = useState(initialSettings.wages.laborer === null ? "" : formatWage(initialSettings.wages.laborer));

  function localDateInTimezone(timezone: string): string {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${value("year")}-${value("month")}-${value("day")}`;
  }

  function syncEffectiveDateWithTimezone() {
    const nextTimezone = timezoneRef.current?.value.trim();
    if (!nextTimezone) return;

    try {
      const oldToday = localDateInTimezone(lastValidTimezoneRef.current);
      const nextToday = localDateInTimezone(nextTimezone);
      if (effectiveFromRef.current?.value === oldToday) effectiveFromRef.current.value = nextToday;
      lastValidTimezoneRef.current = nextTimezone;
    } catch {
      // The server reports invalid IANA time zones when settings are saved.
    }
  }

  function useCurrentPosition() {
    setLocationMode("requesting");
    setLocationNote("Requesting device location…");
    if (!navigator.geolocation) {
      setLocationMode("manual");
      setLocationNote("This browser does not provide location services. Enter the site coordinates manually.");
      return;
    }

    navigator.geolocation.getCurrentPosition((position) => {
      const nextLatitude = position.coords.latitude.toFixed(6);
      const nextLongitude = position.coords.longitude.toFixed(6);
      setLatitude(nextLatitude);
      setLongitude(nextLongitude);
      if (latitudeRef.current) latitudeRef.current.value = nextLatitude;
      if (longitudeRef.current) longitudeRef.current.value = nextLongitude;
      setLocationMode("captured");
      setLocationNote(`Device location captured (±${Math.round(position.coords.accuracy)} m).`);
    }, (error) => {
      setLocationMode("manual");
      setLocationNote(error.code === error.PERMISSION_DENIED
        ? "Location permission was denied. Enter the coordinates manually."
        : "Location is unavailable. Enter the coordinates manually.");
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  function updateBreak(index: number, key: keyof BreakValue, value: string | boolean) {
    setBreaks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % settingsTabs.length;
    if (event.key === "ArrowLeft") nextIndex = (currentIndex + settingsTabs.length - 1) % settingsTabs.length;
    if (event.key === "Home") nextIndex = 0;
    if (event.key === "End") nextIndex = settingsTabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    setActiveTab(settingsTabs[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  const breaksForForm = breaks.map((item) => ({
    label: item.label,
    starts_at_local: item.start,
    ends_at_local: item.end,
    is_paid: item.isPaid,
  }));

  return <details className="settings-form">
    <summary className="settings-edit-heading">
      <div className="settings-edit-title">
        <h2>Settings editor</h2>
        <svg className="settings-disclosure-icon" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="m3.5 6 4.5 4 4.5-4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
      </div>
      <p className="settings-edit-description">Update site location, work schedule, and wages.</p>
    </summary>
    <form action={action} className="settings-form-body" noValidate>
      <label className="form-field settings-effective-field"><span>Effective from</span><input key={effectiveFrom} ref={effectiveFromRef} name="effectiveFrom" type="date" defaultValue={effectiveFrom || today} required /></label>

    <div className="settings-tabs" role="tablist" aria-label="Settings sections">
      {settingsTabs.map((tab, index) => <button
        aria-controls={`settings-panel-${tab.id}`}
        aria-selected={activeTab === tab.id}
        className={`settings-tab${activeTab === tab.id ? " is-active" : ""}`}
        id={`settings-tab-${tab.id}`}
        key={tab.id}
        onClick={() => setActiveTab(tab.id)}
        onKeyDown={(event) => handleTabKeyDown(event, index)}
        ref={(element) => { tabRefs.current[index] = element; }}
        role="tab"
        tabIndex={activeTab === tab.id ? 0 : -1}
        type="button"
      >{tab.label}</button>)}
    </div>

    <section aria-labelledby="settings-tab-location" className="settings-tab-panel" hidden={activeTab !== "location"} id="settings-panel-location" role="tabpanel" tabIndex={0}>
      <fieldset className="settings-fieldset">
        <legend>Location rules</legend>
        <div className="settings-grid">
          <label className="form-field"><span>Site name</span><input name="siteName" defaultValue={initialSettings.site?.siteName ?? ""} required maxLength={120} /></label>
          <label className="form-field"><span>Time zone (IANA)</span><input ref={timezoneRef} name="timezone" defaultValue={initialSettings.site?.timezone ?? "Asia/Jakarta"} onBlur={syncEffectiveDateWithTimezone} required /></label>
          <label className="form-field"><span>Latitude</span><input ref={latitudeRef} name="latitude" inputMode="decimal" value={latitude} readOnly={locationMode !== "manual"} onChange={(event) => setLatitude(event.target.value)} required /><small>Decimal degrees, for example -6.200000.</small></label>
          <label className="form-field"><span>Longitude</span><input ref={longitudeRef} name="longitude" inputMode="decimal" value={longitude} readOnly={locationMode !== "manual"} onChange={(event) => setLongitude(event.target.value)} required /><small>Decimal degrees, for example 106.816666.</small></label>
          <label className="form-field"><span>Geofence radius (m)</span><input name="radiusMeters" type="number" min={10} max={1000} defaultValue={initialSettings.site?.radiusMeters ?? 100} required /></label>
          <label className="form-field"><span>Maximum GPS error (m)</span><input name="maxAccuracyMeters" type="number" min={1} max={100} defaultValue={initialSettings.site?.maxAccuracyMeters ?? 30} required /></label>
        </div>
        <div className="settings-location">
          <button className="button button-secondary" type="button" onClick={useCurrentPosition} disabled={locationMode === "requesting"}>
            {locationMode === "requesting" ? "Requesting location…" : "Use device location"}
          </button>
          <p role="status">{locationNote}</p>
        </div>
      </fieldset>
    </section>

    <section aria-labelledby="settings-tab-schedule" className="settings-tab-panel" hidden={activeTab !== "schedule"} id="settings-panel-schedule" role="tabpanel" tabIndex={0}>
      <fieldset className="settings-fieldset">
        <legend>Work schedule</legend>
        <div className="settings-grid">
          <label className="form-field"><span>Work starts</span><input name="scheduleStart" type="time" defaultValue={initialSettings.schedule?.start ?? "08:00"} required /></label>
          <label className="form-field"><span>Work ends</span><input name="scheduleEnd" type="time" defaultValue={initialSettings.schedule?.end ?? "17:00"} required /></label>
          <label className="form-field"><span>Minimum work time (minutes)</span><input name="minimumMinutes" type="number" min={0} defaultValue={initialSettings.schedule?.minimumMinutes ?? 480} required /><small>For example, 480 minutes is 8 hours.</small></label>
          <label className="form-field"><span>Payable minutes per day</span><input name="payableMinutes" type="number" min={1} max={1440} defaultValue={initialSettings.schedule?.payableMinutes ?? 480} required /></label>
        </div>
        <div className="settings-break-heading"><div><h3>Breaks</h3><p>Add the unpaid or paid breaks within the work day.</p></div><button className="button button-secondary" type="button" onClick={() => setBreaks((current) => current.length < 8 ? [...current, { label: "", start: "", end: "", isPaid: false }] : current)} disabled={breaks.length >= 8}>Add break</button></div>
        <input name="breaksJson" type="hidden" value={JSON.stringify(breaksForForm)} />
        {breaks.length ? <div className="settings-break-list">{breaks.map((item, index) => <fieldset className="settings-break-card" key={index}>
          <legend>Break {index + 1}</legend>
          <div className="settings-grid">
            <label className="form-field"><span>Break name</span><input value={item.label} onChange={(event) => updateBreak(index, "label", event.target.value)} maxLength={80} required /></label>
            <label className="form-field"><span>Starts</span><input type="time" value={item.start} onChange={(event) => updateBreak(index, "start", event.target.value)} required /></label>
            <label className="form-field"><span>Ends</span><input type="time" value={item.end} onChange={(event) => updateBreak(index, "end", event.target.value)} required /></label>
            <label className="settings-break-paid"><input type="checkbox" checked={item.isPaid} onChange={(event) => updateBreak(index, "isPaid", event.target.checked)} />Paid break</label>
          </div>
          <button className="settings-remove-break" type="button" onClick={() => setBreaks((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove break</button>
        </fieldset>)}</div> : <p className="settings-no-breaks">No breaks added.</p>}
        <p className="settings-help">The schedule supports up to 8 breaks. Break times must fit within work hours and must not overlap.</p>
      </fieldset>
    </section>

    <section aria-labelledby="settings-tab-wages" className="settings-tab-panel" hidden={activeTab !== "wages"} id="settings-panel-wages" role="tabpanel" tabIndex={0}>
      <fieldset className="settings-fieldset">
        <legend>Daily wages</legend>
        <p className="settings-help">Enter whole rupiah amounts. When you leave a field, it is formatted with commas and two decimal places.</p>
        <div className="settings-grid">
          <label className="form-field"><span>Builder daily wage (Rp)</span><input name="builderWage" type="text" inputMode="decimal" value={builderWage} onChange={(event) => setBuilderWage(event.target.value.replace(/[^\d,.]/g, ""))} onBlur={() => { const amount = parseWage(builderWage); if (amount !== null) setBuilderWage(formatWage(amount)); }} required /></label>
          <label className="form-field"><span>Laborer daily wage (Rp)</span><input name="laborerWage" type="text" inputMode="decimal" value={laborerWage} onChange={(event) => setLaborerWage(event.target.value.replace(/[^\d,.]/g, ""))} onBlur={() => { const amount = parseWage(laborerWage); if (amount !== null) setLaborerWage(formatWage(amount)); }} required /></label>
        </div>
      </fieldset>
    </section>

    <p className="settings-save-scope"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" /><path d="M10 9v4m0-6h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" /></svg><span>Save all settings applies changes from Location, Work schedule, and Wages together.</span></p>
    <label className="settings-confirm"><input name="confirmSettings" type="checkbox" value="yes" required />I confirm these location, schedule and wage settings.</label>
    <button className="button button-primary settings-save-button" type="submit" disabled={pending}>{pending ? "Saving settings…" : "Save all settings"}</button>
    {state && <SettingsFeedback key={JSON.stringify(state)} state={state} />}
    </form>
  </details>;
}

