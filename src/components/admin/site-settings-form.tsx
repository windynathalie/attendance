"use client";

import { useActionState, useRef, useState } from "react";
import { saveSiteSettings, type SettingsActionState } from "@/app/actions/admin-settings";

async function save(state: SettingsActionState, formData: FormData) {
  return saveSiteSettings(state, formData);
}

export function SiteSettingsForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(save, null);
  const latitudeRef = useRef<HTMLInputElement>(null);
  const longitudeRef = useRef<HTMLInputElement>(null);
  const effectiveFromRef = useRef<HTMLInputElement>(null);
  const timezoneRef = useRef<HTMLInputElement>(null);
  const lastValidTimezoneRef = useRef("Asia/Jakarta");
  const [locationNote, setLocationNote] = useState("");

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
      const oldTimezone = lastValidTimezoneRef.current;
      const oldToday = localDateInTimezone(oldTimezone);
      const nextToday = localDateInTimezone(nextTimezone);
      if (effectiveFromRef.current?.value === oldToday) {
        effectiveFromRef.current.value = nextToday;
      }
      lastValidTimezoneRef.current = nextTimezone;
    } catch {
      // Leave the date as entered; the server reports invalid IANA timezones.
    }
  }

  function useCurrentPosition() {
    setLocationNote("Requesting device location…");
    if (!navigator.geolocation) { setLocationNote("This browser does not provide location services."); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      if (latitudeRef.current) latitudeRef.current.value = position.coords.latitude.toFixed(6);
      if (longitudeRef.current) longitudeRef.current.value = position.coords.longitude.toFixed(6);
      setLocationNote(`Position filled (±${Math.round(position.coords.accuracy)} m). Confirm you are standing at the work site before saving.`);
    }, () => setLocationNote("Location permission was denied or unavailable. Enter the site coordinates manually."), {
      enableHighAccuracy: true, timeout: 20000, maximumAge: 0,
    });
  }

  return <form action={action} className="settings-form">
    <p className="settings-proposal"><strong>Proposed starting values:</strong> Asia/Jakarta, 08:00–17:00, 12:00–13:00 unpaid break, 100 m geofence, 30 m GPS accuracy, 480 payable minutes. Review these with the site owner. Wages and site coordinates have no default.</p>
    <div className="settings-grid">
      <label className="form-field"><span>Site name</span><input name="siteName" required maxLength={120} /></label>
      <label className="form-field"><span>Effective from</span><input ref={effectiveFromRef} name="effectiveFrom" type="date" defaultValue={today} required /></label>
      <label className="form-field"><span>Latitude</span><input ref={latitudeRef} name="latitude" type="number" min={-90} max={90} step="any" required /></label>
      <label className="form-field"><span>Longitude</span><input ref={longitudeRef} name="longitude" type="number" min={-180} max={180} step="any" required /></label>
      <label className="form-field"><span>Geofence radius (m)</span><input name="radiusMeters" type="number" min={10} max={1000} defaultValue={100} required /></label>
      <label className="form-field"><span>Max GPS accuracy (m)</span><input name="maxAccuracyMeters" type="number" min={1} max={100} defaultValue={30} required /></label>
      <label className="form-field"><span>Timezone (IANA)</span><input ref={timezoneRef} name="timezone" defaultValue="Asia/Jakarta" onBlur={syncEffectiveDateWithTimezone} required /></label>
      <label className="form-field"><span>Work starts</span><input name="scheduleStart" type="time" defaultValue="08:00" required /></label>
      <label className="form-field"><span>Work ends</span><input name="scheduleEnd" type="time" defaultValue="17:00" required /></label>
      <label className="form-field"><span>Scheduled payable minutes</span><input name="payableMinutes" type="number" min={1} defaultValue={480} required /></label>
      <label className="form-field"><span>Minimum hours warning (minutes)</span><input name="minimumMinutes" type="number" min={0} defaultValue={480} required /></label>
      <label className="form-field"><span>Break label</span><input name="breakLabel" defaultValue="Lunch" /></label>
      <label className="form-field"><span>Break starts</span><input name="breakStart" type="time" defaultValue="12:00" /></label>
      <label className="form-field"><span>Break ends</span><input name="breakEnd" type="time" defaultValue="13:00" /></label>
      <label className="form-field"><span>Builder daily wage (Rp)</span><input name="builderWage" type="number" min={0} step={1} required /></label>
      <label className="form-field"><span>Laborer daily wage (Rp)</span><input name="laborerWage" type="number" min={0} step={1} required /></label>
    </div>
    <div className="settings-location"><button className="button button-secondary" type="button" onClick={useCurrentPosition}>Use my current position</button><p role="status">{locationNote || "Location is read only until you choose this button and grant permission."}</p></div>
    <label className="settings-confirm"><input name="confirmSettings" type="checkbox" value="yes" required />I confirm these settings, including the site coordinates and wages.</label>
    <button className="button button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save effective-dated settings"}</button>
    {state && <p className={`auth-feedback ${"success" in state ? "auth-success" : "auth-error"}`} role={"success" in state ? "status" : "alert"}>{"success" in state ? state.success : state.error}</p>}
  </form>;
}

